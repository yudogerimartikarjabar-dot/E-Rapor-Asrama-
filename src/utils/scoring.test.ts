import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase, ASPEK_NAMES } from '../data/seedData';
import {
  buildRekapOverview,
  buildStatusAjuanSummary,
  buildStudentSemesterHistory,
  computeIndicatorRow,
  convertScale1to4To100,
  DEFAULT_SCALE_CONFIG,
  extractAspekDefs,
  extractTabularRowsFromMatrices,
  filterSiswaByRole,
  filterStatusAjuanList,
  filterStudentsBySearch,
  filterVerifikasiQueue,
  formatWorkflowLabel,
  getParsedMenuPerms,
  getParsedScaleConfig,
  getWorkflowStepInfo,
  groupIndikatorsByAspek,
  mergeImportedAkunRows,
  mergeImportedIndikatorRows,
  mergeImportedPejabatRows,
  mergeImportedSiswaRows,
} from './scoring';
import {
  buildPostgrestInList,
  buildSupabaseHeaders,
  DEFAULT_SUPABASE_CONFIG,
  normalizeSupabaseUrl,
  SUPABASE_SQL_SCRIPT,
  validateSupabaseConfig,
} from './supabaseSync';
import {
  clearSupabaseConfig,
  deleteIndikatorItem,
  deletePejabatById,
  deleteSiswaByNis,
  loadSupabaseConfig,
  pruneOrphanScoresByIndikator,
  recalculateCachedScoresForDb,
  reconcileSessionUser,
  sanitizeDatabase,
  upsertPejabat,
} from './storage';

test('convertScale1to4To100 converts and clamps scale 1-4 into 10-100', () => {
  assert.equal(convertScale1to4To100(4), 100);
  assert.equal(convertScale1to4To100(3), 75);
  assert.equal(convertScale1to4To100(2), 50);
  assert.equal(convertScale1to4To100(1), 25);
  assert.equal(convertScale1to4To100(0.2), 10);
  assert.equal(convertScale1to4To100(0), null);
});

test('computeIndicatorRow computes average, rounded score, predikat, and description', () => {
  const db = createInitialDatabase();
  const ind1 = db.indikator.find((i) => i.Jenjang === 'SRMP' && i.No === 1);
  const res = computeIndicatorRow(
    { No: 1, Bln1: '4', Bln2: '4', Bln3: '3', Bln4: '4', Bln5: '', Bln6: '' },
    ind1
  );
  assert.equal(res.avgDisplay, '3.75');
  assert.equal(res.rounded1to4, 4);
  assert.equal(res.nilai100, 94);
  assert.equal(res.predikat, 'Sangat Baik');
  assert.equal(res.deskripsi, ind1?.Desc_4);
});

test('filterSiswaByRole gives WALI_ASUH and all roles full synced access to every student in database', () => {
  const db = createInitialDatabase();
  const rizkiStudents = filterSiswaByRole(db.siswa, {
    Username: 'rizki',
    Role: 'WALI_ASUH',
    ID_Pejabat: 'PJ-05',
    Nama_Tampilan: 'Rizki',
  });
  assert.equal(rizkiStudents.length, db.siswa.length);

  const unassignedWaliAsuhStudents = filterSiswaByRole(db.siswa, {
    Username: 'wali_baru',
    Role: 'WALI_ASUH',
    ID_Pejabat: '',
    Nama_Tampilan: 'Wali Baru',
  });
  assert.equal(unassignedWaliAsuhStudents.length, db.siswa.length);

  const adminStudents = filterSiswaByRole(db.siswa, {
    Username: 'admin',
    Role: 'ADMIN',
    ID_Pejabat: 'PJ-02',
    Nama_Tampilan: 'Admin',
  });
  assert.equal(adminStudents.length, db.siswa.length);
});

test('filterStudentsBySearch filters accurately by mode and jenjang', () => {
  const db = createInitialDatabase();
  const byName = filterStudentsBySearch(db.siswa, db.pejabat, 'zahra', 'NAMA', 'ALL');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].NIS, '2026002');

  const byJenjang = filterStudentsBySearch(db.siswa, db.pejabat, '', 'ALL', 'SRMP');
  assert.equal(byJenjang.length, 1);
  assert.equal(byJenjang[0].Jenjang, 'SRMP');

  const byPembina = filterStudentsBySearch(db.siswa, db.pejabat, 'budi santoso', 'PEMBINA', 'ALL');
  assert.equal(byPembina.length, 1);
  assert.equal(byPembina[0].NIS, '2026001');
});

test('buildRekapOverview ranks students and aggregates aspect percentages', () => {
  const db = createInitialDatabase();
  const rekap = buildRekapOverview(
    db.pejabat,
    db.siswa,
    db.indikator,
    db.scores.Ganjil,
    db.catatanRapor.Ganjil
  );
  assert.equal(rekap.length, 2);
  assert.equal(rekap[0].Peringkat, 1);
  assert.equal(rekap[1].Peringkat, 2);
  assert.ok(rekap[0].Persentase >= rekap[1].Persentase);
  assert.ok(rekap[0].Aspek1_Pct > 0);
});

test('buildStudentSemesterHistory computes Ganjil and Genap trajectories', () => {
  const db = createInitialDatabase();
  const zaki = db.siswa[0];
  const history = buildStudentSemesterHistory(zaki, db.indikator, db.scores, db.catatanRapor);
  assert.equal(history.length, 2);
  assert.equal(history[0].semester, 'Ganjil');
  assert.equal(history[1].semester, 'Genap');
  assert.ok(history[0].nilaiAkhir100 > 80);
  assert.equal(formatWorkflowLabel(history[1].statusWorkflow), 'Disetujui Wakasek (Siap Cetak)');
});

test('mergeImportedIndikatorRows upserts, adds, and skips invalid Excel rows', () => {
  const db = createInitialDatabase();
  const result = mergeImportedIndikatorRows(
    db.indikator,
    [
      {
        Jenjang: 'SRMP',
        No: 1,
        Kode_Aspek: '1',
        Sub_Aspek: 'a. Kehadiran',
        Indikator: 'Indikator 1 Diperbarui',
        Desc_4: 'D4 Baru',
        Desc_3: 'D3 Baru',
        Desc_2: 'D2 Baru',
        Desc_1: 'D1 Baru',
      },
      {
        Jenjang: 'SRMA',
        No: 21,
        Kode_Aspek: '4',
        Sub_Aspek: 'b. Kepemimpinan',
        Indikator: 'Indikator SRMA Baru #21',
        Desc_4: 'Sangat baik',
        Desc_3: 'Baik',
        Desc_2: 'Cukup',
        Desc_1: 'Kurang',
      },
      {
        Jenjang: 'SRMP',
        No: 0,
        Indikator: '',
      },
    ],
    ASPEK_NAMES
  );

  assert.equal(result.updated, 1);
  assert.equal(result.added, 1);
  assert.equal(result.skipped, 1);
  const updatedSrmp1 = result.nextIndikator.find((i) => i.Jenjang === 'SRMP' && i.No === 1);
  assert.equal(updatedSrmp1?.Indikator, 'Indikator 1 Diperbarui');
  const addedSrma21 = result.nextIndikator.find((i) => i.Jenjang === 'SRMA' && i.No === 21);
  assert.equal(addedSrma21?.Aspek, ASPEK_NAMES['4']);
});

test('Supabase config validation, header builder, and SQL script contain required tables', () => {
  assert.equal(normalizeSupabaseUrl('https://abc.supabase.co///'), 'https://abc.supabase.co');
  assert.equal(validateSupabaseConfig({ url: '', anonKey: '' }).valid, false);
  assert.equal(validateSupabaseConfig({ url: 'not-a-url', anonKey: '12345678901234567890' }).valid, false);
  assert.equal(
    validateSupabaseConfig({
      url: 'https://demo.supabase.co',
      anonKey: 'sb_publishable_demo_key_1234567890',
    }).valid,
    true
  );

  const headers = buildSupabaseHeaders('anon-key-test');
  assert.equal(headers.apikey, 'anon-key-test');
  assert.equal(headers.Authorization, 'Bearer anon-key-test');

  [
    'erapor_sekolah',
    'erapor_pejabat',
    'erapor_akun',
    'erapor_siswa',
    'erapor_indikator',
    'erapor_catatan_harian',
    'erapor_scores',
    'erapor_catatan_rapor',
    'erapor_skala',
    'v_erapor_aspek_summary',
    'idx_erapor_indikator_aspek',
    'nilai_rapor NUMERIC',
    'ENABLE ROW LEVEL SECURITY',
  ].forEach((token) => {
    assert.ok(SUPABASE_SQL_SCRIPT.includes(token), `SQL script missing ${token}`);
  });
  assert.equal(SUPABASE_SQL_SCRIPT.includes('(Skala 1-4)'), false);
});

test('filterVerifikasiQueue removes RETURNED_REVISION rows while preserving all other statuses', () => {
  const db = createInitialDatabase();
  const rekap = buildRekapOverview(
    db.pejabat,
    db.siswa,
    db.indikator,
    db.scores.Ganjil,
    {
      ...db.catatanRapor.Ganjil,
      '2026001': {
        catatanWali: '',
        catatanWaliAsuh: '',
        statusWorkflow: 'RETURNED_REVISION',
        verifiedBy: '',
        approvedBy: '',
      },
    }
  );
  const queue = filterVerifikasiQueue(rekap, 'ALL');
  assert.equal(queue.length, 1);
  assert.equal(queue[0].NIS, '2026002');
  assert.equal(formatWorkflowLabel('RETURNED_REVISION'), 'Dikembalikan ke Wali Asuh (Revisi)');
});

test('mergeImportedIndikatorRows and extractAspekDefs preserve >4 dynamic aspects from database', () => {
  const db = createInitialDatabase();
  const imported = mergeImportedIndikatorRows(
    db.indikator,
    [
      {
        Jenjang: 'SRMP',
        No: 24,
        Kode_Aspek: '5',
        Aspek: '5. Literasi dan Wawasan Kebangsaan',
        Sub_Aspek: 'a. Kebiasaan Membaca',
        Indikator: 'Membaca buku rutin setiap pekan',
        Desc_4: 'Rutin setiap hari',
        Desc_3: 'Rutin tiap pekan',
        Desc_2: 'Sesekali',
        Desc_1: 'Belum tampak',
      },
      {
        Jenjang: 'SRMP',
        No: 25,
        Kode_Aspek: '',
        Aspek: '6. Kesehatan Mental & Ekspresi Diri',
        Sub_Aspek: 'a. Pengelolaan Emosi',
        Indikator: 'Mampu menenangkan diri saat berbeda pendapat',
        Desc_4: 'Sangat tenang',
        Desc_3: 'Tenang',
        Desc_2: 'Perlu arahan',
        Desc_1: 'Sering reaktif',
      },
    ],
    ASPEK_NAMES
  );

  assert.equal(imported.added, 2);
  const srmpAspeks = extractAspekDefs(imported.nextIndikator, 'SRMP');
  assert.equal(srmpAspeks.length, 6);
  assert.equal(srmpAspeks[4].kode, '5');
  assert.equal(srmpAspeks[4].name, '5. Literasi dan Wawasan Kebangsaan');
  assert.equal(srmpAspeks[5].kode, '6');
  assert.equal(srmpAspeks[5].name, '6. Kesehatan Mental & Ekspresi Diri');
});

test('custom admin ScaleConfig adjusts scoring, predikat, rekap max, and semester history', () => {
  const db = createInitialDatabase();
  const customScale = {
    skorMin: 1,
    skorMax: 5,
    raporMin: 0,
    raporMax: 100,
    tiers: [
      { key: '4' as const, label: 'Istimewa', minPct: 90, makna: 'Luar biasa.' },
      { key: '3' as const, label: 'Baik', minPct: 70, makna: 'Baik.' },
      { key: '2' as const, label: 'Cukup', minPct: 50, makna: 'Cukup.' },
      { key: '1' as const, label: 'Perlu Bimbingan', minPct: 0, makna: 'Kurang.' },
    ],
  };

  const parsed = getParsedScaleConfig({
    Scale_Config_JSON: JSON.stringify(customScale),
  });
  assert.equal(parsed.skorMax, 5);
  assert.equal(parsed.tiers[0].label, 'Istimewa');
  assert.equal(getParsedScaleConfig({ Scale_Config_JSON: 'bad-json' }).skorMax, DEFAULT_SCALE_CONFIG.skorMax);

  const ind1 = db.indikator.find((i) => i.Jenjang === 'SRMP' && i.No === 1);
  const row5 = computeIndicatorRow(
    { No: 1, Bln1: '5', Bln2: '5', Bln3: '5', Bln4: '', Bln5: '', Bln6: '' },
    ind1,
    parsed
  );
  assert.equal(row5.avgDisplay, '5.00');
  assert.equal(row5.nilai100, 100);
  assert.equal(row5.predikat, 'Istimewa');
  assert.equal(row5.deskripsi, ind1?.Desc_4);

  const row4 = computeIndicatorRow(
    { No: 1, Bln1: '4', Bln2: '4', Bln3: '', Bln4: '', Bln5: '', Bln6: '' },
    ind1,
    parsed
  );
  assert.equal(row4.nilai100, 80);
  assert.equal(row4.predikat, 'Baik');

  const history = buildStudentSemesterHistory(
    db.siswa[0],
    db.indikator,
    db.scores,
    db.catatanRapor,
    parsed
  );
  assert.equal(Object.keys(history[0].aspekScores).length, 4);
  assert.ok(history[0].nilaiAkhir100 <= 80);
});

test('11-aspect Excel import with mixed headers and duplicate Kode_Aspek preserves all 11 aspects cleanly', () => {
  const db = createInitialDatabase();
  const elevenRows = Array.from({ length: 11 }, (_, idx) => {
    const n = idx + 1;
    return {
      Jenjang: 'SRMP',
      'No Urut': n,
      'Kode Aspek': idx < 3 ? '1' : '', // deliberate collision + blank codes
      'Aspek Penilaian': `Aspek Ke-${n} Karakter Asrama`,
      'Sub-Aspek': 'a. Umum',
      'Rumusan Indikator': `Indikator pembinaan aspek ${n}`,
      'Skor 4': `Sangat konsisten aspek ${n}`,
      'Skor 3': `Konsisten aspek ${n}`,
      'Skor 2': `Cukup aspek ${n}`,
      'Skor 1': `Perlu binaan aspek ${n}`,
    };
  });

  const imported = mergeImportedIndikatorRows(db.indikator, elevenRows, ASPEK_NAMES, {
    replaceImportedJenjang: true,
    defaultJenjang: 'SRMP',
  });

  assert.equal(imported.added, 11);
  assert.equal(imported.skipped, 0);
  assert.deepEqual(imported.replacedJenjangs, ['SRMP']);

  const srmpDefs = extractAspekDefs(imported.nextIndikator, 'SRMP');
  assert.equal(srmpDefs.length, 11);
  assert.deepEqual(
    srmpDefs.map((a) => a.kode),
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
  );

  // SRMA should remain untouched when only SRMP is imported
  assert.equal(imported.nextIndikator.filter((i) => i.Jenjang === 'SRMA').length, 20);

  const grouped = groupIndikatorsByAspek(imported.nextIndikator, 'SRMP');
  assert.equal(grouped.groups.length, 11);

  const zaki = db.siswa[0];
  const scoresGanjil: Record<
    number,
    {
      No: number;
      Bln1: string;
      Bln2: string;
      Bln3: string;
      Bln4: string;
      Bln5: string;
      Bln6: string;
      Nilai_Rapor: number;
      Rata_Rata: string;
    }
  > = {};
  for (let n = 1; n <= 11; n++) {
    scoresGanjil[n] = {
      No: n,
      Bln1: '4',
      Bln2: '4',
      Bln3: '4',
      Bln4: '',
      Bln5: '',
      Bln6: '',
      Nilai_Rapor: 4,
      Rata_Rata: '4.00',
    };
  }

  const rekap = buildRekapOverview(
    db.pejabat,
    [zaki],
    imported.nextIndikator,
    { [zaki.NIS]: scoresGanjil },
    db.catatanRapor.Ganjil
  );
  assert.equal(Object.keys(rekap[0].Aspek_Pcts).length, 11);
  assert.equal(rekap[0].Aspek_Pcts['11'], 100);

  const history = buildStudentSemesterHistory(
    zaki,
    imported.nextIndikator,
    { Ganjil: { [zaki.NIS]: scoresGanjil }, Genap: {} },
    db.catatanRapor
  );
  assert.equal(Object.keys(history[0].aspekScores).length, 11);
  assert.equal(history[0].aspekScores['11'], 100);
});

test('sanitizeDatabase deduplicates repeated pejabat IDs, akun usernames, and siswa NIS values', () => {
  const db = createInitialDatabase();
  const dirty = {
    ...db,
    pejabat: [
      ...db.pejabat,
      { ID: '199912312026212012', Jabatan: 'Wali Asuh SRMP', Nama_Lengkap: 'Pembina 1 Lama', NIP: '199912312026212012', Keterangan_Tambahan: '' },
      { ID: '199912312026212012', Jabatan: 'Wali Asuh SRMP', Nama_Lengkap: 'Pembina 1 Baru', NIP: '199912312026212012', Keterangan_Tambahan: '' },
      { ID: '200103022026212005', Jabatan: 'Wali Asuh SRMA', Nama_Lengkap: 'Pembina 2', NIP: '200103022026212005', Keterangan_Tambahan: '' },
      { ID: '200103022026212005', Jabatan: 'Wali Asuh SRMA', Nama_Lengkap: 'Pembina 2', NIP: '200103022026212005', Keterangan_Tambahan: '' },
    ],
    akunList: [
      ...db.akunList,
      { Username: '200211082026212006', Password: '123', Role: 'WALI_ASUH' as const, ID_Pejabat: 'PJ-05', Nama_Tampilan: 'A', Status: 'Aktif' },
      { Username: '200211082026212006', Password: '456', Role: 'WALI_ASUH' as const, ID_Pejabat: 'PJ-05', Nama_Tampilan: 'B', Status: 'Aktif' },
    ],
    siswa: [
      ...db.siswa,
      { ...db.siswa[0], Nama_Siswa: 'Duplikat Siswa' },
    ],
  };

  const clean = sanitizeDatabase(dirty);
  assert.equal(clean.pejabat.filter((p) => p.ID === '199912312026212012').length, 1);
  assert.equal(clean.pejabat.find((p) => p.ID === '199912312026212012')?.Nama_Lengkap, 'Pembina 1 Baru');
  assert.equal(clean.pejabat.filter((p) => p.ID === '200103022026212005').length, 1);
  assert.equal(clean.akunList.filter((a) => a.Username === '200211082026212006').length, 1);
  assert.equal(clean.siswa.filter((s) => s.NIS === db.siswa[0].NIS).length, 1);
});

test('extractTabularRowsFromMatrices and mergeImportedSiswaRows handle title rows, multi-sheet workbooks, and Dapodik headers', () => {
  const db = createInitialDatabase();
  const sheets = [
    {
      name: 'Petunjuk Pengisian',
      rows: [['Ini hanya petunjuk penggunaan template Excel'], ['Isi data di sheet berikutnya']],
    },
    {
      name: 'Data Siswa SRMA',
      rows: [
        ['DAFTAR PESERTA DIDIK ASRAMA'],
        ['SEKOLAH RAKYAT TERINTEGRASI 16 BANDUNG'],
        [],
        ['No', 'NIPD', 'NISN', 'Nama Peserta Didik', 'L/P', 'Tempat Lahir', 'Tanggal Lahir', 'Rombel', 'Kamar', 'Wali Asuh'],
        [1, '2026099', '0081112223', 'Bagas Nugraha', 'L', 'Bandung', 40544, 'XI-A', 'B3', db.pejabat.find((p) => p.Jabatan.includes('Wali Asuh'))?.Nama_Lengkap || ''],
        [2, '', '', 'Siti Nurhaliza', 'P', 'Cimahi', '12-03-2009', 'X-C', 'B4', ''],
        ['', '', '', 'Jumlah', '', '', '', '', '', ''],
      ],
    },
  ];

  const rows = extractTabularRowsFromMatrices(sheets, 'siswa');
  assert.equal(rows.length, 3);

  const merged = mergeImportedSiswaRows(db.siswa, rows, db.pejabat, { defaultJenjang: 'SRMP' });
  assert.equal(merged.added, 2);
  assert.equal(merged.skipped, 1);

  const bagas = merged.nextSiswa.find((s) => s.NIS === '2026099');
  assert.ok(bagas);
  assert.equal(bagas.Nama_Siswa, 'Bagas Nugraha');
  assert.equal(bagas.Jenjang, 'SRMA');
  assert.equal(bagas.JK, 'Laki-laki');
  assert.equal(bagas.Kelas, 'XI-A');
  assert.equal(bagas.TTL, 'Bandung, 01/01/2011');
  assert.ok(bagas.ID_Wali_Asuh.startsWith('PJ-'));

  const siti = merged.nextSiswa.find((s) => s.Nama_Siswa === 'Siti Nurhaliza');
  assert.ok(siti);
  assert.ok(siti.NIS.length >= 4);
  assert.equal(siti.JK, 'Perempuan');
  assert.equal(siti.Jenjang, 'SRMA');

  // Re-importing with minimal columns updates without wiping Foto_URL or existing fields
  const withPhoto = merged.nextSiswa.map((s) =>
    s.NIS === '2026099' ? { ...s, Foto_URL: 'https://example.com/bagas.jpg', Alamat: 'Jl. Asia Afrika' } : s
  );
  const reimport = mergeImportedSiswaRows(
    withPhoto,
    [{ NIS: '2026099', Nama_Siswa: 'Bagas Nugraha, S.', Kamar: 'B5' }],
    db.pejabat
  );
  assert.equal(reimport.updated, 1);
  const bagasAfter = reimport.nextSiswa.find((s) => s.NIS === '2026099');
  assert.equal(bagasAfter?.Nama_Siswa, 'Bagas Nugraha, S.');
  assert.equal(bagasAfter?.Kamar, 'B5');
  assert.equal(bagasAfter?.Foto_URL, 'https://example.com/bagas.jpg');
  assert.equal(bagasAfter?.Alamat, 'Jl. Asia Afrika');
  assert.equal(bagasAfter?.Jenjang, 'SRMA');
});

test('DEFAULT_SUPABASE_CONFIG provides valid built-in credentials on any device', () => {
  assert.equal(DEFAULT_SUPABASE_CONFIG.url, 'https://gbbiqgtlzyoiradfgqfk.supabase.co');
  assert.equal(DEFAULT_SUPABASE_CONFIG.anonKey, 'sb_publishable_rUKi7Nvgkpqo7bQZd3WWcg_RZ__FRC0');
  assert.equal(DEFAULT_SUPABASE_CONFIG.autoSync, true);
  assert.equal(validateSupabaseConfig(DEFAULT_SUPABASE_CONFIG).valid, true);

  const loaded = loadSupabaseConfig();
  assert.equal(loaded.url, DEFAULT_SUPABASE_CONFIG.url);
  assert.equal(loaded.anonKey, DEFAULT_SUPABASE_CONFIG.anonKey);
  assert.equal(loaded.autoSync, true);

  const reset = clearSupabaseConfig();
  assert.deepEqual(reset, DEFAULT_SUPABASE_CONFIG);
});

test('reconcileSessionUser syncs role, pejabat link, display name, and enforces account status/deletion', () => {
  const db = createInitialDatabase();
  const rizkiAkun = db.akunList.find((a) => a.Username === 'rizki');
  assert.ok(rizkiAkun);

  // When linked Pejabat name updates via upsertPejabat, akun & session stay synced
  const updatedDb = upsertPejabat(db, {
    ID: 'PJ-05',
    Jabatan: 'Wali Asuh SRMA',
    Nama_Lengkap: 'Rizki Pratama Baru, M.Pd.',
    NIP: '123',
    Keterangan_Tambahan: '',
  });
  assert.equal(
    updatedDb.akunList.find((a) => a.Username === 'rizki')?.Nama_Tampilan,
    'Rizki Pratama Baru, M.Pd.'
  );

  const synced = reconcileSessionUser(
    { Username: 'rizki', Role: 'WALI_ASUH', ID_Pejabat: 'PJ-05', Nama_Tampilan: 'Nama Lama' },
    updatedDb
  );
  assert.equal(synced.user?.Nama_Tampilan, 'Rizki Pratama Baru, M.Pd.');

  // Non-Aktif account logs out with reason
  const inactiveDb = {
    ...updatedDb,
    akunList: updatedDb.akunList.map((a) =>
      a.Username === 'rizki' ? { ...a, Status: 'Non-Aktif' } : a
    ),
  };
  const deactivated = reconcileSessionUser(synced.user, inactiveDb);
  assert.equal(deactivated.user, null);
  assert.ok(deactivated.reason?.includes('Non-Aktif'));

  // Deleted account logs out with reason
  const deletedDb = {
    ...updatedDb,
    akunList: updatedDb.akunList.filter((a) => a.Username !== 'rizki'),
  };
  const deleted = reconcileSessionUser(synced.user, deletedDb);
  assert.equal(deleted.user, null);
  assert.ok(deleted.reason?.includes('dihapus'));
});

test('deletePejabatById, deleteSiswaByNis, deleteIndikatorItem, and recalculateCachedScoresForDb maintain relational integrity', () => {
  const db = createInitialDatabase();

  // Deleting Pejabat clears dangling ID_Pejabat, ID_Wali_Asuh, ID_Wali_Asrama
  const afterDelPj = deletePejabatById(db, 'PJ-05');
  assert.equal(afterDelPj.pejabat.some((p) => p.ID === 'PJ-05'), false);
  assert.equal(afterDelPj.akunList.find((a) => a.Username === 'rizki')?.ID_Pejabat, '');
  assert.equal(afterDelPj.siswa.find((s) => s.NIS === '2026001')?.ID_Wali_Asuh, '');

  // Deleting Siswa prunes catatanHarian, scores, and catatanRapor
  const afterDelSiswa = deleteSiswaByNis(db, '2026001');
  assert.equal(afterDelSiswa.siswa.some((s) => s.NIS === '2026001'), false);
  assert.equal(afterDelSiswa.catatanHarian.some((c) => c.NIS === '2026001'), false);
  assert.equal(afterDelSiswa.scores.Ganjil?.['2026001'], undefined);
  assert.equal(afterDelSiswa.catatanRapor.Ganjil?.['2026001'], undefined);

  // Deleting Indikator removes scores for matching jenjang only
  const afterDelInd = deleteIndikatorItem(db, 'SRMP', 1);
  assert.equal(afterDelInd.scores.Ganjil?.['2026001']?.[1], undefined);
  assert.ok(afterDelInd.scores.Ganjil?.['2026002']?.[1]);

  // Recalculate cached scores reflects new scale labels
  const customScale = {
    ...DEFAULT_SCALE_CONFIG,
    tiers: [
      { key: '4' as const, label: 'Paripurna', minPct: 85, makna: 'Terbaik' },
      { key: '3' as const, label: 'Unggul', minPct: 70, makna: 'Baik' },
      { key: '2' as const, label: 'Berkembang', minPct: 50, makna: 'Cukup' },
      { key: '1' as const, label: 'Mulai Tumbuh', minPct: 0, makna: 'Perlu bimbingan' },
    ],
  };
  const recalcDb = recalculateCachedScoresForDb({
    ...db,
    school: { ...db.school, Scale_Config_JSON: JSON.stringify(customScale) },
  });
  assert.equal(recalcDb.scores.Ganjil?.['2026001']?.[1]?.Predikat, 'Paripurna');
});

test('buildPostgrestInList safely quotes identifiers and numbers for Supabase delete filters', () => {
  assert.equal(buildPostgrestInList([1, 2, 11]), '1,2,11');
  assert.equal(
    buildPostgrestInList(['2026001', 'user"quoted']),
    '"2026001","user\\"quoted"'
  );
});

test('status ajuan summary, filtering, workflow step info, and legacy WALI_ASUH permission migration work accurately', () => {
  const db = createInitialDatabase();
  const rekap = buildRekapOverview(
    db.pejabat,
    db.siswa,
    db.indikator,
    db.scores.Ganjil,
    {
      ...db.catatanRapor.Ganjil,
      '2026001': {
        catatanWali: '',
        catatanWaliAsuh: '',
        statusWorkflow: 'RETURNED_REVISION',
        verifiedBy: '',
        approvedBy: '',
      },
      '2026002': {
        catatanWali: '',
        catatanWaliAsuh: '',
        statusWorkflow: 'APPROVED_WAKASEK',
        verifiedBy: 'Wali Asrama',
        approvedBy: 'Wakasek',
      },
    }
  );

  const summary = buildStatusAjuanSummary(rekap);
  assert.equal(summary.total, 2);
  assert.equal(summary.returned, 1);
  assert.equal(summary.approved, 1);
  assert.equal(summary.draft, 0);

  const onlyReturned = filterStatusAjuanList(rekap, 'ALL', 'RETURNED_REVISION', '');
  assert.equal(onlyReturned.length, 1);
  assert.equal(onlyReturned[0].NIS, '2026001');

  const searchZahra = filterStatusAjuanList(rekap, 'SRMA', 'APPROVED_WAKASEK', 'zahra');
  assert.equal(searchZahra.length, 1);
  assert.equal(searchZahra[0].NIS, '2026002');

  const stepApproved = getWorkflowStepInfo('APPROVED_WAKASEK');
  assert.equal(stepApproved.step, 3);
  assert.equal(stepApproved.isVerified, true);
  assert.equal(stepApproved.isApproved, true);
  assert.equal(stepApproved.isReturned, false);

  const stepReturned = getWorkflowStepInfo('RETURNED_REVISION');
  assert.equal(stepReturned.step, 1);
  assert.equal(stepReturned.isReturned, true);

  // Legacy Menu_Perms_JSON without status_ajuan automatically unlocks status_ajuan for WALI_ASUH
  const legacyPerms = getParsedMenuPerms({
    Menu_Perms_JSON: JSON.stringify({
      WALI_ASUH: ['dashboard', 'petunjuk', 'harian', 'bulanan', 'rapor'],
    }),
  });
  assert.equal(legacyPerms.WALI_ASUH.includes('status_ajuan'), true);

  // Explicit removal when another role keeps status_ajuan is respected
  const customPerms = getParsedMenuPerms({
    Menu_Perms_JSON: JSON.stringify({
      WALI_ASUH: ['dashboard', 'bulanan'],
      WALI_ASRAMA: ['dashboard', 'status_ajuan', 'verifikasi'],
    }),
  });
  assert.equal(customPerms.WALI_ASUH.includes('status_ajuan'), false);
});

test('mergeImportedPejabatRows & mergeImportedAkunRows handle aliases, account sync, and role normalization', () => {
  const db = createInitialDatabase();
  const pjRes = mergeImportedPejabatRows(db.pejabat, db.akunList, [
    {
      Jabatan: 'Wali Asuh SRMP',
      'Nama Lengkap': 'Rizki Pratama, M.Pd.',
      NIP: '199506202022031004',
      Unit: 'Kamar A1-A2',
    },
    {
      'Jabatan Struktural': 'Wali Asuh SRMA',
      'Nama Pembina': 'Dewi Kartika, S.Pd.',
      'Unit Kerja': 'Kamar B3',
    },
    {
      'Nama Lengkap': 'Jumlah',
    },
  ]);

  assert.equal(pjRes.updated, 1);
  assert.equal(pjRes.added, 1);
  assert.equal(pjRes.skipped, 1);
  // Linked non-ADMIN akun display name updates automatically
  assert.equal(
    pjRes.nextAkunList.find((a) => a.Username === 'rizki')?.Nama_Tampilan,
    'Rizki Pratama, M.Pd.'
  );
  const dewi = pjRes.nextPejabat.find((p) => p.Nama_Lengkap === 'Dewi Kartika, S.Pd.');
  assert.ok(dewi);

  const akunRes = mergeImportedAkunRows(pjRes.nextAkunList, pjRes.nextPejabat, [
    {
      Username: 'dewi_asuh',
      'Kata Sandi': 'rahasia26',
      'Hak Akses': 'Wali Asuh SRMA',
      Pejabat: 'Dewi Kartika, S.Pd.',
      Status: 'Aktif',
    },
    {
      Username: 'budi',
      Peran: 'Wali Asrama',
      Status: 'nonaktif',
    },
    {
      Username: 'Total',
    },
  ]);

  assert.equal(akunRes.added, 1);
  assert.equal(akunRes.updated, 1);
  assert.equal(akunRes.skipped, 1);
  const dewiAkun = akunRes.nextAkunList.find((a) => a.Username === 'dewi_asuh');
  assert.equal(dewiAkun?.Role, 'WALI_ASUH');
  assert.equal(dewiAkun?.ID_Pejabat, dewi.ID);
  assert.equal(dewiAkun?.Nama_Tampilan, 'Dewi Kartika, S.Pd.');
  assert.equal(akunRes.nextAkunList.find((a) => a.Username === 'budi')?.Status, 'Non-Aktif');
});

test('extractTabularRowsFromMatrices infers SRMA indikator sheet with empty extra tabs and prunes orphan scores on replace', () => {
  const db = createInitialDatabase();
  const rows = extractTabularRowsFromMatrices(
    [
      { name: 'Sheet Kosong', rows: [[], ['']] },
      {
        name: 'Indikator SRMA',
        rows: [
          ['MASTER INDIKATOR PENILAIAN ASRAMA'],
          ['No Indikator', 'Aspek Penilaian', 'Sub-Aspek', 'Rumusan Indikator', 'Skor 4', 'Skor 3', 'Skor 2', 'Skor 1'],
          [1, '1. Kemandirian Baru', 'a. Kebersihan', 'Merapikan kamar mandiri', 'Selalu rapi', 'Rapi', 'Cukup', 'Perlu binaan'],
          [2, '2. Kepemimpinan Baru', 'a. Tanggung Jawab', 'Memimpin piket harian', 'Selalu memimpin', 'Sering', 'Cukup', 'Kurang'],
        ],
      },
    ],
    'indikator'
  );

  assert.equal(rows.length, 2);
  const merged = mergeImportedIndikatorRows(db.indikator, rows, ASPEK_NAMES, {
    replaceImportedJenjang: true,
    defaultJenjang: 'SRMP',
  });
  assert.deepEqual(merged.replacedJenjangs, ['SRMA']);
  assert.equal(merged.nextIndikator.filter((i) => i.Jenjang === 'SRMA').length, 2);
  assert.equal(merged.nextIndikator.filter((i) => i.Jenjang === 'SRMP').length, 23);

  const pruned = pruneOrphanScoresByIndikator(
    { ...db, indikator: merged.nextIndikator },
    merged.replacedJenjangs
  );
  // Zahra (2026002, SRMA) only keeps indicator #1 & #2, old #3..#20 are pruned; Zaki (2026001, SRMP) keeps all SRMP scores
  const zahraScoreKeys = Object.keys(pruned.scores.Ganjil?.['2026002'] || {}).map(Number);
  assert.ok(zahraScoreKeys.every((k) => k <= 2));
  assert.ok(Object.keys(pruned.scores.Ganjil?.['2026001'] || {}).length > 2);
});




