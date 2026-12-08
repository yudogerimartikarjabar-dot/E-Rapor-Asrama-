/**
 * ============================================================================
 * E-RAPOR ASRAMA SEKOLAH RAKYAT TERINTEGRASI 16 BANDUNG
 * Backend Google Apps Script (Code.gs) - Versi Lengkap
 * Dasar: Permensos No. 9 Tahun 2026 (Jenjang SRMP & SRMA)
 * ============================================================================
 */

const SHEET_NAMES = {
  SCHOOL: 'Identitas_Sekolah',
  PEJABAT: 'Database_Pejabat',
  AKUN: 'Akun_Pengguna',
  SISWA: 'Database_Siswa',
  INDIKATOR: 'Master_Indikator',
  HARIAN: 'Catatan_Harian',
  SCORES: 'Penilaian_Bulanan',
  CATATAN_RAPOR: 'Catatan_Rapor_Workflow'
};

/**
 * Entry point Web App Google Apps Script
 */
function doGet(e) {
  initDatabaseIfNeeded();
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

/**
 * Mengambil spreadsheet aktif secara aman
 */
function getSS() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * Mengonversi sheet menjadi array of objects
 */
function sheetToObjects(sheetName) {
  const ss = getSS();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0].map(h => String(h).trim());
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    if (data[i].join('').trim() === '') continue;
    const obj = {};
    headers.forEach((h, idx) => {
      let val = data[i][idx];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[h] = val !== undefined && val !== null ? String(val) : '';
    });
    rows.push(obj);
  }
  return rows;
}

/**
 * Menulis ulang seluruh data ke sheet berdasarkan array of objects
 */
function objectsToSheet(sheetName, headers, rows) {
  const ss = getSS();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clearContents();
  const matrix = [headers];
  rows.forEach(r => {
    matrix.push(headers.map(h => (r[h] !== undefined && r[h] !== null ? r[h] : '')));
  });
  sheet.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
}

/**
 * Inisialisasi otomatis struktur spreadsheet & data awal jika belum ada
 */
function initDatabaseIfNeeded() {
  const ss = getSS();

  // 1. Identitas Sekolah
  if (!ss.getSheetByName(SHEET_NAMES.SCHOOL)) {
    const defaultSchool = [
      ['Key', 'Value'],
      ['Judul_Web', 'E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung'],
      ['Subjudul_Web', 'SRMP & SRMA • Permensos No. 9 Th. 2026'],
      ['Nama_Sekolah', 'Sekolah Rakyat Terintegrasi 16 Bandung'],
      ['NPSN', '20260001'],
      ['Alamat_Sekolah', 'Jl. Pendidikan Asrama No. 1, Bandung'],
      ['Tahun_Pelajaran', '2026/2027'],
      ['Semester', 'Ganjil'],
      ['Tempat_Rapor', 'Bandung'],
      ['Tanggal_Rapor', '18 Desember 2026'],
      ['Logo_URL', ''],
      ['Kop_Instansi', 'KEMENTERIAN SOSIAL REPUBLIK INDONESIA'],
      ['Kop_Judul', 'RAPOR KEASRAMAAN PESERTA DIDIK'],
      ['Kop_Subjudul', 'Program Pendidikan Asrama Sekolah Rakyat Terintegrasi 16 Bandung'],
      ['Menu_Perms_JSON', JSON.stringify({
        WALI_ASUH: ['dashboard', 'petunjuk', 'harian', 'bulanan', 'rapor', 'upload_foto'],
        WALI_ASRAMA: ['dashboard', 'petunjuk', 'harian', 'bulanan', 'verifikasi', 'rapor', 'upload_foto'],
        WAKASEK: ['dashboard', 'petunjuk', 'harian', 'bulanan', 'verifikasi', 'rekap_kepsek', 'rapor', 'upload_foto', 'logo_web'],
        KEPALA_SEKOLAH: ['dashboard', 'rekap_kepsek', 'rapor', 'upload_foto', 'logo_web']
      })]
    ];
    const sh = ss.insertSheet(SHEET_NAMES.SCHOOL);
    sh.getRange(1, 1, defaultSchool.length, 2).setValues(defaultSchool);
    sh.getRange(1, 1, 1, 2).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
  }

  // 2. Database Pejabat
  if (!ss.getSheetByName(SHEET_NAMES.PEJABAT)) {
    objectsToSheet(SHEET_NAMES.PEJABAT, ['ID', 'Jabatan', 'Nama_Lengkap', 'NIP', 'Keterangan_Tambahan'], [
      { ID: 'PJ-01', Jabatan: 'Kepala Sekolah', Nama_Lengkap: 'Dr. H. Ahmad Fauzi, M.Pd.', NIP: '197504122000031002', Keterangan_Tambahan: 'Penanggung Jawab Utama' },
      { ID: 'PJ-02', Jabatan: 'Wakasek Asrama', Nama_Lengkap: 'Rina Marlina, S.Pd., M.Si.', NIP: '198208172006042005', Keterangan_Tambahan: 'Koordinator Keasramaan' },
      { ID: 'PJ-03', Jabatan: 'Wali Asrama', Nama_Lengkap: 'Ust. Budi Santoso, S.Ag.', NIP: '198811052015031003', Keterangan_Tambahan: 'Wali Asrama Putra' },
      { ID: 'PJ-04', Jabatan: 'Wali Asrama', Nama_Lengkap: 'Siti Aminah, S.Psi.', NIP: '199002142018012001', Keterangan_Tambahan: 'Wali Asrama Putri' },
      { ID: 'PJ-05', Jabatan: 'Wali Asuh SRMP', Nama_Lengkap: 'Rizki Pratama, S.Pd.', NIP: '199506202022031004', Keterangan_Tambahan: 'Pendamping Jenjang SRMP' },
      { ID: 'PJ-06', Jabatan: 'Wali Asuh SRMA', Nama_Lengkap: 'Nadia Putri, S.Sos.', NIP: '199609112022032006', Keterangan_Tambahan: 'Pendamping Jenjang SRMA' }
    ]);
  }

  // 3. Akun Pengguna
  if (!ss.getSheetByName(SHEET_NAMES.AKUN)) {
    objectsToSheet(SHEET_NAMES.AKUN, ['Username', 'Password', 'Role', 'ID_Pejabat', 'Nama_Tampilan', 'Status'], [
      { Username: 'admin', Password: '123', Role: 'ADMIN', ID_Pejabat: 'PJ-02', Nama_Tampilan: 'Administrator Asrama', Status: 'Aktif' },
      { Username: 'rizki', Password: '123', Role: 'WALI_ASUH', ID_Pejabat: 'PJ-05', Nama_Tampilan: 'Rizki Pratama, S.Pd. (Wali Asuh SRMP)', Status: 'Aktif' },
      { Username: 'nadia', Password: '123', Role: 'WALI_ASUH', ID_Pejabat: 'PJ-06', Nama_Tampilan: 'Nadia Putri, S.Sos. (Wali Asuh SRMA)', Status: 'Aktif' },
      { Username: 'budi', Password: '123', Role: 'WALI_ASRAMA', ID_Pejabat: 'PJ-03', Nama_Tampilan: 'Ust. Budi Santoso, S.Ag.', Status: 'Aktif' },
      { Username: 'wakasek', Password: '123', Role: 'WAKASEK', ID_Pejabat: 'PJ-02', Nama_Tampilan: 'Rina Marlina, S.Pd., M.Si.', Status: 'Aktif' },
      { Username: 'kepsek', Password: '123', Role: 'KEPALA_SEKOLAH', ID_Pejabat: 'PJ-01', Nama_Tampilan: 'Dr. H. Ahmad Fauzi, M.Pd.', Status: 'Aktif' }
    ]);
  }

  // 4. Database Siswa
  if (!ss.getSheetByName(SHEET_NAMES.SISWA)) {
    objectsToSheet(SHEET_NAMES.SISWA, ['NIS', 'NISN', 'NIK', 'Nama_Siswa', 'TTL', 'JK', 'Agama', 'Kelas', 'Kamar', 'Alamat', 'Nama_Ortu', 'ID_Wali_Asuh', 'ID_Wali_Asrama', 'Jenjang', 'Foto_URL'], getDefaultSampleStudents());
  }

  // 5. Master Indikator (SRMP 23 & SRMA 20)
  if (!ss.getSheetByName(SHEET_NAMES.INDIKATOR)) {
    syncMasterIndikatorSheet({ Role: 'ADMIN' });
  }

  // 6. Catatan Harian
  if (!ss.getSheetByName(SHEET_NAMES.HARIAN)) {
    objectsToSheet(SHEET_NAMES.HARIAN, ['ID_Log', 'Tanggal', 'NIS', 'Kode_Indikator', 'Catatan_Observasi', 'Tindak_Lanjut', 'Pencatat'], []);
  }

  // 7. Penilaian Bulanan
  if (!ss.getSheetByName(SHEET_NAMES.SCORES)) {
    objectsToSheet(SHEET_NAMES.SCORES, ['Semester', 'NIS', 'No', 'Bln1', 'Bln2', 'Bln3', 'Bln4', 'Bln5', 'Bln6', 'Rata_Rata', 'Nilai_Rapor', 'Predikat', 'Deskripsi'], []);
  }

  // 8. Catatan Rapor & Workflow Verifikasi
  if (!ss.getSheetByName(SHEET_NAMES.CATATAN_RAPOR)) {
    objectsToSheet(SHEET_NAMES.CATATAN_RAPOR, ['Semester', 'NIS', 'catatanWali', 'catatanWaliAsuh', 'statusWorkflow', 'verifiedBy', 'approvedBy'], []);
  }
}

/**
 * Mengambil object identitas sekolah
 */
function getSchoolObject() {
  initDatabaseIfNeeded();
  const rows = sheetToObjects(SHEET_NAMES.SCHOOL);
  const obj = {};
  rows.forEach(r => {
    if (r.Key) obj[r.Key] = r.Value;
  });
  return obj;
}

/**
 * Info publik untuk halaman login
 */
function getPublicBrandInfo() {
  const sc = getSchoolObject();
  return {
    Judul_Web: sc.Judul_Web || ('E-Rapor Asrama ' + (sc.Nama_Sekolah || 'Sekolah Rakyat Terintegrasi 16 Bandung')),
    Subjudul_Web: sc.Subjudul_Web || 'SRMP & SRMA • Permensos No. 9 Th. 2026',
    Nama_Sekolah: sc.Nama_Sekolah || 'Sekolah Rakyat Terintegrasi 16 Bandung',
    Logo_URL: sc.Logo_URL || ''
  };
}

/**
 * Proses Login Pengguna
 */
function loginUser(username, password) {
  initDatabaseIfNeeded();
  const akunList = sheetToObjects(SHEET_NAMES.AKUN);
  const u = akunList.find(a =>
    String(a.Username).trim().toLowerCase() === String(username).trim().toLowerCase() &&
    String(a.Password).trim() === String(password).trim()
  );
  if (!u) {
    return { status: 'error', message: 'Username atau Password salah!' };
  }
  if (String(u.Status).trim() !== 'Aktif') {
    return { status: 'error', message: 'Akun Anda berstatus Non-Aktif. Hubungi Admin.' };
  }
  const sessionUser = {
    Username: u.Username,
    Role: u.Role,
    ID_Pejabat: u.ID_Pejabat,
    Nama_Tampilan: u.Nama_Tampilan
  };
  return {
    status: 'success',
    user: sessionUser,
    bundle: getBundleForUser(sessionUser)
  };
}

/**
 * Mengambil seluruh paket data untuk sesi aktif (Akun Wali Asuh hanya mendapat data anak asuhnya saja)
 */
function getBundleForUser(sessionUser) {
  initDatabaseIfNeeded();
  const school = getSchoolObject();
  const pejabat = sheetToObjects(SHEET_NAMES.PEJABAT);
  const allSiswa = sheetToObjects(SHEET_NAMES.SISWA);

  const isWaliAsuh = sessionUser && sessionUser.Role === 'WALI_ASUH';
  const waliAsuhPejabatId = isWaliAsuh ? String(sessionUser.ID_Pejabat || '').trim() : '';
  const siswa = isWaliAsuh
    ? allSiswa.filter(s => String(s.ID_Wali_Asuh || '').trim() === waliAsuhPejabatId)
    : allSiswa;

  const allowedNisSet = new Set(siswa.map(s => String(s.NIS)));
  const indikator = sheetToObjects(SHEET_NAMES.INDIKATOR).map(i => ({
    ...i,
    No: Number(i.No)
  }));
  const allCatatanHarian = sheetToObjects(SHEET_NAMES.HARIAN);
  const catatanHarian = isWaliAsuh
    ? allCatatanHarian.filter(c => allowedNisSet.has(String(c.NIS)))
    : allCatatanHarian;

  const akunList = (sessionUser && sessionUser.Role === 'ADMIN') ? sheetToObjects(SHEET_NAMES.AKUN) : [];
  const semesterAktif = school.Semester || 'Ganjil';
  const rekapOverview = buildRekapOverview(pejabat, siswa, indikator, semesterAktif);

  return {
    school,
    pejabat,
    siswa,
    indikator,
    catatanHarian,
    akunList,
    rekapOverview
  };
}

/**
 * Menyimpan perubahan Identitas Sekolah & Pengaturan Menu
 */
function saveSchoolIdentity(user, formObj) {
  const current = getSchoolObject();
  Object.assign(current, formObj);
  const rows = Object.keys(current).map(k => ({ Key: k, Value: current[k] }));
  objectsToSheet(SHEET_NAMES.SCHOOL, ['Key', 'Value'], rows);
  return { status: 'success', message: 'Identitas sekolah & pengaturan berhasil disimpan.' };
}

/**
 * Menyimpan Pas Foto Peserta Didik
 */
function saveStudentPhoto(user, nis, fotoUrl) {
  const headers = ['NIS', 'NISN', 'NIK', 'Nama_Siswa', 'TTL', 'JK', 'Agama', 'Kelas', 'Kamar', 'Alamat', 'Nama_Ortu', 'ID_Wali_Asuh', 'ID_Wali_Asrama', 'Jenjang', 'Foto_URL'];
  const list = sheetToObjects(SHEET_NAMES.SISWA);
  const idx = list.findIndex(s => String(s.NIS) === String(nis));
  if (idx < 0) return { status: 'error', message: 'Peserta didik tidak ditemukan.' };
  list[idx].Foto_URL = fotoUrl || '';
  objectsToSheet(SHEET_NAMES.SISWA, headers, list);
  return { status: 'success', message: 'Foto peserta didik berhasil diperbarui!' };
}

/**
 * CRUD Pejabat Asrama
 */
function savePejabat(user, obj) {
  const list = sheetToObjects(SHEET_NAMES.PEJABAT);
  if (obj.ID) {
    const idx = list.findIndex(p => p.ID === obj.ID);
    if (idx >= 0) list[idx] = obj;
    else list.push(obj);
  } else {
    obj.ID = 'PJ-' + Utilities.getUuid().slice(0, 5).toUpperCase();
    list.push(obj);
  }
  objectsToSheet(SHEET_NAMES.PEJABAT, ['ID', 'Jabatan', 'Nama_Lengkap', 'NIP', 'Keterangan_Tambahan'], list);
  return { status: 'success', message: 'Data pejabat berhasil disimpan.' };
}

function deletePejabat(user, id) {
  const list = sheetToObjects(SHEET_NAMES.PEJABAT).filter(p => p.ID !== id);
  objectsToSheet(SHEET_NAMES.PEJABAT, ['ID', 'Jabatan', 'Nama_Lengkap', 'NIP', 'Keterangan_Tambahan'], list);
  return { status: 'success', message: 'Data pejabat berhasil dihapus.' };
}

/**
 * CRUD Akun Pengguna
 */
function saveAkunPengguna(user, obj) {
  const list = sheetToObjects(SHEET_NAMES.AKUN);
  const idx = list.findIndex(a => String(a.Username).toLowerCase() === String(obj.Username).toLowerCase());
  if (idx >= 0) list[idx] = obj;
  else list.push(obj);
  objectsToSheet(SHEET_NAMES.AKUN, ['Username', 'Password', 'Role', 'ID_Pejabat', 'Nama_Tampilan', 'Status'], list);
  return { status: 'success', message: 'Akun pengguna berhasil disimpan.' };
}

function deleteAkunPengguna(user, uname) {
  const list = sheetToObjects(SHEET_NAMES.AKUN).filter(a => a.Username !== uname);
  objectsToSheet(SHEET_NAMES.AKUN, ['Username', 'Password', 'Role', 'ID_Pejabat', 'Nama_Tampilan', 'Status'], list);
  return { status: 'success', message: 'Akun pengguna berhasil dihapus.' };
}

/**
 * CRUD Peserta Didik
 */
function saveSiswa(user, obj, isEdit) {
  const headers = ['NIS', 'NISN', 'NIK', 'Nama_Siswa', 'TTL', 'JK', 'Agama', 'Kelas', 'Kamar', 'Alamat', 'Nama_Ortu', 'ID_Wali_Asuh', 'ID_Wali_Asrama', 'Jenjang', 'Foto_URL'];
  const list = sheetToObjects(SHEET_NAMES.SISWA);
  const idx = list.findIndex(s => String(s.NIS) === String(obj.NIS));
  if (idx >= 0) {
    if (!isEdit) return { status: 'error', message: 'NIS sudah terdaftar di database!' };
    list[idx] = Object.assign({}, list[idx], obj);
  } else {
    list.push(obj);
  }
  objectsToSheet(SHEET_NAMES.SISWA, headers, list);
  return { status: 'success', message: 'Data peserta didik berhasil disimpan.' };
}

function deleteSiswa(user, nis) {
  const headers = ['NIS', 'NISN', 'NIK', 'Nama_Siswa', 'TTL', 'JK', 'Agama', 'Kelas', 'Kamar', 'Alamat', 'Nama_Ortu', 'ID_Wali_Asuh', 'ID_Wali_Asrama', 'Jenjang', 'Foto_URL'];
  const list = sheetToObjects(SHEET_NAMES.SISWA).filter(s => String(s.NIS) !== String(nis));
  objectsToSheet(SHEET_NAMES.SISWA, headers, list);
  return { status: 'success', message: 'Data peserta didik berhasil dihapus.' };
}

/**
 * Impor Massal dari Excel
 */
function bulkImportData(user, type, rows) {
  if (!rows || !rows.length) return { status: 'error', message: 'Tidak ada baris data.' };
  if (type === 'pejabat') {
    const list = sheetToObjects(SHEET_NAMES.PEJABAT);
    rows.forEach((r, idx) => {
      if (r.Nama_Lengkap) {
        list.push({
          ID: r.ID || ('PJ-' + (Date.now() + idx).toString().slice(-5)),
          Jabatan: r.Jabatan || 'Wali Asuh SRMP',
          Nama_Lengkap: r.Nama_Lengkap,
          NIP: r.NIP || '',
          Keterangan_Tambahan: r.Keterangan_Tambahan || ''
        });
      }
    });
    objectsToSheet(SHEET_NAMES.PEJABAT, ['ID', 'Jabatan', 'Nama_Lengkap', 'NIP', 'Keterangan_Tambahan'], list);
  } else if (type === 'akun') {
    const list = sheetToObjects(SHEET_NAMES.AKUN);
    rows.forEach(r => {
      if (r.Username) {
        list.push({
          Username: r.Username,
          Password: String(r.Password || '123456'),
          Role: r.Role || 'WALI_ASUH',
          ID_Pejabat: r.ID_Pejabat || '',
          Nama_Tampilan: r.Nama_Tampilan || r.Username,
          Status: r.Status || 'Aktif'
        });
      }
    });
    objectsToSheet(SHEET_NAMES.AKUN, ['Username', 'Password', 'Role', 'ID_Pejabat', 'Nama_Tampilan', 'Status'], list);
  } else if (type === 'siswa') {
    const headers = ['NIS', 'NISN', 'NIK', 'Nama_Siswa', 'TTL', 'JK', 'Agama', 'Kelas', 'Kamar', 'Alamat', 'Nama_Ortu', 'ID_Wali_Asuh', 'ID_Wali_Asrama', 'Jenjang', 'Foto_URL'];
    const list = sheetToObjects(SHEET_NAMES.SISWA);
    rows.forEach(r => {
      if (r.NIS && r.Nama_Siswa) {
        list.push({
          NIS: String(r.NIS),
          NISN: String(r.NISN || ''),
          NIK: String(r.NIK || r.nik || ''),
          Nama_Siswa: r.Nama_Siswa || r.nama_siswa || '',
          TTL: r.TTL || '',
          JK: r.JK || 'Laki-laki',
          Agama: r.Agama || 'Islam',
          Kelas: r.Kelas || '',
          Kamar: r.Kamar || '',
          Alamat: r.Alamat || '',
          Nama_Ortu: r.Nama_Ortu || '',
          ID_Wali_Asuh: r.ID_Wali_Asuh || '',
          ID_Wali_Asrama: r.ID_Wali_Asrama || '',
          Jenjang: String(r.Jenjang || 'SRMP').toUpperCase(),
          Foto_URL: r.Foto_URL || ''
        });
      }
    });
    objectsToSheet(SHEET_NAMES.SISWA, headers, list);
  }
  return { status: 'success', message: `${rows.length} baris berhasil diimpor ke database.` };
}

/**
 * Muat Sampel Peserta Didik SRMP & SRMA
 */
function seedMoreSampleStudents(user) {
  const headers = ['NIS', 'NISN', 'NIK', 'Nama_Siswa', 'TTL', 'JK', 'Agama', 'Kelas', 'Kamar', 'Alamat', 'Nama_Ortu', 'ID_Wali_Asuh', 'ID_Wali_Asrama', 'Jenjang', 'Foto_URL'];
  const list = sheetToObjects(SHEET_NAMES.SISWA);
  const existingNis = new Set(list.map(s => String(s.NIS)));
  const defaults = getDefaultSampleStudents();
  let added = 0;
  defaults.forEach(s => {
    if (!existingNis.has(String(s.NIS))) {
      list.push(s);
      added++;
    }
  });
  objectsToSheet(SHEET_NAMES.SISWA, headers, list);
  return { status: 'success', message: `${added} sampel peserta didik SRMP & SRMA berhasil ditambahkan!` };
}

/**
 * CRUD Master Indikator Penilaian
 */
function saveMasterIndikatorItem(user, obj, isEdit) {
  const headers = ['Jenjang', 'No', 'Kode_Aspek', 'Aspek', 'Sub_Aspek', 'Indikator', 'Desc_1', 'Desc_2', 'Desc_3', 'Desc_4'];
  const list = sheetToObjects(SHEET_NAMES.INDIKATOR);
  const jg = String(obj.Jenjang || 'SRMP').toUpperCase();
  const no = Number(obj.No);
  const origNo = Number(obj.Orig_No || no);
  const origJg = String(obj.Orig_Jenjang || jg).toUpperCase();

  const aspekNames = {
    '1': '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama',
    '2': '2. Karakter dan Budi Pekerti',
    '3': '3. Kegiatan Keagamaan dan Sosial',
    '4': '4. Kemandirian dan Kepemimpinan'
  };

  const item = {
    Jenjang: jg,
    No: no,
    Kode_Aspek: String(obj.Kode_Aspek),
    Aspek: aspekNames[String(obj.Kode_Aspek)] || aspekNames['1'],
    Sub_Aspek: obj.Sub_Aspek,
    Indikator: obj.Indikator,
    Desc_1: obj.Desc_1,
    Desc_2: obj.Desc_2,
    Desc_3: obj.Desc_3,
    Desc_4: obj.Desc_4
  };

  const idx = list.findIndex(i => Number(i.No) === origNo && String(i.Jenjang || 'SRMP').toUpperCase() === origJg);
  if (idx >= 0) {
    if (!isEdit) return { status: 'error', message: `Indikator #${no} (${jg}) sudah ada!` };
    list[idx] = item;
  } else {
    list.push(item);
  }
  list.sort((a, b) => Number(a.No) - Number(b.No));
  objectsToSheet(SHEET_NAMES.INDIKATOR, headers, list);
  return { status: 'success', message: `Indikator #${no} (${jg}) berhasil disimpan.` };
}

function deleteMasterIndikatorItem(user, jg, no) {
  const headers = ['Jenjang', 'No', 'Kode_Aspek', 'Aspek', 'Sub_Aspek', 'Indikator', 'Desc_1', 'Desc_2', 'Desc_3', 'Desc_4'];
  const list = sheetToObjects(SHEET_NAMES.INDIKATOR).filter(i =>
    !(Number(i.No) === Number(no) && String(i.Jenjang || 'SRMP').toUpperCase() === String(jg).toUpperCase())
  );
  objectsToSheet(SHEET_NAMES.INDIKATOR, headers, list);
  return { status: 'success', message: `Indikator #${no} (${jg}) berhasil dihapus.` };
}

/**
 * CRUD Catatan Observasi Harian
 */
function saveCatatanHarian(user, obj) {
  const headers = ['ID_Log', 'Tanggal', 'NIS', 'Kode_Indikator', 'Catatan_Observasi', 'Tindak_Lanjut', 'Pencatat'];
  const list = sheetToObjects(SHEET_NAMES.HARIAN);
  obj.ID_Log = 'LOG-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  list.push(obj);
  objectsToSheet(SHEET_NAMES.HARIAN, headers, list);
  return { status: 'success', message: 'Catatan observasi harian berhasil disimpan.' };
}

function deleteCatatanHarian(user, idLog) {
  const headers = ['ID_Log', 'Tanggal', 'NIS', 'Kode_Indikator', 'Catatan_Observasi', 'Tindak_Lanjut', 'Pencatat'];
  const list = sheetToObjects(SHEET_NAMES.HARIAN).filter(c => c.ID_Log !== idLog);
  objectsToSheet(SHEET_NAMES.HARIAN, headers, list);
  return { status: 'success', message: 'Catatan harian berhasil dihapus.' };
}

/**
 * Ambil Penilaian Bulanan & Workflow Siswa untuk Semester Tertentu
 */
function getStudentAssessment(user, nis, semester) {
  const scoreRows = sheetToObjects(SHEET_NAMES.SCORES).filter(r =>
    String(r.Semester) === String(semester) && String(r.NIS) === String(nis)
  );
  const scoresMap = {};
  scoreRows.forEach(r => {
    scoresMap[Number(r.No)] = r;
  });

  const wfRows = sheetToObjects(SHEET_NAMES.CATATAN_RAPOR);
  const wf = wfRows.find(r => String(r.Semester) === String(semester) && String(r.NIS) === String(nis)) || {
    catatanWali: '',
    catatanWaliAsuh: '',
    statusWorkflow: 'DRAFT_INPUT',
    verifiedBy: '',
    approvedBy: ''
  };

  return {
    scoresMap,
    catatanWali: wf.catatanWali || '',
    catatanWaliAsuh: wf.catatanWaliAsuh || '',
    statusWorkflow: wf.statusWorkflow || 'DRAFT_INPUT',
    verifiedBy: wf.verifiedBy || '',
    approvedBy: wf.approvedBy || ''
  };
}

/**
 * Simpan Penilaian Bulanan (Auto-Save maupun Manual)
 */
function saveStudentAssessment(user, nis, semester, payload, catatanWali, catatanWaliAsuh) {
  const scoreHeaders = ['Semester', 'NIS', 'No', 'Bln1', 'Bln2', 'Bln3', 'Bln4', 'Bln5', 'Bln6', 'Rata_Rata', 'Nilai_Rapor', 'Predikat', 'Deskripsi'];
  const allScores = sheetToObjects(SHEET_NAMES.SCORES).filter(r =>
    !(String(r.Semester) === String(semester) && String(r.NIS) === String(nis))
  );

  const siswa = sheetToObjects(SHEET_NAMES.SISWA).find(s => String(s.NIS) === String(nis));
  const jg = siswa ? String(siswa.Jenjang || 'SRMP').toUpperCase() : 'SRMP';
  const masterList = sheetToObjects(SHEET_NAMES.INDIKATOR).filter(i => String(i.Jenjang || 'SRMP').toUpperCase() === jg);
  const predMap = { 4: 'Sangat Baik', 3: 'Baik', 2: 'Cukup', 1: 'Kurang' };

  payload.forEach(item => {
    const nums = [item.Bln1, item.Bln2, item.Bln3, item.Bln4, item.Bln5, item.Bln6]
      .filter(v => v !== '' && v !== null && v !== undefined)
      .map(Number);

    if (nums.length > 0) {
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      const rap = Math.round(avg);
      const mInd = masterList.find(m => Number(m.No) === Number(item.No));
      allScores.push({
        Semester: semester,
        NIS: String(nis),
        No: Number(item.No),
        Bln1: item.Bln1,
        Bln2: item.Bln2,
        Bln3: item.Bln3,
        Bln4: item.Bln4,
        Bln5: item.Bln5,
        Bln6: item.Bln6,
        Rata_Rata: avg.toFixed(2),
        Nilai_Rapor: rap,
        Predikat: predMap[rap] || '-',
        Deskripsi: mInd ? (mInd['Desc_' + rap] || '-') : '-'
      });
    }
  });
  objectsToSheet(SHEET_NAMES.SCORES, scoreHeaders, allScores);

  // Simpan catatan rapor
  const wfHeaders = ['Semester', 'NIS', 'catatanWali', 'catatanWaliAsuh', 'statusWorkflow', 'verifiedBy', 'approvedBy'];
  const wfList = sheetToObjects(SHEET_NAMES.CATATAN_RAPOR);
  const wfIdx = wfList.findIndex(r => String(r.Semester) === String(semester) && String(r.NIS) === String(nis));
  if (wfIdx >= 0) {
    wfList[wfIdx].catatanWali = catatanWali !== undefined ? catatanWali : wfList[wfIdx].catatanWali;
    wfList[wfIdx].catatanWaliAsuh = catatanWaliAsuh !== undefined ? catatanWaliAsuh : wfList[wfIdx].catatanWaliAsuh;
  } else {
    wfList.push({
      Semester: semester,
      NIS: String(nis),
      catatanWali: catatanWali || '',
      catatanWaliAsuh: catatanWaliAsuh || '',
      statusWorkflow: 'DRAFT_INPUT',
      verifiedBy: '',
      approvedBy: ''
    });
  }
  objectsToSheet(SHEET_NAMES.CATATAN_RAPOR, wfHeaders, wfList);

  return { status: 'success', message: 'Nilai bulanan, predikat & deskripsi berhasil disinkronkan!' };
}

/**
 * Perbarui Status Verifikasi Berjenjang
 */
function updateWorkflowStatus(user, nis, semester, nextStatus) {
  const wfHeaders = ['Semester', 'NIS', 'catatanWali', 'catatanWaliAsuh', 'statusWorkflow', 'verifiedBy', 'approvedBy'];
  const wfList = sheetToObjects(SHEET_NAMES.CATATAN_RAPOR);
  const idx = wfList.findIndex(r => String(r.Semester) === String(semester) && String(r.NIS) === String(nis));
  const actor = `${user.Nama_Tampilan} (${Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy')})`;

  const rec = idx >= 0 ? wfList[idx] : {
    Semester: semester,
    NIS: String(nis),
    catatanWali: '',
    catatanWaliAsuh: '',
    statusWorkflow: 'DRAFT_INPUT',
    verifiedBy: '',
    approvedBy: ''
  };

  rec.statusWorkflow = nextStatus;
  if (nextStatus === 'VERIFIED_WALI_ASRAMA') rec.verifiedBy = actor;
  if (nextStatus === 'APPROVED_WAKASEK') rec.approvedBy = actor;
  if (nextStatus === 'DRAFT_INPUT') {
    rec.verifiedBy = '';
    rec.approvedBy = '';
  }

  if (idx >= 0) wfList[idx] = rec;
  else wfList.push(rec);

  objectsToSheet(SHEET_NAMES.CATATAN_RAPOR, wfHeaders, wfList);
  return { status: 'success', message: 'Status verifikasi & persetujuan berhasil diperbarui!' };
}

/**
 * Histori Perkembangan Lintas Semester untuk Dashboard
 */
function getStudentSemesterHistory(user, nis) {
  const siswa = sheetToObjects(SHEET_NAMES.SISWA).find(s => String(s.NIS) === String(nis));
  if (!siswa) return { status: 'error', message: 'Peserta didik tidak ditemukan.' };
  const jg = String(siswa.Jenjang || 'SRMP').toUpperCase();
  const indList = sheetToObjects(SHEET_NAMES.INDIKATOR).filter(i => String(i.Jenjang || 'SRMP').toUpperCase() === jg);
  const indAspekMap = {};
  indList.forEach(i => { indAspekMap[Number(i.No)] = String(i.Kode_Aspek); });

  const allScores = sheetToObjects(SHEET_NAMES.SCORES).filter(r => String(r.NIS) === String(nis));
  const allWf = sheetToObjects(SHEET_NAMES.CATATAN_RAPOR).filter(r => String(r.NIS) === String(nis));

  const semSet = new Set(['Ganjil', 'Genap']);
  allScores.forEach(r => { if (r.Semester) semSet.add(r.Semester); });
  allWf.forEach(r => { if (r.Semester) semSet.add(r.Semester); });

  const history = Array.from(semSet).map(sem => {
    const semScores = allScores.filter(r => String(r.Semester) === String(sem));
    const wf = allWf.find(r => String(r.Semester) === String(sem)) || {
      catatanWali: '', catatanWaliAsuh: '', statusWorkflow: 'DRAFT_INPUT'
    };

    const aspekSum100 = { '1': 0, '2': 0, '3': 0, '4': 0 };
    const aspekCnt = { '1': 0, '2': 0, '3': 0, '4': 0 };
    let total100 = 0, totalCnt = 0;

    semScores.forEach(row => {
      const avg = Number(row.Rata_Rata);
      const rap = Number(row.Nilai_Rapor);
      const base = (!isNaN(avg) && avg > 0) ? avg : ((!isNaN(rap) && rap > 0) ? rap : 0);
      if (base > 0) {
        const val100 = Math.max(10, Math.min(100, Math.round((base / 4) * 100)));
        const kd = indAspekMap[Number(row.No)] || '1';
        aspekSum100[kd] += val100;
        aspekCnt[kd] += 1;
        total100 += val100;
        totalCnt += 1;
      }
    });

    const avg100 = totalCnt > 0 ? Math.round(total100 / totalCnt) : 0;
    let predikat = '-';
    if (totalCnt > 0) {
      predikat = avg100 >= 88 ? 'Sangat Baik' : avg100 >= 63 ? 'Baik' : avg100 >= 38 ? 'Cukup' : 'Kurang';
    }

    return {
      semester: sem,
      indikatorTerisi: totalCnt,
      totalIndikator: indList.length,
      nilaiAkhir100: totalCnt > 0 ? avg100 : 0,
      predikat,
      aspek1: aspekCnt['1'] > 0 ? Math.round(aspekSum100['1'] / aspekCnt['1']) : 0,
      aspek2: aspekCnt['2'] > 0 ? Math.round(aspekSum100['2'] / aspekCnt['2']) : 0,
      aspek3: aspekCnt['3'] > 0 ? Math.round(aspekSum100['3'] / aspekCnt['3']) : 0,
      aspek4: aspekCnt['4'] > 0 ? Math.round(aspekSum100['4'] / aspekCnt['4']) : 0,
      statusWorkflow: wf.statusWorkflow || 'DRAFT_INPUT',
      catatanWali: wf.catatanWali || '',
      catatanWaliAsuh: wf.catatanWaliAsuh || ''
    };
  });

  return { status: 'success', siswa, history };
}

/**
 * Membangun Rekapitulasi & Peringkat Keseluruhan (Termasuk Detail Per Indikator)
 */
function buildRekapOverview(pejabatList, siswaList, indikatorList, semester) {
  const pjMap = {};
  pejabatList.forEach(p => { pjMap[p.ID] = p.Nama_Lengkap; });

  const indMap = {};
  const indMetaByJenjangNo = {};
  const indCountByJenjang = {};
  const aspekDefsByJenjang = {};

  indikatorList.forEach(i => {
    const jg = String(i.Jenjang || 'SRMP').toUpperCase();
    const no = Number(i.No);
    const kd = String(i.Kode_Aspek || '1').trim();
    indMap[`${jg}_${no}`] = kd;
    indMetaByJenjangNo[`${jg}_${no}`] = i;
    indCountByJenjang[jg] = (indCountByJenjang[jg] || 0) + 1;
    if (!aspekDefsByJenjang[jg]) aspekDefsByJenjang[jg] = {};
    if (!aspekDefsByJenjang[jg][kd]) aspekDefsByJenjang[jg][kd] = String(i.Aspek || `Aspek ${kd}`).trim();
  });

  const allScores = sheetToObjects(SHEET_NAMES.SCORES).filter(r => String(r.Semester) === String(semester));
  const allWf = sheetToObjects(SHEET_NAMES.CATATAN_RAPOR).filter(r => String(r.Semester) === String(semester));

  const list = siswaList.map(s => {
    const jg = String(s.Jenjang || 'SRMP').toUpperCase();
    const scRows = allScores.filter(r => String(r.NIS) === String(s.NIS));
    const wfObj = allWf.find(r => String(r.NIS) === String(s.NIS)) || { statusWorkflow: 'DRAFT_INPUT', verifiedBy: '', approvedBy: '' };

    let totalSum = 0, totalCount = 0;
    const asp = {}, aspMax = {};
    const indikatorDetail = {};

    scRows.forEach(row => {
      const no = Number(row.No);
      const kd = indMap[`${jg}_${no}`];
      if (!kd) return;
      const r = Number(row.Nilai_Rapor);
      const avg = Number(row.Rata_Rata);
      const base = (!isNaN(avg) && avg > 0) ? avg : ((!isNaN(r) && r >= 1 && r <= 4) ? r : 0);
      const meta = indMetaByJenjangNo[`${jg}_${no}`] || {};

      if (base > 0) {
        const nilai100 = Math.max(10, Math.min(100, Math.round((base / 4) * 100)));
        const rounded1to4 = Math.round(base);
        const deskripsi = (row.Deskripsi && String(row.Deskripsi).trim() !== '' && String(row.Deskripsi).trim() !== '-')
          ? String(row.Deskripsi).trim()
          : (meta['Desc_' + rounded1to4] || '-');

        indikatorDetail[no] = {
          nilai: nilai100,
          skor1to4: rounded1to4,
          deskripsi: deskripsi
        };
      }

      if (!isNaN(r) && r >= 1 && r <= 4) {
        totalSum += r;
        totalCount++;
        asp[kd] = (asp[kd] || 0) + r;
        aspMax[kd] = (aspMax[kd] || 0) + 4;
      }
    });

    const maxTotal = totalCount * 4;
    const pct = maxTotal > 0 ? Number(((totalSum / maxTotal) * 100).toFixed(1)) : 0;
    let predikat = '-';
    if (maxTotal > 0) {
      predikat = pct >= 87.5 ? 'Sangat Baik' : pct >= 62.5 ? 'Baik' : pct >= 37.5 ? 'Cukup' : 'Kurang';
    }

    const aspekPcts = {};
    Object.keys(aspekDefsByJenjang[jg] || {}).forEach(kd => {
      const m = aspMax[kd] || 0;
      aspekPcts[kd] = m > 0 ? Number((((asp[kd] || 0) / m) * 100).toFixed(1)) : 0;
    });

    return {
      Jenjang: jg,
      NIS: s.NIS,
      NISN: s.NISN || '',
      NIK: s.NIK || '',
      Nama_Siswa: s.Nama_Siswa,
      Kelas: s.Kelas,
      Kamar: s.Kamar,
      Wali_Asuh: pjMap[s.ID_Wali_Asuh] || '-',
      Wali_Asrama: pjMap[s.ID_Wali_Asrama] || '-',
      Indikator_Terisi: totalCount,
      Total_Indikator_Jenjang: indCountByJenjang[jg] || 0,
      Skor_Total: totalSum,
      Skor_Maksimal: maxTotal,
      Persentase: pct,
      Predikat: predikat,
      Aspek_Pcts: aspekPcts,
      Aspek1_Pct: aspekPcts['1'] || 0,
      Aspek2_Pct: aspekPcts['2'] || 0,
      Aspek3_Pct: aspekPcts['3'] || 0,
      Aspek4_Pct: aspekPcts['4'] || 0,
      Indikator_Detail: indikatorDetail,
      Status_Workflow: wfObj.statusWorkflow || 'DRAFT_INPUT',
      Verified_By: wfObj.verifiedBy || '',
      Approved_By: wfObj.approvedBy || ''
    };
  });

  list.sort((a, b) => b.Persentase - a.Persentase || b.Skor_Total - a.Skor_Total);
  list.forEach((it, idx) => { it.Peringkat = it.Indikator_Terisi > 0 ? idx + 1 : '-'; });
  return list;
}

/**
 * Sinkronisasi Master Indikator SRMP (23) & SRMA (20) ke Spreadsheet
 */
function syncMasterIndikatorSheet(user) {
  const headers = ['Jenjang', 'No', 'Kode_Aspek', 'Aspek', 'Sub_Aspek', 'Indikator', 'Desc_1', 'Desc_2', 'Desc_3', 'Desc_4'];

  const rawSRMP = [
    [1, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'a. Kehadiran dan Kepatuhan Jadwal Harian', 'Melaksanakan aktivitas sesuai jadwal',
      'Tidak melaksanakan aktivitas sesuai jadwal dan sering terlambat tanpa alasan.',
      'Kadang melaksanakan aktivitas sesuai jadwal, namun masih sering terlambat atau perlu diingatkan.',
      'Umumnya melaksanakan aktivitas sesuai jadwal secara tepat waktu dan tertib.',
      'Selalu melaksanakan seluruh aktivitas sesuai jadwal secara konsisten, tepat waktu, dan menjadi teladan.'],
    [2, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'a. Kehadiran dan Kepatuhan Jadwal Harian', 'Mengikuti kegiatan harian dan rutin di asrama dan sekolah',
      'Sering tidak mengikuti kegiatan harian dan rutin di asrama maupun sekolah tanpa keterangan.',
      'Mengikuti sebagian kegiatan harian dan rutin di asrama dan sekolah, namun belum konsisten.',
      'Mengikuti hampir seluruh kegiatan harian dan rutin di asrama dan sekolah dengan baik.',
      'Selalu mengikuti seluruh kegiatan harian dan rutin di asrama dan sekolah dengan penuh kesadaran dan antusias.'],
    [3, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'a. Kehadiran dan Kepatuhan Jadwal Harian', 'Menjaga ketertiban di dalam ruang belajar, kamar, dan lingkungan asrama',
      'Sering membuat kegaduhan dan tidak menjaga ketertiban di ruang belajar, kamar, maupun lingkungan asrama.',
      'Kadang menjaga ketertiban di ruang belajar, kamar, dan lingkungan asrama, namun masih perlu teguran.',
      'Mampu menjaga ketertiban di ruang belajar, kamar, dan lingkungan asrama dengan baik.',
      'Selalu menjaga ketertiban di ruang belajar, kamar, dan lingkungan asrama serta mengingatkan teman dengan santun.'],
    [4, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'b. Ketaatan Ibadah', 'Mengikuti kegiatan ibadah berjamaah',
      'Jarang atau tidak mengikuti kegiatan ibadah berjamaah meskipun sudah diingatkan.',
      'Kadang mengikuti kegiatan ibadah berjamaah, namun masih perlu diarahkan.',
      'Rutin mengikuti kegiatan ibadah berjamaah dengan tertib.',
      'Selalu mengikuti kegiatan ibadah berjamaah tepat waktu dengan khusyuk dan mengajak teman.'],
    [5, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'b. Ketaatan Ibadah', 'Menunjukkan sikap menghormati waktu ibadah',
      'Tidak menunjukkan sikap menghormati waktu ibadah dan sering mengganggu ketenangan saat waktu ibadah.',
      'Kadang menunjukkan sikap menghormati waktu ibadah, namun masih perlu diingatkan.',
      'Menunjukkan sikap menghormati waktu ibadah dengan menjaga ketenangan dan bersiap tepat waktu.',
      'Selalu menunjukkan sikap sangat menghormati waktu ibadah, menjaga ketenangan, dan bersiap sebelum waktu tiba.'],
    [6, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'b. Ketaatan Ibadah', 'Melaksanakan ibadah harian secara konsisten',
      'Tidak melaksanakan ibadah harian secara konsisten dan sering mengabaikan kewajiban ibadah.',
      'Melaksanakan ibadah harian namun belum konsisten dan masih perlu bimbingan.',
      'Melaksanakan ibadah harian secara cukup konsisten sesuai tuntunan agama.',
      'Selalu melaksanakan ibadah harian secara konsisten, tertib, dan atas kesadaran sendiri.'],
    [7, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'c. Kebersihan Diri dan Kamar', 'Menjaga kebersihan kamar secara mandiri',
      'Tidak menjaga kebersihan kamar dan membiarkan kamar berantakan tanpa dibersihkan.',
      'Membersihkan kamar hanya jika diperintah atau diawasi oleh pembina.',
      'Menjaga kebersihan kamar secara mandiri dan teratur sesuai jadwal.',
      'Selalu menjaga kebersihan kamar secara mandiri, rapi, dan berinisiatif merapikan lingkungan sekitar.'],
    [8, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'c. Kebersihan Diri dan Kamar', 'Merapikan perlengkapan pribadi (tempat tidur, pakaian, buku)',
      'Tidak merapikan perlengkapan pribadi sehingga tempat tidur, pakaian, dan buku sering berantakan.',
      'Kadang merapikan perlengkapan pribadi, namun masih sering terlihat kurang rapi.',
      'Merapikan tempat tidur, pakaian, dan buku dengan baik setiap hari.',
      'Selalu merapikan tempat tidur, pakaian, dan buku dengan sangat rapi, teratur, dan konsisten.'],
    [9, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'c. Kebersihan Diri dan Kamar', 'Tidak membuang sampah sembarangan',
      'Sering membuang sampah sembarangan di kamar, selasar, maupun halaman asrama.',
      'Kadang masih membuang sampah tidak pada tempatnya jika tidak diawasi.',
      'Membuang sampah pada tempatnya secara teratur.',
      'Selalu membuang sampah pada tempatnya serta peduli memungut sampah yang berserakan.'],
    [10, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'd. Perilaku Hidup Bersih dan Sehat', 'Mandi dan menjaga kebersihan tubuh secara rutin',
      'Jarang mandi dan kurang menjaga kebersihan tubuh sehingga tampak kurang terawat.',
      'Mandi dan menjaga kebersihan tubuh namun belum rutin atau masih perlu diingatkan.',
      'Mandi secara rutin dan menjaga kebersihan tubuh dengan baik setiap hari.',
      'Selalu mandi secara rutin, menjaga kebersihan tubuh dengan sangat baik, dan menerapkan pola hidup bersih.'],
    [11, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'd. Perilaku Hidup Bersih dan Sehat', 'Berpakaian bersih dan sesuai aturan',
      'Sering mengenakan pakaian yang kurang bersih atau tidak sesuai dengan aturan asrama dan sekolah.',
      'Kadang mengenakan pakaian yang kurang rapi atau belum sepenuhnya sesuai aturan.',
      'Berpakaian bersih, rapi, dan sesuai aturan asrama maupun sekolah.',
      'Selalu berpakaian bersih, sangat rapi, sopan, dan sepenuhnya sesuai aturan asrama dan sekolah.'],
    [12, '2', '2. Karakter dan Budi Pekerti', 'a. Sopan Santun dan Hormat', 'Mengucapkan salam, terima kasih, dan meminta maaf',
      'Jarang mengucapkan salam, terima kasih, maupun meminta maaf dalam berinteraksi sehari-hari.',
      'Kadang mengucapkan salam, terima kasih, dan meminta maaf, namun masih perlu dibiasakan.',
      'Terbiasa mengucapkan salam, terima kasih, dan meminta maaf dengan sopan.',
      'Selalu mengucapkan salam, terima kasih, dan meminta maaf dengan tulus dan santun kepada siapa pun.'],
    [13, '2', '2. Karakter dan Budi Pekerti', 'a. Sopan Santun dan Hormat', 'Menghormati guru, wali asuh, pembina, dan teman',
      'Kurang menunjukkan sikap hormat kepada guru, wali asuh, pembina, maupun teman.',
      'Menghormati guru, wali asuh, pembina, dan teman namun belum konsisten dalam ucapan maupun sikap.',
      'Menunjukkan sikap hormat kepada guru, wali asuh, pembina, dan teman dalam keseharian.',
      'Selalu menunjukkan sikap sangat hormat, santun, dan menghargai guru, wali asuh, pembina, serta teman.'],
    [14, '2', '2. Karakter dan Budi Pekerti', 'b. Kejujuran dan Kepedulian', 'Berkata jujur dan mengakui kesalahan',
      'Sering berkata tidak jujur dan enggan mengakui kesalahan yang diperbuat.',
      'Kadang berkata jujur, namun masih ragu mengakui kesalahan tanpa dorongan pembina.',
      'Berkata jujur dan bersedia mengakui kesalahan dengan sikap terbuka.',
      'Selalu berkata jujur dalam setiap keadaan serta berani mengakui dan memperbaiki kesalahan.'],
    [15, '2', '2. Karakter dan Budi Pekerti', 'b. Kejujuran dan Kepedulian', 'Menghargai teman dan tidak melakukan perundungan',
      'Kurang menghargai teman dan pernah melakukan tindakan mengejek atau perundungan.',
      'Umumnya menghargai teman, namun sesekali masih terlibat candaan yang kurang pantas.',
      'Menghargai teman dengan baik dan tidak melakukan perundungan.',
      'Selalu menghargai seluruh teman, menjaga kerukunan, dan aktif mencegah perundungan.'],
    [16, '3', '3. Kegiatan Keagamaan dan Sosial', 'a. Praktik Keagamaan Dasar', 'Mengikuti kegiatan keagamaan dengan tertib',
      'Tidak mengikuti kegiatan keagamaan dengan tertib dan sering membuat kegaduhan.',
      'Mengikuti kegiatan keagamaan namun sesekali kurang fokus atau perlu diarahkan.',
      'Mengikuti kegiatan keagamaan dengan tertib dan penuh perhatian.',
      'Selalu mengikuti kegiatan keagamaan dengan sangat tertib, khidmat, dan antusias.'],
    [17, '3', '3. Kegiatan Keagamaan dan Sosial', 'a. Praktik Keagamaan Dasar', 'Menunjukkan sikap menghormati perbedaan keyakinan',
      'Kurang menghormati perbedaan keyakinan dan kebiasaan ibadah teman.',
      'Menghormati perbedaan keyakinan namun masih perlu pemahaman lebih lanjut.',
      'Menunjukkan sikap menghormati perbedaan keyakinan dalam pergaulan sehari-hari.',
      'Selalu menunjukkan sikap sangat toleran dan menghormati perbedaan keyakinan dengan tulus.'],
    [18, '3', '3. Kegiatan Keagamaan dan Sosial', 'b. Kerja Sama dan Empati Sosial', 'Bekerja sama dalam kegiatan kelompok',
      'Enggan bekerja sama dalam kegiatan kelompok dan cenderung mementingkan diri sendiri.',
      'Mau bekerja sama dalam kegiatan kelompok namun partisipasinya masih pasif.',
      'Mampu bekerja sama dengan baik dan berkontribusi dalam kegiatan kelompok.',
      'Selalu aktif bekerja sama, membangun kekompakan, dan membantu kelancaran kegiatan kelompok.'],
    [19, '3', '3. Kegiatan Keagamaan dan Sosial', 'b. Kerja Sama dan Empati Sosial', 'Membantu teman yang membutuhkan',
      'Acuh tak acuh dan enggan membantu teman yang sedang mengalami kesulitan.',
      'Membantu teman yang membutuhkan hanya apabila diminta.',
      'Menunjukkan kepedulian dan bersedia membantu teman yang membutuhkan.',
      'Selalu peka, berempati tinggi, dan berinisiatif membantu teman yang membutuhkan tanpa diminta.'],
    [20, '4', '4. Kemandirian dan Kepemimpinan', 'a. Kemandirian Dasar Sehari-hari', 'Mengelola barang dan kebutuhan pribadi secara mandiri',
      'Belum mampu mengelola barang dan kebutuhan pribadi secara mandiri sehingga sering bergantung pada orang lain.',
      'Mulai mengelola barang dan kebutuhan pribadi secara mandiri namun masih sering lupa atau perlu dibantu.',
      'Mampu mengelola barang dan kebutuhan pribadi secara mandiri dengan baik.',
      'Selalu mengelola seluruh barang dan kebutuhan pribadi secara sangat mandiri, teratur, dan bertanggung jawab.'],
    [21, '4', '4. Kemandirian dan Kepemimpinan', 'a. Kemandirian Dasar Sehari-hari', 'Menyelesaikan tugas tanpa bergantung pada orang lain',
      'Selalu bergantung pada orang lain dan sering tidak menyelesaikan tugas tepat waktu.',
      'Menyelesaikan tugas namun masih sering meminta bantuan atau arahan berulang kali.',
      'Mampu menyelesaikan tugas secara mandiri dan tepat waktu.',
      'Selalu menyelesaikan seluruh tugas secara mandiri, tuntas, dan penuh tanggung jawab.'],
    [22, '4', '4. Kemandirian dan Kepemimpinan', 'b. Keberanian dan Tanggung Jawab Kelompok', 'Berani menyampaikan pendapat secara sopan',
      'Enggan atau takut menyampaikan pendapat dalam forum maupun diskusi kelompok.',
      'Mulai berani menyampaikan pendapat jika ditunjuk, namun masih ragu-ragu.',
      'Berani menyampaikan pendapat secara jelas dan sopan dalam diskusi.',
      'Selalu berani menyampaikan pendapat dengan percaya diri, santun, dan menghargai pendapat orang lain.'],
    [23, '4', '4. Kemandirian dan Kepemimpinan', 'b. Keberanian dan Tanggung Jawab Kelompok', 'Melaksanakan tugas kelompok dengan tanggung jawab',
      'Tidak melaksanakan bagian tugas kelompok yang menjadi tanggung jawabnya.',
      'Melaksanakan tugas kelompok namun kurang maksimal dan perlu diingatkan anggota lain.',
      'Melaksanakan tugas kelompok dengan penuh tanggung jawab sesuai pembagian.',
      'Selalu melaksanakan tugas kelompok dengan sangat bertanggung jawab, tuntas, dan membantu keberhasilan tim.']
  ];

  const rawSRMA = [
    [1, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'a. Kehadiran dan Kepatuhan Jadwal Harian', 'Konsisten menjalankan jadwal harian secara mandiri',
      'Tidak konsisten menjalankan jadwal harian dan sering terlambat tanpa alasan yang jelas.',
      'Menjalankan jadwal harian namun masih perlu diingatkan dan belum konsisten.',
      'Konsisten menjalankan jadwal harian secara mandiri dengan tertib.',
      'Sangat konsisten menjalankan seluruh jadwal harian secara mandiri, tepat waktu, dan menjadi teladan.'],
    [2, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'a. Kehadiran dan Kepatuhan Jadwal Harian', 'Menjaga ketertiban di asrama dan sekolah',
      'Sering melanggar ketertiban di lingkungan asrama maupun sekolah.',
      'Kadang menjaga ketertiban di asrama dan sekolah, namun masih perlu teguran.',
      'Mampu menjaga ketertiban di asrama dan sekolah dengan baik.',
      'Selalu menjaga ketertiban di asrama dan sekolah serta aktif menciptakan suasana kondusif.'],
    [3, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'b. Ketaatan Ibadah', 'Melaksanakan ibadah dengan kesadaran sendiri',
      'Jarang melaksanakan ibadah dan mengabaikan kewajiban ibadah harian.',
      'Melaksanakan ibadah namun masih perlu diingatkan oleh pembina atau teman.',
      'Melaksanakan ibadah dengan kesadaran sendiri secara teratur.',
      'Selalu melaksanakan ibadah dengan kesadaran penuh, khusyuk, dan menjadi teladan.'],
    [4, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'b. Ketaatan Ibadah', 'Menunjukkan sikap menghormati nilai dan praktik keagamaan',
      'Kurang menunjukkan sikap menghormati nilai dan praktik keagamaan di lingkungan asrama.',
      'Menunjukkan sikap menghormati nilai dan praktik keagamaan namun belum konsisten.',
      'Menunjukkan sikap menghormati nilai dan praktik keagamaan dalam keseharian.',
      'Selalu menjunjung tinggi dan menghormati nilai serta praktik keagamaan secara tulus dan konsisten.'],
    [5, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'c. Partisipasi Kebersihan & Tata Tertib', 'Berperan aktif menjaga kebersihan kamar dan fasilitas umum',
      'Tidak berperan menjaga kebersihan kamar maupun fasilitas umum asrama.',
      'Berpartisipasi menjaga kebersihan kamar dan fasilitas umum hanya jika dijadwalkan atau diperintah.',
      'Berperan aktif menjaga kebersihan kamar dan fasilitas umum asrama secara teratur.',
      'Selalu berperan sangat aktif dan berinisiatif menjaga kebersihan kamar serta fasilitas umum asrama.'],
    [6, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'c. Partisipasi Kebersihan & Tata Tertib', 'Mematuhi tata tertib asrama',
      'Sering melanggar tata tertib asrama yang berlaku.',
      'Mematuhi tata tertib asrama namun sesekali masih melakukan pelanggaran ringan.',
      'Mematuhi seluruh tata tertib asrama dengan baik dan penuh kesadaran.',
      'Selalu mematuhi seluruh tata tertib asrama tanpa pelanggaran serta mengajak teman menaatinya.'],
    [7, '1', '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama', 'd. Perilaku Hidup Sehat', 'Menerapkan pola hidup bersih dan sehat secara konsisten',
      'Tidak menerapkan pola hidup bersih dan sehat dalam keseharian di asrama.',
      'Mulai menerapkan pola hidup bersih dan sehat namun belum konsisten.',
      'Menerapkan pola hidup bersih dan sehat secara konsisten dalam keseharian.',
      'Selalu menerapkan pola hidup bersih, sehat, dan bugar secara konsisten serta menjaga kebersihan lingkungan.'],
    [8, '2', '2. Karakter dan Budi Pekerti', 'a. Integritas dan Kejujuran', 'Bersikap jujur dalam ucapan dan tindakan',
      'Sering bersikap tidak jujur dalam ucapan maupun tindakan.',
      'Kadang bersikap jujur, namun masih kurang konsisten dalam situasi sulit.',
      'Bersikap jujur dalam ucapan dan tindakan sehari-hari.',
      'Selalu menjunjung tinggi kejujuran dalam setiap ucapan dan tindakan di segala situasi.'],
    [9, '2', '2. Karakter dan Budi Pekerti', 'a. Integritas dan Kejujuran', 'Bertanggung jawab atas keputusan dan tindakan',
      'Menghindari tanggung jawab atas keputusan dan tindakan yang diperbuat.',
      'Bertanggung jawab atas keputusan dan tindakan setelah mendapat arahan pembina.',
      'Mampu bertanggung jawab atas keputusan dan tindakan yang diambil.',
      'Selalu bertanggung jawab penuh atas setiap keputusan dan tindakan serta berani menanggung konsekuensinya.'],
    [10, '2', '2. Karakter dan Budi Pekerti', 'b. Etika Pergaulan dan Toleransi', 'Menunjukkan sikap menghargai perbedaan',
      'Kurang menghargai perbedaan latar belakang, pendapat, maupun kebiasaan teman.',
      'Menghargai perbedaan namun sesekali masih kurang terbuka dalam berinteraksi.',
      'Menunjukkan sikap menghargai perbedaan dalam pergaulan sehari-hari.',
      'Selalu menunjukkan sikap sangat menghargai perbedaan, inklusif, dan membangun keharmonisan.'],
    [11, '2', '2. Karakter dan Budi Pekerti', 'b. Etika Pergaulan dan Toleransi', 'Menjaga etika komunikasi dan pergaulan',
      'Sering menggunakan bahasa yang kurang santun dan kurang menjaga etika pergaulan.',
      'Menjaga etika komunikasi dan pergaulan namun sesekali masih kurang terkontrol.',
      'Menjaga etika komunikasi yang santun dan pergaulan yang sehat.',
      'Selalu menjaga etika komunikasi yang sangat santun, dewasa, dan bermartabat dalam bergaul.'],
    [12, '2', '2. Karakter dan Budi Pekerti', 'b. Etika Pergaulan dan Toleransi', 'Tidak melakukan kekerasan fisik maupun verbal',
      'Pernah melakukan tindakan kekerasan fisik maupun verbal terhadap warga asrama.',
      'Umumnya menghindari kekerasan, namun sesekali masih mengeluarkan ucapan bernada kasar.',
      'Tidak melakukan kekerasan fisik maupun verbal dalam berinteraksi.',
      'Selalu menjaga sikap anti-kekerasan fisik maupun verbal serta menjadi penengah yang damai.'],
    [13, '3', '3. Kegiatan Keagamaan dan Sosial', 'a. Kepemimpinan Spiritual & Keteladanan', 'Berpartisipasi aktif dalam kegiatan keagamaan',
      'Pasif dan jarang berpartisipasi dalam kegiatan keagamaan di asrama.',
      'Berpartisipasi dalam kegiatan keagamaan namun masih perlu dorongan.',
      'Berpartisipasi aktif dalam berbagai kegiatan keagamaan di asrama.',
      'Selalu berpartisipasi sangat aktif dan berkontribusi dalam menyukseskan kegiatan keagamaan.'],
    [14, '3', '3. Kegiatan Keagamaan dan Sosial', 'a. Kepemimpinan Spiritual & Keteladanan', 'Menunjukkan sikap teladan bagi teman sebaya dan adik kelas',
      'Belum menunjukkan sikap yang dapat dijadikan teladan bagi teman sebaya maupun adik kelas.',
      'Kadang menunjukkan sikap positif, namun belum konsisten menjadi teladan.',
      'Menunjukkan sikap positif yang dapat menjadi teladan bagi teman sebaya dan adik kelas.',
      'Selalu menunjukkan sikap dan perilaku teladan yang menginspirasi teman sebaya maupun adik kelas.'],
    [15, '3', '3. Kegiatan Keagamaan dan Sosial', 'b. Kepedulian Sosial dan Resolusi Konflik', 'Peduli terhadap kondisi sosial lingkungan asrama',
      'Kurang peduli terhadap kondisi sosial dan permasalahan di lingkungan asrama.',
      'Menunjukkan kepedulian terhadap lingkungan asrama hanya pada hal-hal tertentu.',
      'Peduli terhadap kondisi sosial dan kebersamaan di lingkungan asrama.',
      'Selalu menunjukkan kepedulian sosial yang tinggi dan berinisiatif menjaga kenyamanan lingkungan asrama.'],
    [16, '3', '3. Kegiatan Keagamaan dan Sosial', 'b. Kepedulian Sosial dan Resolusi Konflik', 'Mampu menyelesaikan perbedaan pendapat secara damai',
      'Cenderung emosional dan sulit menyelesaikan perbedaan pendapat secara damai.',
      'Mampu menyelesaikan perbedaan pendapat secara damai dengan bantuan mediator atau pembina.',
      'Mampu menyelesaikan perbedaan pendapat melalui diskusi secara damai.',
      'Selalu mampu mengelola emosi dan menyelesaikan perbedaan pendapat secara musyawarah dan bijaksana.'],
    [17, '4', '4. Kemandirian dan Kepemimpinan', 'a. Inisiatif dan Pengelolaan Diri', 'Mengelola waktu dan aktivitas secara mandiri',
      'Belum mampu mengelola waktu dan aktivitas secara mandiri sehingga tugas sering terbengkalai.',
      'Mulai mengelola waktu dan aktivitas secara mandiri namun masih kurang teratur.',
      'Mampu mengelola waktu belajar dan aktivitas asrama secara mandiri dengan baik.',
      'Selalu mengelola waktu dan prioritas aktivitas secara sangat mandiri, efektif, dan disiplin.'],
    [18, '4', '4. Kemandirian dan Kepemimpinan', 'a. Inisiatif dan Pengelolaan Diri', 'Menunjukkan inisiatif dalam menyelesaikan masalah',
      'Pasif dan menunggu perintah tanpa inisiatif saat menghadapi masalah.',
      'Mulai menunjukkan inisiatif dalam menyelesaikan masalah sederhana dengan arahan.',
      'Menunjukkan inisiatif yang baik dalam mencari solusi atas permasalahan.',
      'Selalu berinisiatif tinggi, kreatif, dan solutif dalam menyelesaikan berbagai permasalahan.'],
    [19, '4', '4. Kemandirian dan Kepemimpinan', 'b. Kepemimpinan Organisasi & Mentoring', 'Berperan aktif dalam organisasi atau kegiatan asrama',
      'Tidak berperan aktif dalam organisasi maupun kegiatan kemasyarakatan asrama.',
      'Berperan dalam kegiatan asrama namun kontribusinya masih terbatas.',
      'Berperan aktif dalam organisasi atau kegiatan pembinaan asrama.',
      'Selalu berperan sangat aktif, bertanggung jawab, dan menggerakkan organisasi/kegiatan asrama.'],
    [20, '4', '4. Kemandirian dan Kepemimpinan', 'b. Kepemimpinan Organisasi & Mentoring', 'Mampu membimbing dan memberi contoh positif bagi teman/adik kelas',
      'Belum mampu membimbing maupun memberikan contoh positif bagi teman atau adik kelas.',
      'Mulai memberikan contoh positif namun belum mampu membimbing teman atau adik kelas.',
      'Mampu membimbing dan memberi contoh positif bagi teman maupun adik kelas.',
      'Selalu mampu membimbing, mengayomi, dan memberi keteladanan positif bagi teman serta adik kelas.']
  ];

  const mapRows = (arr, jg) => arr.map(r => ({
    Jenjang: jg,
    No: r[0],
    Kode_Aspek: r[1],
    Aspek: r[2],
    Sub_Aspek: r[3],
    Indikator: r[4],
    Desc_1: r[5],
    Desc_2: r[6],
    Desc_3: r[7],
    Desc_4: r[8]
  }));

  const combined = [...mapRows(rawSRMP, 'SRMP'), ...mapRows(rawSRMA, 'SRMA')];
  objectsToSheet(SHEET_NAMES.INDIKATOR, headers, combined);
  return { status: 'success', message: 'Master Indikator SRMP (23 indikator) & SRMA (20 indikator) berhasil disinkronkan!' };
}

function getDefaultSampleStudents() {
  return [
    { NIS: '2026001', NISN: '0081234567', NIK: '3273011405120001', Nama_Siswa: 'Ahmad Zaki Alfarizi', TTL: 'Bandung, 14 Mei 2012', JK: 'Laki-laki', Agama: 'Islam', Kelas: 'VII-A', Kamar: 'Kamar A1', Alamat: 'Jl. Merdeka No. 10, Bandung', Nama_Ortu: 'Hendra Wijaya', ID_Wali_Asuh: 'PJ-05', ID_Wali_Asrama: 'PJ-03', Jenjang: 'SRMP', Foto_URL: '' },
    { NIS: '2026002', NISN: '0087654321', NIK: '3205012208090002', Nama_Siswa: 'Zahra Aulia Rahma', TTL: 'Garut, 22 Agustus 2009', JK: 'Perempuan', Agama: 'Islam', Kelas: 'X-B', Kamar: 'Kamar B1', Alamat: 'Jl. Sudirman No. 45, Garut', Nama_Ortu: 'Dedi Supriyadi', ID_Wali_Asuh: 'PJ-06', ID_Wali_Asrama: 'PJ-04', Jenjang: 'SRMA', Foto_URL: '' },
    { NIS: '2026003', NISN: '0081234568', NIK: '3277010303120003', Nama_Siswa: 'Muhammad Rizky Fadillah', TTL: 'Cimahi, 03 Maret 2012', JK: 'Laki-laki', Agama: 'Islam', Kelas: 'VII-A', Kamar: 'Kamar A1', Alamat: 'Jl. Amir Machmud No. 22, Cimahi', Nama_Ortu: 'Bambang Sutrisno', ID_Wali_Asuh: 'PJ-05', ID_Wali_Asrama: 'PJ-03', Jenjang: 'SRMP', Foto_URL: '' },
    { NIS: '2026004', NISN: '0081234569', NIK: '3211011911110004', Nama_Siswa: 'Siti Nurhaliza Putri', TTL: 'Sumedang, 19 November 2011', JK: 'Perempuan', Agama: 'Islam', Kelas: 'VIII-A', Kamar: 'Kamar B2', Alamat: 'Jl. Mayor Abdurahman No. 8, Sumedang', Nama_Ortu: 'Asep Saepudin', ID_Wali_Asuh: 'PJ-05', ID_Wali_Asrama: 'PJ-04', Jenjang: 'SRMP', Foto_URL: '' },
    { NIS: '2026005', NISN: '0081234570', NIK: '3273012707110005', Nama_Siswa: 'Dimas Aditya Pratama', TTL: 'Bandung, 27 Juli 2011', JK: 'Laki-laki', Agama: 'Islam', Kelas: 'VIII-B', Kamar: 'Kamar A2', Alamat: 'Jl. Cibiru Hilir No. 15, Bandung', Nama_Ortu: 'Yudi Permana', ID_Wali_Asuh: 'PJ-05', ID_Wali_Asrama: 'PJ-03', Jenjang: 'SRMP', Foto_URL: '' },
    { NIS: '2026006', NISN: '0087654322', NIK: '3206011101090006', Nama_Siswa: 'Nabila Khairunnisa', TTL: 'Tasikmalaya, 11 Januari 2009', JK: 'Perempuan', Agama: 'Islam', Kelas: 'X-A', Kamar: 'Kamar B1', Alamat: 'Jl. HZ Mustofa No. 30, Tasikmalaya', Nama_Ortu: 'Tatang Suryana', ID_Wali_Asuh: 'PJ-06', ID_Wali_Asrama: 'PJ-04', Jenjang: 'SRMA', Foto_URL: '' },
    { NIS: '2026007', NISN: '0087654323', NIK: '3203010509080007', Nama_Siswa: 'Fajar Maulana Malik', TTL: 'Cianjur, 05 September 2008', JK: 'Laki-laki', Agama: 'Islam', Kelas: 'XI-A', Kamar: 'Kamar A3', Alamat: 'Jl. Siliwangi No. 12, Cianjur', Nama_Ortu: 'Ujang Kosasih', ID_Wali_Asuh: 'PJ-06', ID_Wali_Asrama: 'PJ-03', Jenjang: 'SRMA', Foto_URL: '' },
    { NIS: '2026008', NISN: '0087654324', NIK: '3213013004080008', Nama_Siswa: 'Anisa Rahmawati', TTL: 'Subang, 30 April 2008', JK: 'Perempuan', Agama: 'Islam', Kelas: 'XI-B', Kamar: 'Kamar B2', Alamat: 'Jl. Otto Iskandardinata No. 19, Subang', Nama_Ortu: 'Maman Abdurahman', ID_Wali_Asuh: 'PJ-06', ID_Wali_Asrama: 'PJ-04', Jenjang: 'SRMA', Foto_URL: '' }
  ];
}