import type {
  AkunPengguna,
  CatatanHarian,
  CatatanRaporWorkflow,
  EraporDatabase,
  Indikator,
  Jenjang,
  MonthlyScoreEntry,
  Pejabat,
  SchoolIdentity,
  Siswa,
  SupabaseConfig,
  WorkflowStatus,
} from '../types/erapor';
import { getParsedScaleConfig } from './scoring';

export const DEFAULT_SUPABASE_CONFIG: SupabaseConfig = {
  url: 'https://gbbiqgtlzyoiradfgqfk.supabase.co',
  anonKey: 'sb_publishable_rUKi7Nvgkpqo7bQZd3WWcg_RZ__FRC0',
  autoSync: true,
};

export const SUPABASE_SQL_SCRIPT = `-- ============================================================================
-- SKRIP SQL SETUP SUPABASE — E-RAPOR ASRAMA SEKOLAH RAKYAT TERINTEGRASI 16 BANDUNG
-- Jalankan seluruh skrip ini di Supabase Dashboard -> SQL Editor -> New Query
-- Skrip bersifat idempoten (aman dijalankan ulang tanpa menghapus data yang ada).
-- Mendukung jumlah aspek dinamis (misal 4, 11, atau N aspek) & skala penilaian admin.
-- ============================================================================

-- 1. Tabel Identitas Sekolah, Hak Akses Menu & Konfigurasi Umum
CREATE TABLE IF NOT EXISTS public.erapor_sekolah (
  id TEXT PRIMARY KEY DEFAULT 'DEFAULT',
  config JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Pimpinan, Wali Asuh, dan Wali Asrama
CREATE TABLE IF NOT EXISTS public.erapor_pejabat (
  id TEXT PRIMARY KEY,
  jabatan TEXT NOT NULL,
  nama_lengkap TEXT NOT NULL,
  nip TEXT DEFAULT '',
  keterangan_tambahan TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Akun Login Pengguna
CREATE TABLE IF NOT EXISTS public.erapor_akun (
  username TEXT PRIMARY KEY,
  password TEXT NOT NULL,
  role TEXT NOT NULL,
  id_pejabat TEXT DEFAULT '',
  nama_tampilan TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Aktif',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel Master Peserta Didik (SRMP & SRMA)
CREATE TABLE IF NOT EXISTS public.erapor_siswa (
  nis TEXT PRIMARY KEY,
  jenjang TEXT NOT NULL CHECK (jenjang IN ('SRMP', 'SRMA')),
  nisn TEXT DEFAULT '',
  nik TEXT DEFAULT '',
  nama_siswa TEXT NOT NULL,
  ttl TEXT DEFAULT '',
  jk TEXT DEFAULT 'Laki-laki',
  agama TEXT DEFAULT 'Islam',
  kelas TEXT DEFAULT '',
  kamar TEXT DEFAULT '',
  alamat TEXT DEFAULT '',
  nama_ortu TEXT DEFAULT '',
  id_wali_asuh TEXT DEFAULT '',
  id_wali_asrama TEXT DEFAULT '',
  foto_url TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabel Master Indikator Penilaian (SRMP & SRMA, Mendukung Jumlah Aspek Dinamis mis. 4, 11, dst.)
CREATE TABLE IF NOT EXISTS public.erapor_indikator (
  jenjang TEXT NOT NULL CHECK (jenjang IN ('SRMP', 'SRMA')),
  no_urut INTEGER NOT NULL,
  kode_aspek TEXT NOT NULL,
  aspek TEXT NOT NULL,
  sub_aspek TEXT NOT NULL,
  indikator TEXT NOT NULL,
  desc_1 TEXT DEFAULT '-',
  desc_2 TEXT DEFAULT '-',
  desc_3 TEXT DEFAULT '-',
  desc_4 TEXT DEFAULT '-',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (jenjang, no_urut)
);

-- 6. Tabel Catatan Observasi Harian Wali Asuh / Pembina
CREATE TABLE IF NOT EXISTS public.erapor_catatan_harian (
  id_log TEXT PRIMARY KEY,
  tanggal TEXT NOT NULL,
  nis TEXT NOT NULL,
  kode_indikator TEXT NOT NULL,
  catatan_observasi TEXT NOT NULL,
  tindak_lanjut TEXT DEFAULT '',
  pencatat TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Tabel Skor Penilaian Bulanan per Semester (Skala Dinamis Sesuai Pengaturan Admin)
CREATE TABLE IF NOT EXISTS public.erapor_scores (
  semester TEXT NOT NULL,
  nis TEXT NOT NULL,
  no_indikator INTEGER NOT NULL,
  bln1 TEXT DEFAULT '',
  bln2 TEXT DEFAULT '',
  bln3 TEXT DEFAULT '',
  bln4 TEXT DEFAULT '',
  bln5 TEXT DEFAULT '',
  bln6 TEXT DEFAULT '',
  rata_rata TEXT DEFAULT '',
  nilai_rapor NUMERIC,
  predikat TEXT DEFAULT '-',
  deskripsi TEXT DEFAULT '-',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (semester, nis, no_indikator)
);

-- Migrasi aman kolom nilai_rapor ke NUMERIC untuk database versi sebelumnya
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'erapor_scores'
      AND column_name = 'nilai_rapor'
  ) THEN
    ALTER TABLE public.erapor_scores
      ALTER COLUMN nilai_rapor TYPE NUMERIC USING nilai_rapor::NUMERIC;
  END IF;
END $$;

-- 8. Tabel Catatan Rapor & Alur Verifikasi / Persetujuan
CREATE TABLE IF NOT EXISTS public.erapor_catatan_rapor (
  semester TEXT NOT NULL,
  nis TEXT NOT NULL,
  catatan_wali TEXT DEFAULT '',
  catatan_wali_asuh TEXT DEFAULT '',
  status_workflow TEXT NOT NULL DEFAULT 'DRAFT_INPUT',
  verified_by TEXT DEFAULT '',
  approved_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (semester, nis)
);

-- 9. Tabel Pengaturan Skala Penilaian & Ambang Predikat Admin
CREATE TABLE IF NOT EXISTS public.erapor_skala (
  id TEXT PRIMARY KEY DEFAULT 'DEFAULT',
  skor_min NUMERIC NOT NULL DEFAULT 1,
  skor_max NUMERIC NOT NULL DEFAULT 4,
  rapor_min NUMERIC NOT NULL DEFAULT 10,
  rapor_max NUMERIC NOT NULL DEFAULT 100,
  tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- View Ringkasan Struktur Aspek Dinamis (otomatis menghitung 4, 11, atau N aspek per jenjang)
CREATE OR REPLACE VIEW public.v_erapor_aspek_summary AS
SELECT
  jenjang,
  kode_aspek,
  MAX(aspek) AS nama_aspek,
  COUNT(DISTINCT sub_aspek) AS jumlah_sub_aspek,
  COUNT(*) AS jumlah_indikator
FROM public.erapor_indikator
GROUP BY jenjang, kode_aspek
ORDER BY
  jenjang,
  COALESCE(NULLIF(substring(kode_aspek FROM '^[0-9]+'), ''), '0')::INTEGER,
  kode_aspek;

-- Indeks untuk mempercepat query berdasarkan jenjang, aspek, siswa, dan semester
CREATE INDEX IF NOT EXISTS idx_erapor_siswa_jenjang ON public.erapor_siswa (jenjang);
CREATE INDEX IF NOT EXISTS idx_erapor_indikator_aspek ON public.erapor_indikator (jenjang, kode_aspek, no_urut);
CREATE INDEX IF NOT EXISTS idx_erapor_harian_nis ON public.erapor_catatan_harian (nis);
CREATE INDEX IF NOT EXISTS idx_erapor_scores_sem_nis ON public.erapor_scores (semester, nis);

-- Aktifkan Row Level Security (RLS) dan kebijakan akses API Anon Key
DO $$
DECLARE
  tbl TEXT;
  tbls TEXT[] := ARRAY[
    'erapor_sekolah',
    'erapor_pejabat',
    'erapor_akun',
    'erapor_siswa',
    'erapor_indikator',
    'erapor_catatan_harian',
    'erapor_scores',
    'erapor_catatan_rapor',
    'erapor_skala'
  ];
BEGIN
  FOREACH tbl IN ARRAY tbls LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow full anon access" ON public.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY "Allow full anon access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);',
      tbl
    );
  END LOOP;
END $$;
`;

export function normalizeSupabaseUrl(rawUrl: string): string {
  return String(rawUrl || '')
    .trim()
    .replace(/\/+$/, '');
}

export function validateSupabaseConfig(cfg: Partial<SupabaseConfig>): {
  valid: boolean;
  message: string;
} {
  const url = normalizeSupabaseUrl(cfg.url || '');
  const key = String(cfg.anonKey || '').trim();
  if (!url) {
    return { valid: false, message: 'Masukkan Supabase Project URL terlebih dahulu.' };
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, message: 'URL Supabase harus diawali https:// atau http://.' };
    }
  } catch {
    return { valid: false, message: 'Format Supabase Project URL tidak valid.' };
  }
  if (!key || key.length < 20) {
    return { valid: false, message: 'Masukkan Supabase Anon Key / Publishable API Key yang valid.' };
  }
  return { valid: true, message: 'Konfigurasi Supabase valid.' };
}

export function buildSupabaseHeaders(
  anonKey: string,
  extra: Record<string, string> = {}
): Record<string, string> {
  const key = String(anonKey || '').trim();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function testSupabaseConnection(cfg: SupabaseConfig): Promise<{
  ok: boolean;
  message: string;
}> {
  const check = validateSupabaseConfig(cfg);
  if (!check.valid) return { ok: false, message: check.message };

  const baseUrl = normalizeSupabaseUrl(cfg.url);
  try {
    const res = await fetch(`${baseUrl}/rest/v1/erapor_sekolah?select=id&limit=1`, {
      method: 'GET',
      headers: buildSupabaseHeaders(cfg.anonKey),
    });

    if (res.ok) {
      return {
        ok: true,
        message: 'Terhubung ke Supabase! Tabel E-Rapor sudah siap digunakan.',
      };
    }

    const bodyText = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        message: 'Anon Key / API Key ditolak atau kebijakan RLS belum diaktifkan.',
      };
    }
    if (res.status === 404 || bodyText.includes('PGRST205') || bodyText.includes('does not exist')) {
      return {
        ok: false,
        message:
          'Server Supabase terjangkau, tetapi tabel E-Rapor belum dibuat. Jalankan Skrip SQL di bawah pada Supabase SQL Editor.',
      };
    }
    return {
      ok: false,
      message: `Koneksi gagal (HTTP ${res.status}): ${bodyText || res.statusText}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Tidak dapat menghubungi Supabase: ${(err as Error).message}`,
    };
  }
}

export function buildPostgrestInList(values: Array<string | number>): string {
  return values
    .map((v) =>
      typeof v === 'number'
        ? String(v)
        : `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
    )
    .join(',');
}

async function upsertTable(
  baseUrl: string,
  anonKey: string,
  table: string,
  rows: Record<string, unknown>[],
  onConflict?: string
): Promise<void> {
  if (rows.length === 0) return;
  const query = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const res = await fetch(`${baseUrl}/rest/v1/${table}${query}`, {
      method: 'POST',
      headers: buildSupabaseHeaders(anonKey, {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify(chunk),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Tabel ${table}: HTTP ${res.status} — ${errText}`);
    }
  }
}

async function selectTable<T>(
  baseUrl: string,
  anonKey: string,
  table: string,
  columns = '*'
): Promise<T[]> {
  const res = await fetch(`${baseUrl}/rest/v1/${table}?select=${encodeURIComponent(columns)}`, {
    method: 'GET',
    headers: buildSupabaseHeaders(anonKey),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Tabel ${table}: HTTP ${res.status} — ${errText}`);
  }
  return (await res.json()) as T[];
}

async function deleteByFilter(
  baseUrl: string,
  anonKey: string,
  table: string,
  filterQuery: string
): Promise<void> {
  const res = await fetch(`${baseUrl}/rest/v1/${table}?${filterQuery}`, {
    method: 'DELETE',
    headers: buildSupabaseHeaders(anonKey, { Prefer: 'return=minimal' }),
  });
  if (!res.ok && res.status !== 404) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Hapus tabel ${table}: HTTP ${res.status} — ${errText}`);
  }
}

async function pruneSingleKeyTable(
  baseUrl: string,
  anonKey: string,
  table: string,
  pkCol: string,
  keepKeys: string[]
): Promise<void> {
  const remoteRows = await selectTable<Record<string, unknown>>(baseUrl, anonKey, table, pkCol);
  const keepSet = new Set(keepKeys.map((k) => String(k).trim()));
  const toDelete = remoteRows
    .map((r) => String(r[pkCol] ?? '').trim())
    .filter((id) => id !== '' && !keepSet.has(id));
  if (toDelete.length === 0) return;

  const chunkSize = 50;
  for (let i = 0; i < toDelete.length; i += chunkSize) {
    const chunk = toDelete.slice(i, i + chunkSize);
    await deleteByFilter(baseUrl, anonKey, table, `${pkCol}=in.(${buildPostgrestInList(chunk)})`);
  }
}

function isMissingSupabaseTableError(err: unknown): boolean {
  const msg = String((err as Error)?.message || '');
  return msg.includes('HTTP 404') || msg.includes('PGRST205') || msg.includes('does not exist');
}

export async function pushDatabaseToSupabase(
  cfg: SupabaseConfig,
  db: EraporDatabase
): Promise<{ ok: boolean; message: string }> {
  const check = validateSupabaseConfig(cfg);
  if (!check.valid) return { ok: false, message: check.message };

  const baseUrl = normalizeSupabaseUrl(cfg.url);
  const nowIso = new Date().toISOString();
  const parsedScale = getParsedScaleConfig(db.school);

  try {
    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_sekolah',
      [{ id: 'DEFAULT', config: db.school, updated_at: nowIso }],
      'id'
    );

    try {
      await upsertTable(
        baseUrl,
        cfg.anonKey,
        'erapor_skala',
        [
          {
            id: 'DEFAULT',
            skor_min: parsedScale.skorMin,
            skor_max: parsedScale.skorMax,
            rapor_min: parsedScale.raporMin,
            rapor_max: parsedScale.raporMax,
            tiers: parsedScale.tiers,
            updated_at: nowIso,
          },
        ],
        'id'
      );
    } catch (err) {
      if (!isMissingSupabaseTableError(err)) throw err;
    }

    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_pejabat',
      db.pejabat.map((p) => ({
        id: p.ID,
        jabatan: p.Jabatan,
        nama_lengkap: p.Nama_Lengkap,
        nip: p.NIP || p.NIP_NIY || '',
        keterangan_tambahan: p.Keterangan_Tambahan || '',
        updated_at: nowIso,
      })),
      'id'
    );

    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_akun',
      db.akunList.map((a) => ({
        username: a.Username,
        password: a.Password,
        role: a.Role,
        id_pejabat: a.ID_Pejabat || '',
        nama_tampilan: a.Nama_Tampilan,
        status: a.Status || 'Aktif',
        updated_at: nowIso,
      })),
      'username'
    );

    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_siswa',
      db.siswa.map((s) => ({
        nis: s.NIS,
        jenjang: s.Jenjang,
        nisn: s.NISN || '',
        nik: s.NIK || '',
        nama_siswa: s.Nama_Siswa,
        ttl: s.TTL || '',
        jk: s.JK || 'Laki-laki',
        agama: s.Agama || 'Islam',
        kelas: s.Kelas || '',
        kamar: s.Kamar || '',
        alamat: s.Alamat || '',
        nama_ortu: s.Nama_Ortu || '',
        id_wali_asuh: s.ID_Wali_Asuh || '',
        id_wali_asrama: s.ID_Wali_Asrama || '',
        foto_url: s.Foto_URL || '',
        updated_at: nowIso,
      })),
      'nis'
    );

    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_indikator',
      db.indikator.map((i) => ({
        jenjang: i.Jenjang,
        no_urut: Number(i.No),
        kode_aspek: i.Kode_Aspek,
        aspek: i.Aspek,
        sub_aspek: i.Sub_Aspek,
        indikator: i.Indikator,
        desc_1: i.Desc_1 || '-',
        desc_2: i.Desc_2 || '-',
        desc_3: i.Desc_3 || '-',
        desc_4: i.Desc_4 || '-',
        updated_at: nowIso,
      })),
      'jenjang,no_urut'
    );

    // Sinkronisasi penghapusan pejabat, akun, siswa, indikator, catatan harian, skor & workflow
    await Promise.all([
      pruneSingleKeyTable(
        baseUrl,
        cfg.anonKey,
        'erapor_pejabat',
        'id',
        db.pejabat.map((p) => p.ID)
      ),
      pruneSingleKeyTable(
        baseUrl,
        cfg.anonKey,
        'erapor_akun',
        'username',
        db.akunList.map((a) => a.Username)
      ),
      pruneSingleKeyTable(
        baseUrl,
        cfg.anonKey,
        'erapor_siswa',
        'nis',
        db.siswa.map((s) => s.NIS)
      ),
      (async () => {
        const remoteInds = await selectTable<{ jenjang: string; no_urut: number }>(
          baseUrl,
          cfg.anonKey,
          'erapor_indikator',
          'jenjang,no_urut'
        );
        const keepIndSet = new Set(db.indikator.map((i) => `${i.Jenjang}_${Number(i.No)}`));
        const missingByJg: Record<string, number[]> = {};
        remoteInds.forEach((ri) => {
          if (!keepIndSet.has(`${ri.jenjang}_${Number(ri.no_urut)}`)) {
            if (!missingByJg[ri.jenjang]) missingByJg[ri.jenjang] = [];
            missingByJg[ri.jenjang].push(Number(ri.no_urut));
          }
        });
        for (const [jg, nos] of Object.entries(missingByJg)) {
          for (let i = 0; i < nos.length; i += 50) {
            const chunk = nos.slice(i, i + 50);
            await deleteByFilter(
              baseUrl,
              cfg.anonKey,
              'erapor_indikator',
              `jenjang=eq.${encodeURIComponent(jg)}&no_urut=in.(${buildPostgrestInList(chunk)})`
            );
          }
        }
      })(),
    ]);

    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_catatan_harian',
      db.catatanHarian.map((c) => ({
        id_log: c.ID_Log,
        tanggal: c.Tanggal,
        nis: c.NIS,
        kode_indikator: c.Kode_Indikator,
        catatan_observasi: c.Catatan_Observasi,
        tindak_lanjut: c.Tindak_Lanjut || '',
        pencatat: c.Pencatat || '',
        updated_at: nowIso,
      })),
      'id_log'
    );
    await pruneSingleKeyTable(
      baseUrl,
      cfg.anonKey,
      'erapor_catatan_harian',
      'id_log',
      db.catatanHarian.map((c) => c.ID_Log)
    );

    const scoreRows: Record<string, unknown>[] = [];
    const keepScoreKeys = new Set<string>();
    Object.entries(db.scores || {}).forEach(([semester, byNis]) => {
      Object.entries(byNis || {}).forEach(([nis, byNo]) => {
        Object.entries(byNo || {}).forEach(([noStr, sc]) => {
          const noNum = Number(noStr);
          keepScoreKeys.add(`${semester}::${nis}::${noNum}`);
          scoreRows.push({
            semester,
            nis,
            no_indikator: noNum,
            bln1: sc.Bln1 || '',
            bln2: sc.Bln2 || '',
            bln3: sc.Bln3 || '',
            bln4: sc.Bln4 || '',
            bln5: sc.Bln5 || '',
            bln6: sc.Bln6 || '',
            rata_rata: sc.Rata_Rata || '',
            nilai_rapor: sc.Nilai_Rapor ?? null,
            predikat: sc.Predikat || '-',
            deskripsi: sc.Deskripsi || '-',
            updated_at: nowIso,
          });
        });
      });
    });
    await upsertTable(
      baseUrl,
      cfg.anonKey,
      'erapor_scores',
      scoreRows,
      'semester,nis,no_indikator'
    );
    const remoteScoreKeys = await selectTable<{ semester: string; nis: string; no_indikator: number }>(
      baseUrl,
      cfg.anonKey,
      'erapor_scores',
      'semester,nis,no_indikator'
    );
    const missingScoresBySemNis = new Map<string, { semester: string; nis: string; nos: number[] }>();
    remoteScoreKeys.forEach((rs) => {
      if (!keepScoreKeys.has(`${rs.semester}::${rs.nis}::${Number(rs.no_indikator)}`)) {
        const groupKey = `${rs.semester}::${rs.nis}`;
        const existing = missingScoresBySemNis.get(groupKey) || {
          semester: rs.semester,
          nis: rs.nis,
          nos: [],
        };
        existing.nos.push(Number(rs.no_indikator));
        missingScoresBySemNis.set(groupKey, existing);
      }
    });
    for (const grp of missingScoresBySemNis.values()) {
      for (let i = 0; i < grp.nos.length; i += 50) {
        const chunk = grp.nos.slice(i, i + 50);
        await deleteByFilter(
          baseUrl,
          cfg.anonKey,
          'erapor_scores',
          `semester=eq.${encodeURIComponent(grp.semester)}&nis=eq.${encodeURIComponent(grp.nis)}&no_indikator=in.(${buildPostgrestInList(chunk)})`
        );
      }
    }

    const wfRows: Record<string, unknown>[] = [];
    const keepWfKeys = new Set<string>();
    Object.entries(db.catatanRapor || {}).forEach(([semester, byNis]) => {
      Object.entries(byNis || {}).forEach(([nis, wf]) => {
        keepWfKeys.add(`${semester}::${nis}`);
        wfRows.push({
          semester,
          nis,
          catatan_wali: wf.catatanWali || '',
          catatan_wali_asuh: wf.catatanWaliAsuh || '',
          status_workflow: wf.statusWorkflow || 'DRAFT_INPUT',
          verified_by: wf.verifiedBy || '',
          approved_by: wf.approvedBy || '',
          updated_at: nowIso,
        });
      });
    });
    await upsertTable(baseUrl, cfg.anonKey, 'erapor_catatan_rapor', wfRows, 'semester,nis');
    const remoteWfKeys = await selectTable<{ semester: string; nis: string }>(
      baseUrl,
      cfg.anonKey,
      'erapor_catatan_rapor',
      'semester,nis'
    );
    const missingWfBySem = new Map<string, string[]>();
    remoteWfKeys.forEach((rw) => {
      if (!keepWfKeys.has(`${rw.semester}::${rw.nis}`)) {
        const arr = missingWfBySem.get(rw.semester) || [];
        arr.push(rw.nis);
        missingWfBySem.set(rw.semester, arr);
      }
    });
    for (const [sem, nises] of missingWfBySem.entries()) {
      for (let i = 0; i < nises.length; i += 50) {
        const chunk = nises.slice(i, i + 50);
        await deleteByFilter(
          baseUrl,
          cfg.anonKey,
          'erapor_catatan_rapor',
          `semester=eq.${encodeURIComponent(sem)}&nis=in.(${buildPostgrestInList(chunk)})`
        );
      }
    }

    return {
      ok: true,
      message: `Seluruh data (${db.siswa.length} siswa, ${db.indikator.length} indikator, ${scoreRows.length} skor) berhasil disinkronkan ke Supabase.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal sinkronisasi ke Supabase: ${(err as Error).message}`,
    };
  }
}

export async function pullDatabaseFromSupabase(
  cfg: SupabaseConfig,
  fallbackDb: EraporDatabase
): Promise<{ ok: boolean; message: string; db?: EraporDatabase }> {
  const check = validateSupabaseConfig(cfg);
  if (!check.valid) return { ok: false, message: check.message };

  const baseUrl = normalizeSupabaseUrl(cfg.url);

  try {
    const [
      sekolahRows,
      skalaRows,
      pejabatRows,
      akunRows,
      siswaRows,
      indRows,
      harianRows,
      scoreRows,
      wfRows,
    ] = await Promise.all([
      selectTable<{ id: string; config: Partial<SchoolIdentity> }>(baseUrl, cfg.anonKey, 'erapor_sekolah'),
      selectTable<{
        id: string;
        skor_min: number;
        skor_max: number;
        rapor_min: number;
        rapor_max: number;
        tiers: unknown;
      }>(baseUrl, cfg.anonKey, 'erapor_skala').catch(() => []),
      selectTable<{ id: string; jabatan: string; nama_lengkap: string; nip: string; keterangan_tambahan: string }>(baseUrl, cfg.anonKey, 'erapor_pejabat'),
      selectTable<{ username: string; password: string; role: AkunPengguna['Role']; id_pejabat: string; nama_tampilan: string; status: string }>(baseUrl, cfg.anonKey, 'erapor_akun'),
      selectTable<{ nis: string; jenjang: Jenjang; nisn: string; nik: string; nama_siswa: string; ttl: string; jk: string; agama: string; kelas: string; kamar: string; alamat: string; nama_ortu: string; id_wali_asuh: string; id_wali_asrama: string; foto_url: string }>(baseUrl, cfg.anonKey, 'erapor_siswa'),
      selectTable<{ jenjang: Jenjang; no_urut: number; kode_aspek: string; aspek: string; sub_aspek: string; indikator: string; desc_1: string; desc_2: string; desc_3: string; desc_4: string }>(baseUrl, cfg.anonKey, 'erapor_indikator'),
      selectTable<{ id_log: string; tanggal: string; nis: string; kode_indikator: string; catatan_observasi: string; tindak_lanjut: string; pencatat: string }>(baseUrl, cfg.anonKey, 'erapor_catatan_harian'),
      selectTable<{ semester: string; nis: string; no_indikator: number; bln1: string; bln2: string; bln3: string; bln4: string; bln5: string; bln6: string; rata_rata: string; nilai_rapor: number | null; predikat: string; deskripsi: string }>(baseUrl, cfg.anonKey, 'erapor_scores'),
      selectTable<{ semester: string; nis: string; catatan_wali: string; catatan_wali_asuh: string; status_workflow: WorkflowStatus; verified_by: string; approved_by: string }>(baseUrl, cfg.anonKey, 'erapor_catatan_rapor'),
    ]);

    const school: SchoolIdentity = sekolahRows[0]?.config
      ? { ...fallbackDb.school, ...sekolahRows[0].config }
      : { ...fallbackDb.school };

    if (
      skalaRows[0] &&
      Array.isArray(skalaRows[0].tiers) &&
      skalaRows[0].tiers.length === 4 &&
      !school.Scale_Config_JSON
    ) {
      school.Scale_Config_JSON = JSON.stringify({
        skorMin: Number(skalaRows[0].skor_min ?? 1),
        skorMax: Number(skalaRows[0].skor_max ?? 4),
        raporMin: Number(skalaRows[0].rapor_min ?? 10),
        raporMax: Number(skalaRows[0].rapor_max ?? 100),
        tiers: skalaRows[0].tiers,
      });
    }

    const remoteInitialized =
      sekolahRows.length > 0 ||
      pejabatRows.length > 0 ||
      akunRows.length > 0 ||
      siswaRows.length > 0 ||
      indRows.length > 0;

    const pejabat: Pejabat[] =
      pejabatRows.length > 0 || remoteInitialized
        ? pejabatRows.map((p) => ({
            ID: p.id,
            Jabatan: p.jabatan,
            Nama_Lengkap: p.nama_lengkap,
            NIP: p.nip || '',
            Keterangan_Tambahan: p.keterangan_tambahan || '',
          }))
        : fallbackDb.pejabat;

    const akunList: AkunPengguna[] =
      akunRows.length > 0
        ? akunRows.map((a) => ({
            Username: a.username,
            Password: a.password,
            Role: a.role,
            ID_Pejabat: a.id_pejabat || '',
            Nama_Tampilan: a.nama_tampilan,
            Status: a.status || 'Aktif',
          }))
        : fallbackDb.akunList;

    const siswa: Siswa[] =
      siswaRows.length > 0 || remoteInitialized
        ? siswaRows.map((s) => ({
            NIS: s.nis,
            Jenjang: s.jenjang,
            NISN: s.nisn || '',
            NIK: s.nik || '',
            Nama_Siswa: s.nama_siswa,
            TTL: s.ttl || '',
            JK: s.jk || 'Laki-laki',
            Agama: s.agama || 'Islam',
            Kelas: s.kelas || '',
            Kamar: s.kamar || '',
            Alamat: s.alamat || '',
            Nama_Ortu: s.nama_ortu || '',
            ID_Wali_Asuh: s.id_wali_asuh || '',
            ID_Wali_Asrama: s.id_wali_asrama || '',
            Foto_URL: s.foto_url || '',
          }))
        : fallbackDb.siswa;

    const indikator: Indikator[] =
      indRows.length > 0
        ? indRows
            .map((i) => ({
              Jenjang: i.jenjang,
              No: Number(i.no_urut),
              Kode_Aspek: i.kode_aspek,
              Aspek: i.aspek,
              Sub_Aspek: i.sub_aspek,
              Indikator: i.indikator,
              Desc_1: i.desc_1 || '-',
              Desc_2: i.desc_2 || '-',
              Desc_3: i.desc_3 || '-',
              Desc_4: i.desc_4 || '-',
            }))
            .sort((a, b) =>
              a.Jenjang !== b.Jenjang ? a.Jenjang.localeCompare(b.Jenjang) : a.No - b.No
            )
        : fallbackDb.indikator;

    const catatanHarian: CatatanHarian[] =
      harianRows.length > 0 || remoteInitialized
        ? harianRows.map((h) => ({
            ID_Log: h.id_log,
            Tanggal: h.tanggal,
            NIS: h.nis,
            Kode_Indikator: h.kode_indikator,
            Catatan_Observasi: h.catatan_observasi,
            Tindak_Lanjut: h.tindak_lanjut || '',
            Pencatat: h.pencatat || '',
          }))
        : fallbackDb.catatanHarian;

    const scores: Record<string, Record<string, Record<number, MonthlyScoreEntry>>> = {};
    scoreRows.forEach((r) => {
      if (!scores[r.semester]) scores[r.semester] = {};
      if (!scores[r.semester][r.nis]) scores[r.semester][r.nis] = {};
      scores[r.semester][r.nis][Number(r.no_indikator)] = {
        No: Number(r.no_indikator),
        Bln1: r.bln1 || '',
        Bln2: r.bln2 || '',
        Bln3: r.bln3 || '',
        Bln4: r.bln4 || '',
        Bln5: r.bln5 || '',
        Bln6: r.bln6 || '',
        Rata_Rata: r.rata_rata || '',
        Nilai_Rapor: r.nilai_rapor ?? undefined,
        Predikat: r.predikat || '-',
        Deskripsi: r.deskripsi || '-',
      };
    });

    const catatanRapor: Record<string, Record<string, CatatanRaporWorkflow>> = {};
    wfRows.forEach((w) => {
      if (!catatanRapor[w.semester]) catatanRapor[w.semester] = {};
      catatanRapor[w.semester][w.nis] = {
        catatanWali: w.catatan_wali || '',
        catatanWaliAsuh: w.catatan_wali_asuh || '',
        statusWorkflow: w.status_workflow || 'DRAFT_INPUT',
        verifiedBy: w.verified_by || '',
        approvedBy: w.approved_by || '',
      };
    });

    const nextDb: EraporDatabase = {
      school,
      pejabat,
      akunList,
      siswa,
      indikator,
      catatanHarian,
      scores: Object.keys(scores).length > 0 || remoteInitialized ? scores : fallbackDb.scores,
      catatanRapor:
        Object.keys(catatanRapor).length > 0 || remoteInitialized
          ? catatanRapor
          : fallbackDb.catatanRapor,
    };

    return {
      ok: true,
      message: `Data berhasil ditarik dari Supabase (${siswa.length} siswa, ${indikator.length} indikator).`,
      db: nextDb,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal menarik data dari Supabase: ${(err as Error).message}`,
    };
  }
}
