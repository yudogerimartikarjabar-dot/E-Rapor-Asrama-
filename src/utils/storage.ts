import { createInitialDatabase, ASPEK_NAMES, EXTRA_SAMPLE_STUDENTS } from '../data/seedData';
import type {
  AkunPengguna,
  CatatanHarian,
  EraporDatabase,
  Indikator,
  Jenjang,
  MonthlyScoreEntry,
  Pejabat,
  SchoolIdentity,
  SessionUser,
  Siswa,
  SupabaseConfig,
  WorkflowStatus,
} from '../types/erapor';
import { computeIndicatorRow, getParsedScaleConfig } from './scoring';
import { DEFAULT_SUPABASE_CONFIG } from './supabaseSync';

export const STORAGE_KEY = 'erapor_asrama_db_v1';
const SESSION_KEY = 'erapor_asrama_session_v1';
export const SUPABASE_KEY = 'erapor_asrama_supabase_v1';

export function loadSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(SUPABASE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      const url = String(parsed.url || '').trim();
      const anonKey = String(parsed.anonKey || '').trim();
      if (url && anonKey) {
        return {
          url,
          anonKey,
          autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : DEFAULT_SUPABASE_CONFIG.autoSync,
          lastSyncAt: parsed.lastSyncAt,
        };
      }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SUPABASE_CONFIG };
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  try {
    localStorage.setItem(SUPABASE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function clearSupabaseConfig(): SupabaseConfig {
  try {
    localStorage.removeItem(SUPABASE_KEY);
  } catch {
    // ignore
  }
  return { ...DEFAULT_SUPABASE_CONFIG };
}

function dedupeByKey<T>(items: T[], getKey: (item: T, index: number) => string): T[] {
  const map = new Map<string, T>();
  items.forEach((item, index) => {
    const key = getKey(item, index);
    map.set(key, item);
  });
  return Array.from(map.values());
}

export function sanitizeDatabase(raw: EraporDatabase): EraporDatabase {
  const pejabat = dedupeByKey(Array.isArray(raw.pejabat) ? raw.pejabat : [], (p, idx) => {
    const cleanId = String(p.ID || '').trim();
    return cleanId || `PJ-AUTO-${idx + 1}`;
  }).map((p, idx) => ({
    ...p,
    ID: String(p.ID || '').trim() || `PJ-AUTO-${idx + 1}`,
  }));

  const akunList = dedupeByKey(
    (Array.isArray(raw.akunList) ? raw.akunList : []).filter((a) => String(a.Username || '').trim() !== ''),
    (a) => String(a.Username).trim().toLowerCase()
  ).map((a) => ({
    ...a,
    Username: String(a.Username).trim(),
  }));

  const siswa = dedupeByKey(
    (Array.isArray(raw.siswa) ? raw.siswa : []).filter((s) => String(s.NIS || '').trim() !== ''),
    (s) => String(s.NIS).trim()
  ).map((s) => ({
    ...s,
    NIS: String(s.NIS).trim(),
  }));

  const indikator = dedupeByKey(Array.isArray(raw.indikator) ? raw.indikator : [], (ind) => {
    const jg = String(ind.Jenjang || 'SRMP').toUpperCase();
    return `${jg}_${Number(ind.No)}`;
  });

  const catatanHarianRaw = dedupeByKey(
    Array.isArray(raw.catatanHarian) ? raw.catatanHarian : [],
    (c, idx) => String(c.ID_Log || '').trim() || `LOG-AUTO-${idx + 1}`
  );

  // Prune orphan student references when student roster is present
  const validNisSet = new Set(siswa.map((s) => s.NIS));
  const catatanHarian =
    validNisSet.size > 0 ? catatanHarianRaw.filter((c) => validNisSet.has(String(c.NIS).trim())) : catatanHarianRaw;

  const scores: EraporDatabase['scores'] = {};
  Object.entries(raw.scores || {}).forEach(([sem, byNis]) => {
    const cleanByNis: Record<string, Record<number, MonthlyScoreEntry>> = {};
    Object.entries(byNis || {}).forEach(([nis, byNo]) => {
      if (validNisSet.size > 0 && !validNisSet.has(String(nis).trim())) return;
      cleanByNis[String(nis).trim()] = byNo;
    });
    scores[sem] = cleanByNis;
  });

  const catatanRapor: EraporDatabase['catatanRapor'] = {};
  Object.entries(raw.catatanRapor || {}).forEach(([sem, byNis]) => {
    const cleanByNis: EraporDatabase['catatanRapor'][string] = {};
    Object.entries(byNis || {}).forEach(([nis, wf]) => {
      if (validNisSet.size > 0 && !validNisSet.has(String(nis).trim())) return;
      cleanByNis[String(nis).trim()] = wf;
    });
    catatanRapor[sem] = cleanByNis;
  });

  return {
    ...raw,
    pejabat,
    akunList,
    siswa,
    indikator,
    catatanHarian,
    scores,
    catatanRapor,
  };
}

export function loadDatabase(): EraporDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as EraporDatabase;
      const sanitized = sanitizeDatabase(parsed);
      saveDatabase(sanitized);
      return sanitized;
    }
  } catch {
    // ignore corrupted storage and fall back to seed
  }
  const initial = createInitialDatabase();
  saveDatabase(initial);
  return initial;
}

export function saveDatabase(db: EraporDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // storage quota fallback ignored gracefully
  }
}

export function loadSavedSession(): { user: SessionUser; lastActivity: number } | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { user: SessionUser; lastActivity: number };
  } catch {
    return null;
  }
}

export function persistSession(user: SessionUser): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user, lastActivity: Date.now() }));
  } catch {
    // ignore
  }
}

export function clearPersistedSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function authenticateUser(
  db: EraporDatabase,
  username: string,
  password: string
): { status: 'success'; user: SessionUser } | { status: 'error'; message: string } {
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = password.trim();
  const akun = db.akunList.find(
    (a) => a.Username.trim().toLowerCase() === cleanUser && String(a.Password).trim() === cleanPass
  );
  if (!akun) {
    return { status: 'error', message: 'Username atau kata sandi salah!' };
  }
  if (akun.Status !== 'Aktif') {
    return { status: 'error', message: 'Akun Anda berstatus Non-Aktif. Hubungi Admin Asrama.' };
  }
  return {
    status: 'success',
    user: {
      Username: akun.Username,
      Role: akun.Role,
      ID_Pejabat: akun.ID_Pejabat,
      Nama_Tampilan: akun.Nama_Tampilan,
    },
  };
}

export function reconcileSessionUser(
  user: SessionUser | null,
  db: EraporDatabase
): { user: SessionUser | null; reason?: string } {
  if (!user) return { user: null };
  const cleanUser = String(user.Username || '').trim().toLowerCase();
  const akun = db.akunList.find(
    (a) => String(a.Username || '').trim().toLowerCase() === cleanUser
  );
  if (!akun) {
    return {
      user: null,
      reason: 'Akun Anda tidak ditemukan atau telah dihapus oleh Administrator.',
    };
  }
  if (akun.Status !== 'Aktif') {
    return {
      user: null,
      reason: 'Akun Anda berstatus Non-Aktif. Hubungi Admin Asrama.',
    };
  }
  const linkedPejabat = akun.ID_Pejabat
    ? db.pejabat.find((p) => String(p.ID).trim() === String(akun.ID_Pejabat).trim())
    : undefined;
  return {
    user: {
      Username: akun.Username,
      Role: akun.Role,
      ID_Pejabat: akun.ID_Pejabat,
      Nama_Tampilan:
        linkedPejabat && akun.Role !== 'ADMIN' ? linkedPejabat.Nama_Lengkap : akun.Nama_Tampilan,
    },
  };
}

export function recalculateCachedScoresForDb(db: EraporDatabase): EraporDatabase {
  const scale = getParsedScaleConfig(db.school);
  const studentJgMap = new Map<string, Jenjang>();
  db.siswa.forEach((s) => studentJgMap.set(s.NIS, s.Jenjang || 'SRMP'));

  const indByJgAndNo = new Map<string, Indikator>();
  db.indikator.forEach((i) => {
    indByJgAndNo.set(`${i.Jenjang}_${Number(i.No)}`, i);
  });

  const nextScores: EraporDatabase['scores'] = {};
  Object.entries(db.scores || {}).forEach(([sem, byNis]) => {
    const nextByNis: Record<string, Record<number, MonthlyScoreEntry>> = {};
    Object.entries(byNis || {}).forEach(([nis, byNo]) => {
      const jg = studentJgMap.get(nis) || 'SRMP';
      const nextByNo: Record<number, MonthlyScoreEntry> = {};
      Object.entries(byNo || {}).forEach(([noStr, entry]) => {
        const no = Number(noStr);
        const masterInd = indByJgAndNo.get(`${jg}_${no}`);
        const computed = computeIndicatorRow(entry, masterInd, scale);
        nextByNo[no] = {
          ...entry,
          No: no,
          Rata_Rata: computed.avgDisplay,
          Nilai_Rapor: computed.rounded1to4 ?? undefined,
          Predikat: computed.predikat,
          Deskripsi: computed.deskripsi,
        };
      });
      nextByNis[nis] = nextByNo;
    });
    nextScores[sem] = nextByNis;
  });

  return {
    ...db,
    scores: nextScores,
  };
}

export function pruneOrphanScoresByIndikator(
  db: EraporDatabase,
  targetJenjangs: Jenjang[]
): EraporDatabase {
  if (!targetJenjangs.length) return db;
  const studentJgMap = new Map<string, Jenjang>();
  db.siswa.forEach((s) => studentJgMap.set(s.NIS, s.Jenjang || 'SRMP'));

  const validNosByJg = new Map<Jenjang, Set<number>>();
  targetJenjangs.forEach((jg) => {
    const nos = new Set(
      db.indikator.filter((i) => i.Jenjang === jg).map((i) => Number(i.No))
    );
    if (nos.size > 0) {
      validNosByJg.set(jg, nos);
    }
  });
  if (validNosByJg.size === 0) return db;

  const nextScores: EraporDatabase['scores'] = {};
  Object.entries(db.scores || {}).forEach(([sem, byNis]) => {
    const nextByNis: Record<string, Record<number, MonthlyScoreEntry>> = {};
    Object.entries(byNis || {}).forEach(([nis, byNo]) => {
      const jg = studentJgMap.get(nis) || 'SRMP';
      const validSet = validNosByJg.get(jg);
      if (!validSet) {
        nextByNis[nis] = byNo;
        return;
      }
      const nextByNo: Record<number, MonthlyScoreEntry> = {};
      Object.entries(byNo || {}).forEach(([noStr, entry]) => {
        const no = Number(noStr);
        if (validSet.has(no)) {
          nextByNo[no] = entry;
        }
      });
      nextByNis[nis] = nextByNo;
    });
    nextScores[sem] = nextByNis;
  });

  return {
    ...db,
    scores: nextScores,
  };
}

export function updateSchoolIdentity(db: EraporDatabase, patch: Partial<SchoolIdentity>): EraporDatabase {
  let next: EraporDatabase = {
    ...db,
    school: { ...db.school, ...patch },
  };
  if (patch.Scale_Config_JSON !== undefined) {
    next = recalculateCachedScoresForDb(next);
  }
  saveDatabase(next);
  return next;
}

export function upsertPejabat(db: EraporDatabase, item: Pejabat): EraporDatabase {
  const list = [...db.pejabat];
  const cleanId = String(item.ID || '').trim();
  let resolvedId = cleanId;
  if (cleanId) {
    const normalized = { ...item, ID: cleanId };
    const idx = list.findIndex((p) => p.ID === cleanId);
    if (idx >= 0) list[idx] = normalized;
    else list.push(normalized);
  } else {
    const existingIds = new Set(list.map((p) => p.ID));
    let seq = Date.now() % 100000;
    let newId = `PJ-${seq}`;
    while (existingIds.has(newId)) {
      seq++;
      newId = `PJ-${seq}`;
    }
    resolvedId = newId;
    list.push({ ...item, ID: newId });
  }
  const updatedAkunList = db.akunList.map((a) =>
    resolvedId && a.ID_Pejabat === resolvedId && a.Role !== 'ADMIN' && item.Nama_Lengkap
      ? { ...a, Nama_Tampilan: item.Nama_Lengkap }
      : a
  );
  const next = { ...db, pejabat: list, akunList: updatedAkunList };
  saveDatabase(next);
  return next;
}

export function deletePejabatById(db: EraporDatabase, id: string): EraporDatabase {
  const next: EraporDatabase = {
    ...db,
    pejabat: db.pejabat.filter((p) => p.ID !== id),
    akunList: db.akunList.map((a) => (a.ID_Pejabat === id ? { ...a, ID_Pejabat: '' } : a)),
    siswa: db.siswa.map((s) => ({
      ...s,
      ID_Wali_Asuh: s.ID_Wali_Asuh === id ? '' : s.ID_Wali_Asuh,
      ID_Wali_Asrama: s.ID_Wali_Asrama === id ? '' : s.ID_Wali_Asrama,
    })),
  };
  saveDatabase(next);
  return next;
}

export function upsertAkun(db: EraporDatabase, item: AkunPengguna): EraporDatabase {
  const list = [...db.akunList];
  const idx = list.findIndex((a) => a.Username.toLowerCase() === item.Username.toLowerCase());
  if (idx >= 0) list[idx] = item;
  else list.push(item);
  const next = { ...db, akunList: list };
  saveDatabase(next);
  return next;
}

export function deleteAkunByUsername(db: EraporDatabase, username: string): EraporDatabase {
  const next = { ...db, akunList: db.akunList.filter((a) => a.Username !== username) };
  saveDatabase(next);
  return next;
}

export function upsertSiswa(
  db: EraporDatabase,
  item: Siswa,
  isEdit: boolean
): { db: EraporDatabase; status: 'success' | 'error'; message: string } {
  const list = [...db.siswa];
  const idx = list.findIndex((s) => s.NIS === item.NIS);
  if (idx >= 0) {
    if (!isEdit) {
      return { db, status: 'error', message: `NIS ${item.NIS} sudah terdaftar di database.` };
    }
    list[idx] = { ...list[idx], ...item };
  } else {
    list.push(item);
  }
  const next = { ...db, siswa: list };
  saveDatabase(next);
  return { db: next, status: 'success', message: 'Data peserta didik berhasil disimpan.' };
}

export function deleteSiswaByNis(db: EraporDatabase, nis: string): EraporDatabase {
  const cleanScores: EraporDatabase['scores'] = {};
  Object.entries(db.scores || {}).forEach(([sem, byNis]) => {
    const rest = { ...(byNis || {}) };
    delete rest[nis];
    cleanScores[sem] = rest;
  });
  const cleanCatatanRapor: EraporDatabase['catatanRapor'] = {};
  Object.entries(db.catatanRapor || {}).forEach(([sem, byNis]) => {
    const rest = { ...(byNis || {}) };
    delete rest[nis];
    cleanCatatanRapor[sem] = rest;
  });
  const next: EraporDatabase = {
    ...db,
    siswa: db.siswa.filter((s) => s.NIS !== nis),
    catatanHarian: db.catatanHarian.filter((c) => c.NIS !== nis),
    scores: cleanScores,
    catatanRapor: cleanCatatanRapor,
  };
  saveDatabase(next);
  return next;
}

export function updateSiswaPhoto(db: EraporDatabase, nis: string, fotoUrl: string): EraporDatabase {
  const list = db.siswa.map((s) => (s.NIS === nis ? { ...s, Foto_URL: fotoUrl } : s));
  const next = { ...db, siswa: list };
  saveDatabase(next);
  return next;
}

export function seedSampleStudentsToDb(db: EraporDatabase): { db: EraporDatabase; added: number } {
  const existingNis = new Set(db.siswa.map((s) => String(s.NIS)));
  const list = [...db.siswa];
  let added = 0;
  EXTRA_SAMPLE_STUDENTS.forEach((s) => {
    if (!existingNis.has(String(s.NIS))) {
      list.push({ ...s });
      added++;
    }
  });
  const next = { ...db, siswa: list };
  saveDatabase(next);
  return { db: next, added };
}

export function upsertIndikator(
  db: EraporDatabase,
  payload: {
    Jenjang: Jenjang;
    No: number;
    Kode_Aspek: string;
    Aspek?: string;
    Sub_Aspek: string;
    Indikator: string;
    Desc_1: string;
    Desc_2: string;
    Desc_3: string;
    Desc_4: string;
    Orig_No?: number;
    Orig_Jenjang?: Jenjang;
  },
  isEdit: boolean
): { db: EraporDatabase; status: 'success' | 'error'; message: string } {
  const jg = payload.Jenjang;
  const no = Number(payload.No);
  const origNo = Number(payload.Orig_No || no);
  const origJg = payload.Orig_Jenjang || jg;

  const existingAspekName = db.indikator.find(
    (i) => String(i.Kode_Aspek) === String(payload.Kode_Aspek)
  )?.Aspek;

  const item: Indikator = {
    Jenjang: jg,
    No: no,
    Kode_Aspek: payload.Kode_Aspek,
    Aspek:
      String(payload.Aspek || '').trim() ||
      existingAspekName ||
      ASPEK_NAMES[payload.Kode_Aspek] ||
      `Aspek ${payload.Kode_Aspek}`,
    Sub_Aspek: payload.Sub_Aspek,
    Indikator: payload.Indikator,
    Desc_1: payload.Desc_1,
    Desc_2: payload.Desc_2,
    Desc_3: payload.Desc_3,
    Desc_4: payload.Desc_4,
  };

  const list = [...db.indikator];
  const idx = list.findIndex((i) => Number(i.No) === origNo && i.Jenjang === origJg);
  if (idx >= 0) {
    if (!isEdit) {
      return { db, status: 'error', message: `Indikator #${no} (${jg}) sudah ada.` };
    }
    list[idx] = item;
  } else {
    list.push(item);
  }
  list.sort((a, b) => Number(a.No) - Number(b.No));
  const next = recalculateCachedScoresForDb({ ...db, indikator: list });
  saveDatabase(next);
  return { db: next, status: 'success', message: `Indikator #${no} (${jg}) berhasil disimpan.` };
}

export function deleteIndikatorItem(db: EraporDatabase, jenjang: Jenjang, no: number): EraporDatabase {
  const studentJgMap = new Map<string, Jenjang>();
  db.siswa.forEach((s) => studentJgMap.set(s.NIS, s.Jenjang || 'SRMP'));

  const nextScores: EraporDatabase['scores'] = {};
  Object.entries(db.scores || {}).forEach(([sem, byNis]) => {
    const nextByNis: Record<string, Record<number, MonthlyScoreEntry>> = {};
    Object.entries(byNis || {}).forEach(([nis, byNo]) => {
      if ((studentJgMap.get(nis) || 'SRMP') === jenjang) {
        const rest = { ...(byNo || {}) };
        delete rest[Number(no)];
        nextByNis[nis] = rest;
      } else {
        nextByNis[nis] = byNo;
      }
    });
    nextScores[sem] = nextByNis;
  });

  const next = {
    ...db,
    indikator: db.indikator.filter((i) => !(i.Jenjang === jenjang && Number(i.No) === Number(no))),
    scores: nextScores,
  };
  saveDatabase(next);
  return next;
}

export function syncMasterIndikatorToDb(db: EraporDatabase): EraporDatabase {
  const fresh = createInitialDatabase();
  const next = recalculateCachedScoresForDb({ ...db, indikator: fresh.indikator });
  saveDatabase(next);
  return next;
}

export function addCatatanHarian(db: EraporDatabase, item: Omit<CatatanHarian, 'ID_Log'>): EraporDatabase {
  const existingLogs = new Set(db.catatanHarian.map((c) => c.ID_Log));
  let seq = Date.now() % 100000;
  let idLog = `LOG-${seq}`;
  while (existingLogs.has(idLog)) {
    seq++;
    idLog = `LOG-${seq}`;
  }
  const newItem: CatatanHarian = {
    ...item,
    ID_Log: idLog,
  };
  const next = { ...db, catatanHarian: [...db.catatanHarian, newItem] };
  saveDatabase(next);
  return next;
}

export function deleteCatatanHarianById(db: EraporDatabase, idLog: string): EraporDatabase {
  const next = { ...db, catatanHarian: db.catatanHarian.filter((c) => c.ID_Log !== idLog) };
  saveDatabase(next);
  return next;
}

export function saveStudentAssessmentToDb(
  db: EraporDatabase,
  nis: string,
  semester: string,
  entries: MonthlyScoreEntry[],
  catatanWali?: string,
  catatanWaliAsuh?: string
): EraporDatabase {
  const student = db.siswa.find((s) => s.NIS === nis);
  const jg = student?.Jenjang || 'SRMP';
  const indLookup = new Map<number, Indikator>();
  db.indikator.forEach((i) => {
    if (i.Jenjang === jg) indLookup.set(Number(i.No), i);
  });

  const scale = getParsedScaleConfig(db.school);
  const nextStudentScores: Record<number, MonthlyScoreEntry> = {};
  entries.forEach((item) => {
    const computed = computeIndicatorRow(item, indLookup.get(Number(item.No)), scale);
    if (computed.avgNumeric !== null && computed.rounded1to4 !== null) {
      nextStudentScores[Number(item.No)] = {
        ...item,
        Rata_Rata: computed.avgDisplay,
        Nilai_Rapor: computed.rounded1to4,
        Predikat: computed.predikat,
        Deskripsi: computed.deskripsi,
      };
    }
  });

  const semScores = { ...(db.scores[semester] || {}), [nis]: nextStudentScores };
  const prevWf = (db.catatanRapor[semester] && db.catatanRapor[semester][nis]) || {
    catatanWali: '',
    catatanWaliAsuh: '',
    statusWorkflow: 'DRAFT_INPUT' as WorkflowStatus,
    verifiedBy: '',
    approvedBy: '',
  };

  const nextWf = {
    ...prevWf,
    catatanWali: catatanWali !== undefined ? catatanWali : prevWf.catatanWali,
    catatanWaliAsuh: catatanWaliAsuh !== undefined ? catatanWaliAsuh : prevWf.catatanWaliAsuh,
  };

  const next: EraporDatabase = {
    ...db,
    scores: { ...db.scores, [semester]: semScores },
    catatanRapor: {
      ...db.catatanRapor,
      [semester]: { ...(db.catatanRapor[semester] || {}), [nis]: nextWf },
    },
  };
  saveDatabase(next);
  return next;
}

export function updateStudentWorkflowInDb(
  db: EraporDatabase,
  user: SessionUser,
  nis: string,
  semester: string,
  nextStatus: WorkflowStatus
): EraporDatabase {
  const prevWf = (db.catatanRapor[semester] && db.catatanRapor[semester][nis]) || {
    catatanWali: '',
    catatanWaliAsuh: '',
    statusWorkflow: 'DRAFT_INPUT' as WorkflowStatus,
    verifiedBy: '',
    approvedBy: '',
  };
  const dateStr = new Date().toLocaleDateString('id-ID');
  const actor = `${user.Nama_Tampilan} (${dateStr})`;
  const updated = { ...prevWf, statusWorkflow: nextStatus };
  if (nextStatus === 'VERIFIED_WALI_ASRAMA') updated.verifiedBy = actor;
  if (nextStatus === 'APPROVED_WAKASEK') updated.approvedBy = actor;
  if (nextStatus === 'DRAFT_INPUT' || nextStatus === 'RETURNED_REVISION') {
    updated.verifiedBy = '';
    updated.approvedBy = '';
  }

  const next: EraporDatabase = {
    ...db,
    catatanRapor: {
      ...db.catatanRapor,
      [semester]: { ...(db.catatanRapor[semester] || {}), [nis]: updated },
    },
  };
  saveDatabase(next);
  return next;
}
