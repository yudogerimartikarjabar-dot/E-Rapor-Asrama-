import React, { useEffect, useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  FileUp,
  Image as ImageIcon,
  KeyRound,
  ListChecks,
  RotateCcw,
  Save,
  School,
  Search,
  ShieldCheck,
  Sliders,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type {
  AkunPengguna,
  EraporDatabase,
  Indikator,
  Jenjang,
  Pejabat,
  PermissionKey,
  Role,
  ScaleConfig,
  SchoolIdentity,
  SessionUser,
  Siswa,
} from '../types/erapor';
import {
  canUserUploadPhoto,
  DEFAULT_SCALE_CONFIG,
  extractAspekDefs,
  extractTabularRowsFromMatrices,
  filterStudentsBySearch,
  getParsedMenuPerms,
  getParsedScaleConfig,
} from '../utils/scoring';
import {
  compressImageFile,
  downloadExcelTemplate,
  exportDatabaseTableExcel,
} from '../utils/exports';

interface DatabaseTabProps {
  db: EraporDatabase;
  currentUser: SessionUser;
  onSaveSchool: (patch: Partial<SchoolIdentity>) => void;
  onSyncMasterIndikator: () => void;
  onSaveIndikator: (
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
  ) => boolean;
  onDeleteIndikator: (jenjang: Jenjang, no: number) => void;
  onSavePejabat: (item: Pejabat) => void;
  onDeletePejabat: (id: string) => void;
  onSaveAkun: (item: AkunPengguna) => void;
  onDeleteAkun: (username: string) => void;
  onSaveSiswa: (item: Siswa, isEdit: boolean) => boolean;
  onDeleteSiswa: (nis: string) => void;
  onUploadSiswaPhoto: (nis: string, dataUrl: string) => void;
  onSeedSampleStudents: () => void;
  onBulkImport: (
    type: 'pejabat' | 'akun' | 'siswa' | 'indikator',
    rows: Record<string, unknown>[],
    options?: { replaceImportedJenjang?: boolean; defaultJenjang?: Jenjang }
  ) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const PERM_MENUS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'dashboard', label: '0. Dashboard' },
  { key: 'petunjuk', label: '1. Petunjuk' },
  { key: 'harian', label: '3. Harian' },
  { key: 'bulanan', label: '4. Skor' },
  { key: 'status_ajuan', label: 'Status Ajuan' },
  { key: 'verifikasi', label: '5. Verif' },
  { key: 'rekap_kepsek', label: '6. Rekap' },
  { key: 'rapor', label: '7. Rapor' },
  { key: 'logo_web', label: '8. Logo' },
  { key: 'upload_foto', label: 'Foto Siswa' },
];

const PERM_ROLES: Array<{ key: Exclude<Role, 'ADMIN'>; label: string }> = [
  { key: 'WALI_ASUH', label: 'Wali Asuh (Semua Peserta Didik)' },
  { key: 'WALI_ASRAMA', label: 'Wali Asrama (Verifikator)' },
  { key: 'WAKASEK', label: 'Wakasek Asrama (Persetujuan 1)' },
  { key: 'KEPALA_SEKOLAH', label: 'Kepala Sekolah (Pimpinan)' },
];

export const DatabaseTab: React.FC<DatabaseTabProps> = ({
  db,
  currentUser,
  onSaveSchool,
  onSyncMasterIndikator,
  onSaveIndikator,
  onDeleteIndikator,
  onSavePejabat,
  onDeletePejabat,
  onSaveAkun,
  onDeleteAkun,
  onSaveSiswa,
  onDeleteSiswa,
  onUploadSiswaPhoto,
  onSeedSampleStudents,
  onBulkImport,
  onNotify,
}) => {
  // 2A. School state
  const [schoolForm, setSchoolForm] = useState<SchoolIdentity>({ ...db.school });

  // 2B. Role Permissions & Scale state
  const [rolePerms, setRolePerms] = useState(() => getParsedMenuPerms(db.school));
  const [scaleForm, setScaleForm] = useState<ScaleConfig>(() => getParsedScaleConfig(db.school));

  // 2B-2. Indikator Admin state
  const [filterIndJg, setFilterIndJg] = useState<'ALL' | Jenjang>('ALL');
  const [replaceOnImportInd, setReplaceOnImportInd] = useState(true);
  const [indEditMode, setIndEditMode] = useState(false);
  const [indOrig, setIndOrig] = useState<{ no: number; jenjang: Jenjang } | null>(null);
  const [useCustomAspek, setUseCustomAspek] = useState(false);
  const [indForm, setIndForm] = useState(() => {
    const srmpMax = db.indikator
      .filter((i) => i.Jenjang === 'SRMP')
      .reduce((mx, i) => Math.max(mx, Number(i.No) || 0), 0);
    return {
      Jenjang: 'SRMP' as Jenjang,
      No: srmpMax + 1,
      Kode_Aspek: '1',
      Aspek: '',
      Sub_Aspek: '',
      Indikator: '',
      Desc_4: '',
      Desc_3: '',
      Desc_2: '',
      Desc_1: '',
    };
  });

  // 2C. Pejabat state
  const [pjForm, setPjForm] = useState<Pejabat>({
    ID: '',
    Jabatan: 'Wali Asuh SRMP',
    Nama_Lengkap: '',
    NIP: '',
    Keterangan_Tambahan: '',
  });

  // 2D. Akun state
  const [akunForm, setAkunForm] = useState<AkunPengguna>({
    Username: '',
    Password: '',
    Role: 'WALI_ASUH',
    ID_Pejabat: db.pejabat[0]?.ID || '',
    Nama_Tampilan: '',
    Status: 'Aktif',
  });

  // 2E. Siswa state & search
  const [siswaEditMode, setSiswaEditMode] = useState(false);
  const [siswaForm, setSiswaForm] = useState<Siswa>({
    Jenjang: 'SRMP',
    NIS: '',
    NISN: '',
    NIK: '',
    Nama_Siswa: '',
    TTL: '',
    JK: 'Laki-laki',
    Agama: 'Islam',
    Kelas: '',
    Kamar: '',
    Alamat: '',
    Nama_Ortu: '',
    ID_Wali_Asuh: db.pejabat.find((p) => p.Jabatan.includes('Wali Asuh SRMP'))?.ID || '',
    ID_Wali_Asrama: db.pejabat.find((p) => p.Jabatan === 'Wali Asrama')?.ID || '',
    Foto_URL: '',
  });
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchMode, setSearchMode] = useState<'ALL' | 'NAMA' | 'NIS' | 'KELAS_KAMAR' | 'PEMBINA'>('ALL');
  const [filterSiswaJg, setFilterSiswaJg] = useState<'ALL' | Jenjang>('ALL');

  useEffect(() => {
    setSchoolForm({ ...db.school });
    setRolePerms(getParsedMenuPerms(db.school));
    setScaleForm(getParsedScaleConfig(db.school));
  }, [db.school]);

  useEffect(() => {
    setAkunForm((prev) => {
      if (prev.ID_Pejabat && db.pejabat.some((p) => p.ID === prev.ID_Pejabat)) return prev;
      return { ...prev, ID_Pejabat: db.pejabat[0]?.ID || '' };
    });
    if (!siswaEditMode) {
      setSiswaForm((prev) => {
        const validAsuh = prev.ID_Wali_Asuh && db.pejabat.some((p) => p.ID === prev.ID_Wali_Asuh);
        const validAsrama =
          prev.ID_Wali_Asrama && db.pejabat.some((p) => p.ID === prev.ID_Wali_Asrama);
        if (validAsuh && validAsrama) return prev;
        return {
          ...prev,
          ID_Wali_Asuh: validAsuh
            ? prev.ID_Wali_Asuh
            : db.pejabat.find((p) => p.Jabatan.includes(`Wali Asuh ${prev.Jenjang}`))?.ID || '',
          ID_Wali_Asrama: validAsrama
            ? prev.ID_Wali_Asrama
            : db.pejabat.find((p) => p.Jabatan === 'Wali Asrama')?.ID || '',
        };
      });
    }
  }, [db.pejabat, siswaEditMode]);

  useEffect(() => {
    if (indEditMode) return;
    setIndForm((prev) => {
      const defs = extractAspekDefs(db.indikator, prev.Jenjang);
      const maxNo = db.indikator
        .filter((i) => i.Jenjang === prev.Jenjang)
        .reduce((mx, i) => Math.max(mx, Number(i.No) || 0), 0);
      const hasKode = defs.some((a) => a.kode === prev.Kode_Aspek);
      return {
        ...prev,
        No: maxNo + 1,
        Kode_Aspek: hasKode ? prev.Kode_Aspek : defs[0]?.kode || '1',
        Aspek: hasKode
          ? defs.find((a) => a.kode === prev.Kode_Aspek)?.name || prev.Aspek
          : defs[0]?.name || '',
      };
    });
  }, [db.indikator, indEditMode]);

  const pjMap = useMemo(() => {
    const m = new Map<string, string>();
    db.pejabat.forEach((p) => m.set(p.ID, p.Nama_Lengkap));
    return m;
  }, [db.pejabat]);

  const waliAsramaList = useMemo(
    () => db.pejabat.filter((p) => p.Jabatan === 'Wali Asrama'),
    [db.pejabat]
  );

  const waliAsuhForForm = useMemo(() => {
    const filtered = db.pejabat.filter(
      (p) =>
        p.Jabatan.toLowerCase().includes('wali asuh') &&
        (p.Jabatan.toUpperCase().includes(siswaForm.Jenjang) || !p.Jabatan.toUpperCase().includes('SRM'))
    );
    return filtered.length > 0
      ? filtered
      : db.pejabat.filter((p) => p.Jabatan.toLowerCase().includes('wali asuh'));
  }, [db.pejabat, siswaForm.Jenjang]);

  const filteredIndikator = useMemo(
    () =>
      db.indikator
        .filter((i) => filterIndJg === 'ALL' || i.Jenjang === filterIndJg)
        .sort((a, b) => {
          if (a.Jenjang !== b.Jenjang) return a.Jenjang.localeCompare(b.Jenjang);
          return Number(a.No) - Number(b.No);
        }),
    [db.indikator, filterIndJg]
  );

  const aspekDefsForForm = useMemo(() => {
    return extractAspekDefs(db.indikator, indForm.Jenjang);
  }, [db.indikator, indForm.Jenjang]);

  const indStats = useMemo(() => {
    const srmpList = db.indikator.filter((i) => i.Jenjang === 'SRMP');
    const srmaList = db.indikator.filter((i) => i.Jenjang === 'SRMA');
    return {
      srmpCount: srmpList.length,
      srmpAspek: srmpList.length > 0 ? extractAspekDefs(srmpList, 'SRMP').length : 0,
      srmaCount: srmaList.length,
      srmaAspek: srmaList.length > 0 ? extractAspekDefs(srmaList, 'SRMA').length : 0,
    };
  }, [db.indikator]);

  const activeScale = useMemo(() => getParsedScaleConfig(db.school), [db.school]);

  const filteredStudents = useMemo(
    () => filterStudentsBySearch(db.siswa, db.pejabat, searchKeyword, searchMode, filterSiswaJg),
    [db.siswa, db.pejabat, searchKeyword, searchMode, filterSiswaJg]
  );

  const allowUploadPhoto = canUserUploadPhoto(currentUser, db.school);

  const handleSchoolLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 220, 220, 'image/png');
      setSchoolForm((prev) => ({ ...prev, Logo_URL: dataUrl }));
      onNotify('Logo siap. Klik "Simpan Identitas & Kop Rapor" untuk menyimpan.');
    } catch {
      onNotify('Gagal memproses file gambar logo.', true);
    }
  };

  const togglePerm = (role: Exclude<Role, 'ADMIN'>, menu: PermissionKey) => {
    setRolePerms((prev) => {
      const curr = prev[role] || [];
      const next = curr.includes(menu) ? curr.filter((m) => m !== menu) : [...curr, menu];
      return { ...prev, [role]: next };
    });
  };

  const handleExcelFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'pejabat' | 'akun' | 'siswa' | 'indikator'
  ) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    const defaultIndJg: Jenjang = filterIndJg === 'SRMA' ? 'SRMA' : 'SRMP';
    const defaultSiswaJg: Jenjang = filterSiswaJg === 'SRMA' ? 'SRMA' : 'SRMP';
    const isCsv = file.name.toLowerCase().endsWith('.csv');
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        let wb = XLSX.read(data, { type: 'array' });
        let sheetMatrices = wb.SheetNames.map((name) => ({
          name,
          rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: '' }),
        }));
        let rows = extractTabularRowsFromMatrices(sheetMatrices, type);
        if (isCsv) {
          const firstSheetRows = sheetMatrices[0]?.rows || [];
          const looksSemicolonSeparated =
            firstSheetRows.length > 0 &&
            firstSheetRows.every((r) => Array.isArray(r) && r.length <= 1) &&
            String(firstSheetRows[0]?.[0] ?? '').includes(';');
          if (looksSemicolonSeparated || rows.length === 0) {
            const text = new TextDecoder('utf-8').decode(data);
            if (text.includes(';')) {
              wb = XLSX.read(text, { type: 'string', FS: ';' });
              sheetMatrices = wb.SheetNames.map((name) => ({
                name,
                rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: '' }),
              }));
              rows = extractTabularRowsFromMatrices(sheetMatrices, type);
            }
          }
        }
        if (!rows.length) {
          onNotify('File Excel kosong atau header kolom tidak dikenali.', true);
          return;
        }
        if (type === 'indikator') {
          onBulkImport(type, rows, {
            replaceImportedJenjang: replaceOnImportInd,
            defaultJenjang: defaultIndJg,
          });
          setFilterIndJg('ALL');
        } else if (type === 'siswa') {
          onBulkImport(type, rows, {
            defaultJenjang: defaultSiswaJg,
          });
          setSearchKeyword('');
          setFilterSiswaJg('ALL');
        } else {
          onBulkImport(type, rows);
        }
      } catch (err) {
        onNotify(`Gagal membaca file Excel: ${(err as Error).message}`, true);
      } finally {
        inputEl.value = '';
      }
    };
    reader.onerror = () => {
      inputEl.value = '';
      onNotify('Gagal membaca file dari perangkat.', true);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSiswaFormPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 240, 320, 'image/jpeg');
      setSiswaForm((prev) => ({ ...prev, Foto_URL: dataUrl }));
      onNotify('Pas foto peserta didik siap disimpan.');
    } catch {
      onNotify('Gagal memproses pas foto.', true);
    }
  };

  const handleDirectPhoto = async (e: React.ChangeEvent<HTMLInputElement>, nis: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 240, 320, 'image/jpeg');
      onUploadSiswaPhoto(nis, dataUrl);
    } catch {
      onNotify('Gagal mengunggah pas foto.', true);
    } finally {
      e.target.value = '';
    }
  };

  const getNextIndikatorNo = (jg: Jenjang, minAfter = 0) => {
    const maxNo = db.indikator
      .filter((i) => i.Jenjang === jg)
      .reduce((mx, i) => Math.max(mx, Number(i.No) || 0), minAfter);
    return maxNo + 1;
  };

  const resetIndForm = (justSaved?: { jenjang: Jenjang; no: number }) => {
    setIndEditMode(false);
    setIndOrig(null);
    setUseCustomAspek(false);
    const targetJg: Jenjang = filterIndJg === 'ALL' ? 'SRMP' : filterIndJg;
    const defs = extractAspekDefs(db.indikator, targetJg);
    const minAfter = justSaved && justSaved.jenjang === targetJg ? justSaved.no : 0;
    setIndForm({
      Jenjang: targetJg,
      No: getNextIndikatorNo(targetJg, minAfter),
      Kode_Aspek: defs[0]?.kode || '1',
      Aspek: defs[0]?.name || '',
      Sub_Aspek: '',
      Indikator: '',
      Desc_4: '',
      Desc_3: '',
      Desc_2: '',
      Desc_1: '',
    });
  };

  const resetSiswaForm = () => {
    setSiswaEditMode(false);
    setSiswaForm({
      Jenjang: 'SRMP',
      NIS: '',
      NISN: '',
      NIK: '',
      Nama_Siswa: '',
      TTL: '',
      JK: 'Laki-laki',
      Agama: 'Islam',
      Kelas: '',
      Kamar: '',
      Alamat: '',
      Nama_Ortu: '',
      ID_Wali_Asuh: db.pejabat.find((p) => p.Jabatan.includes('Wali Asuh SRMP'))?.ID || '',
      ID_Wali_Asrama: waliAsramaList[0]?.ID || '',
      Foto_URL: '',
    });
  };

  return (
    <section className="space-y-6">
      {/* 2A. Identitas Sekolah */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
            <School className="h-5 w-5 text-blue-700" />
            <span>Identitas Sekolah, Logo Web &amp; Kop Surat Rapor</span>
          </h2>
          <button
            type="button"
            onClick={onSyncMasterIndikator}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-800 whitespace-nowrap sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Sinkronkan Master Indikator SRMP &amp; SRMA</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveSchool(schoolForm);
          }}
          className="grid grid-cols-1 gap-4 text-sm md:grid-cols-3"
        >
          <div className="md:col-span-2">
            <label htmlFor="sch-judul" className="mb-1 block font-semibold">
              Judul Aplikasi Web (Header &amp; Login)
            </label>
            <input
              id="sch-judul"
              type="text"
              value={schoolForm.Judul_Web}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Judul_Web: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5 font-semibold"
            />
          </div>
          <div>
            <label htmlFor="sch-subjudul" className="mb-1 block font-semibold">
              Subjudul Web (Header)
            </label>
            <input
              id="sch-subjudul"
              type="text"
              value={schoolForm.Subjudul_Web}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Subjudul_Web: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>
          <div>
            <label htmlFor="sch-nama" className="mb-1 block font-semibold">
              Nama Sekolah
            </label>
            <input
              id="sch-nama"
              type="text"
              required
              value={schoolForm.Nama_Sekolah}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Nama_Sekolah: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>
          <div>
            <label htmlFor="sch-npsn" className="mb-1 block font-semibold">
              NPSN
            </label>
            <input
              id="sch-npsn"
              type="text"
              value={schoolForm.NPSN}
              onChange={(e) => setSchoolForm((p) => ({ ...p, NPSN: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5 font-mono"
            />
          </div>
          <div>
            <label htmlFor="sch-tapel" className="mb-1 block font-semibold">
              Tahun Pelajaran
            </label>
            <input
              id="sch-tapel"
              type="text"
              value={schoolForm.Tahun_Pelajaran}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Tahun_Pelajaran: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5 font-mono"
            />
          </div>
          <div>
            <label htmlFor="sch-sem" className="mb-1 block font-semibold">
              Semester Aktif
            </label>
            <select
              id="sch-sem"
              value={schoolForm.Semester}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Semester: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label htmlFor="sch-tempat" className="mb-1 block font-semibold">
              Kota/Tempat Titi Mangsa
            </label>
            <input
              id="sch-tempat"
              type="text"
              value={schoolForm.Tempat_Rapor}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Tempat_Rapor: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>
          <div>
            <label htmlFor="sch-tgl" className="mb-1 block font-semibold">
              Tanggal Titi Mangsa Rapor
            </label>
            <input
              id="sch-tgl"
              type="text"
              value={schoolForm.Tanggal_Rapor}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Tanggal_Rapor: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="sch-logo" className="mb-1 block font-semibold">
              Logo Sekolah / Logo Web (URL Gambar atau Unggah File PNG/JPG)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="sch-logo"
                type="text"
                value={schoolForm.Logo_URL}
                onChange={(e) => setSchoolForm((p) => ({ ...p, Logo_URL: e.target.value }))}
                placeholder="https://.../logo-sekolah.png"
                className="cell-blue flex-1 rounded-lg p-2.5"
              />
              <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap">
                <ImageIcon className="h-4 w-4" />
                <span>Unggah Logo</span>
                <input type="file" accept="image/*" onChange={handleSchoolLogoFile} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setSchoolForm((p) => ({ ...p, Logo_URL: '' }))}
                className="rounded-lg bg-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-300"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 md:col-span-3">
            <p className="mb-2 text-xs font-bold text-blue-900">Pengaturan Kop Surat Rapor Cetak</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label htmlFor="sch-kop1" className="mb-1 block text-xs font-semibold">
                  Baris 1 (Instansi / Kementerian)
                </label>
                <input
                  id="sch-kop1"
                  type="text"
                  value={schoolForm.Kop_Instansi}
                  onChange={(e) => setSchoolForm((p) => ({ ...p, Kop_Instansi: e.target.value }))}
                  className="cell-blue w-full rounded-lg p-2"
                />
              </div>
              <div>
                <label htmlFor="sch-kop2" className="mb-1 block text-xs font-semibold">
                  Baris 2 (Judul Utama Rapor)
                </label>
                <input
                  id="sch-kop2"
                  type="text"
                  value={schoolForm.Kop_Judul}
                  onChange={(e) => setSchoolForm((p) => ({ ...p, Kop_Judul: e.target.value }))}
                  className="cell-blue w-full rounded-lg p-2"
                />
              </div>
              <div>
                <label htmlFor="sch-kop3" className="mb-1 block text-xs font-semibold">
                  Baris 3 (Subjudul / Keterangan Kop)
                </label>
                <input
                  id="sch-kop3"
                  type="text"
                  value={schoolForm.Kop_Subjudul}
                  onChange={(e) => setSchoolForm((p) => ({ ...p, Kop_Subjudul: e.target.value }))}
                  className="cell-blue w-full rounded-lg p-2"
                />
              </div>
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="sch-alamat" className="mb-1 block font-semibold">
              Alamat Lengkap Sekolah / Asrama
            </label>
            <input
              id="sch-alamat"
              type="text"
              value={schoolForm.Alamat_Sekolah}
              onChange={(e) => setSchoolForm((p) => ({ ...p, Alamat_Sekolah: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>

          <div className="flex justify-end md:col-span-3">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-blue-800 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>Simpan Identitas &amp; Kop Rapor</span>
            </button>
          </div>
        </form>
      </div>

      {/* 2B. Matriks Hak Akses Menu */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
              <Sliders className="h-5 w-5 text-blue-700" />
              <span>Pengaturan Pembatasan Menu per Jabatan</span>
            </h2>
            <p className="text-xs text-slate-500">
              Atur menu dan kewenangan unggah pas foto siswa untuk tiap peran pengguna.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSaveSchool({ Menu_Perms_JSON: JSON.stringify(rolePerms) })}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-800 whitespace-nowrap sm:self-auto"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Simpan Hak Akses Menu</span>
          </button>
        </div>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3">Jabatan / Role</th>
                {PERM_MENUS.map((m) => (
                  <th key={m.key} className="p-3 text-center whitespace-nowrap">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {PERM_ROLES.map((r) => (
                <tr key={r.key}>
                  <td className="p-3 font-bold text-slate-800">{r.label}</td>
                  {PERM_MENUS.map((m) => {
                    const checked = (rolePerms[r.key] || []).includes(m.key);
                    return (
                      <td
                        key={m.key}
                        className={`p-3 text-center ${m.key === 'upload_foto' ? 'bg-indigo-50/60' : ''}`}
                      >
                        <input
                          type="checkbox"
                          aria-label={`${r.label} - ${m.label}`}
                          checked={checked}
                          onChange={() => togglePerm(r.key, m.key)}
                          className="h-4 w-4 cursor-pointer accent-blue-900"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2B-1. Pengaturan Skala Penilaian & Predikat (Admin) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
              <Sliders className="h-5 w-5 text-indigo-700" />
              <span>Pengaturan Skala Penilaian &amp; Ambang Predikat</span>
            </h2>
            <p className="text-xs text-slate-500">
              Sesuaikan rentang skor input bulanan (misal 1–4, 1–5, atau 1–10), skala nilai rapor,
              serta batas persentase predikat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setScaleForm(DEFAULT_SCALE_CONFIG);
                onSaveSchool({ Scale_Config_JSON: JSON.stringify(DEFAULT_SCALE_CONFIG) });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default (1–4)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (scaleForm.skorMax <= scaleForm.skorMin) {
                  onNotify('Skor input maksimal harus lebih besar dari skor minimal.', true);
                  return;
                }
                if (scaleForm.raporMax <= scaleForm.raporMin) {
                  onNotify('Nilai rapor maksimal harus lebih besar dari nilai minimal.', true);
                  return;
                }
                const [t4, t3, t2, t1] = scaleForm.tiers;
                if (!t4.label.trim() || !t3.label.trim() || !t2.label.trim() || !t1.label.trim()) {
                  onNotify('Seluruh label predikat wajib diisi.', true);
                  return;
                }
                if (!(t4.minPct > t3.minPct && t3.minPct > t2.minPct && t2.minPct > t1.minPct && t1.minPct >= 0 && t4.minPct <= 100)) {
                  onNotify('Urutan batas minimal (%) predikat harus menurun dari tingkat tertinggi ke terendah (0–100%).', true);
                  return;
                }
                onSaveSchool({ Scale_Config_JSON: JSON.stringify(scaleForm) });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white shadow hover:bg-blue-800 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Skala Penilaian</span>
            </button>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
          <div>
            <label htmlFor="sc-min" className="mb-1 block font-bold text-slate-700">
              Skor Input Minimal
            </label>
            <input
              id="sc-min"
              type="number"
              min={0}
              max={99}
              value={scaleForm.skorMin}
              onChange={(e) =>
                setScaleForm((p) => ({ ...p, skorMin: Number(e.target.value) }))
              }
              className="cell-blue w-full rounded-lg p-2 font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sc-max" className="mb-1 block font-bold text-slate-700">
              Skor Input Maksimal
            </label>
            <input
              id="sc-max"
              type="number"
              min={1}
              max={100}
              value={scaleForm.skorMax}
              onChange={(e) =>
                setScaleForm((p) => ({ ...p, skorMax: Number(e.target.value) }))
              }
              className="cell-blue w-full rounded-lg p-2 font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="rp-min" className="mb-1 block font-bold text-slate-700">
              Nilai Rapor Minimal
            </label>
            <input
              id="rp-min"
              type="number"
              min={0}
              max={99}
              value={scaleForm.raporMin}
              onChange={(e) =>
                setScaleForm((p) => ({ ...p, raporMin: Number(e.target.value) }))
              }
              className="cell-blue w-full rounded-lg p-2 font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="rp-max" className="mb-1 block font-bold text-slate-700">
              Nilai Rapor Maksimal
            </label>
            <input
              id="rp-max"
              type="number"
              min={1}
              max={1000}
              value={scaleForm.raporMax}
              onChange={(e) =>
                setScaleForm((p) => ({ ...p, raporMax: Number(e.target.value) }))
              }
              className="cell-blue w-full rounded-lg p-2 font-bold tabular-nums"
            />
          </div>
        </div>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="w-28 p-2.5 text-center">Tingkat</th>
                <th className="w-44 p-2.5">Label Predikat</th>
                <th className="w-32 p-2.5 text-center">Batas Min (%)</th>
                <th className="p-2.5">Makna Umum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {scaleForm.tiers.map((tier, idx) => (
                <tr key={tier.key}>
                  <td className="p-2.5 text-center font-bold text-blue-950 tabular-nums">
                    Tingkat {tier.key}
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      aria-label={`Label predikat tingkat ${tier.key}`}
                      value={tier.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setScaleForm((p) => {
                          const nextTiers = [...p.tiers] as ScaleConfig['tiers'];
                          nextTiers[idx] = { ...nextTiers[idx], label: val };
                          return { ...p, tiers: nextTiers };
                        });
                      }}
                      className="cell-blue w-full rounded-lg p-2 font-semibold"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      aria-label={`Batas minimal persentase tingkat ${tier.key}`}
                      value={tier.minPct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setScaleForm((p) => {
                          const nextTiers = [...p.tiers] as ScaleConfig['tiers'];
                          nextTiers[idx] = { ...nextTiers[idx], minPct: val };
                          return { ...p, tiers: nextTiers };
                        });
                      }}
                      className="cell-blue w-full rounded-lg p-2 text-center font-mono font-bold tabular-nums"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      aria-label={`Makna umum tingkat ${tier.key}`}
                      value={tier.makna}
                      onChange={(e) => {
                        const val = e.target.value;
                        setScaleForm((p) => {
                          const nextTiers = [...p.tiers] as ScaleConfig['tiers'];
                          nextTiers[idx] = { ...nextTiers[idx], makna: val };
                          return { ...p, tiers: nextTiers };
                        });
                      }}
                      className="cell-blue w-full rounded-lg p-2"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2B-2. Kelola Master Indikator Penilaian */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
              <ListChecks className="h-5 w-5 text-blue-700" />
              <span>Kelola Master Indikator Penilaian (SRMP &amp; SRMA)</span>
            </h2>
            <p className="text-xs text-slate-500">
              Tambah, edit teks/rubrik, atau ekspor &amp; impor master indikator Excel per jenjang.
            </p>
            <p className="mt-1 text-xs font-semibold text-blue-900 tabular-nums">
              Terdaftar: SRMP ({indStats.srmpAspek} Aspek · {indStats.srmpCount} Indikator) · SRMA (
              {indStats.srmaAspek} Aspek · {indStats.srmaCount} Indikator)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter jenjang master indikator"
              value={filterIndJg}
              onChange={(e) => setFilterIndJg(e.target.value as 'ALL' | Jenjang)}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-xs font-bold"
            >
              <option value="ALL">Semua Jenjang (SRMP &amp; SRMA)</option>
              <option value="SRMP">Jenjang SRMP ({indStats.srmpAspek} Aspek)</option>
              <option value="SRMA">Jenjang SRMA ({indStats.srmaAspek} Aspek)</option>
            </select>
            <label
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap"
              title="Jika dicentang, impor Excel mengganti seluruh indikator lama pada jenjang yang ada di file Excel agar jumlah aspek & nomor urut sesuai file."
            >
              <input
                type="checkbox"
                checked={replaceOnImportInd}
                onChange={(e) => setReplaceOnImportInd(e.target.checked)}
                className="h-3.5 w-3.5 accent-blue-900"
              />
              <span>Ganti per Jenjang</span>
            </label>
            <button
              type="button"
              onClick={() => downloadExcelTemplate('indikator')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Template Excel</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap">
              <FileUp className="h-3.5 w-3.5" />
              <span>Impor Excel</span>
              <input
                type="file"
                aria-label="Impor Excel Master Indikator"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => handleExcelFile(e, 'indikator')}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                exportDatabaseTableExcel(
                  'indikator',
                  { pejabat: db.pejabat, akunList: db.akunList, siswa: db.siswa, indikator: db.indikator },
                  filterIndJg
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const chosenAspek =
              indForm.Aspek.trim() ||
              aspekDefsForForm.find((a) => a.kode === indForm.Kode_Aspek)?.name ||
              `Aspek ${indForm.Kode_Aspek}`;
            const ok = onSaveIndikator(
              {
                ...indForm,
                Aspek: chosenAspek,
                No: Number(indForm.No),
                Orig_No: indOrig?.no,
                Orig_Jenjang: indOrig?.jenjang,
              },
              indEditMode
            );
            if (ok) resetIndForm({ jenjang: indForm.Jenjang, no: Number(indForm.No) });
          }}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="ind-jg" className="mb-1 block font-bold">
              Jenjang *
            </label>
            <select
              id="ind-jg"
              value={indForm.Jenjang}
              onChange={(e) => {
                const jg = e.target.value as Jenjang;
                const targetDefs = extractAspekDefs(db.indikator, jg);
                setIndForm((p) => ({
                  ...p,
                  Jenjang: jg,
                  No: indEditMode ? p.No : getNextIndikatorNo(jg),
                  Kode_Aspek: indEditMode ? p.Kode_Aspek : targetDefs[0]?.kode || '1',
                  Aspek: indEditMode ? p.Aspek : targetDefs[0]?.name || '',
                }));
              }}
              className="cell-blue w-full rounded-lg p-2 font-bold"
            >
              <option value="SRMP">SRMP</option>
              <option value="SRMA">SRMA</option>
            </select>
          </div>
          <div>
            <label htmlFor="ind-no" className="mb-1 block font-bold">
              Nomor Urut *
            </label>
            <input
              id="ind-no"
              type="number"
              min={1}
              required
              value={indForm.No}
              onChange={(e) => setIndForm((p) => ({ ...p, No: Number(e.target.value) }))}
              className="cell-blue w-full rounded-lg p-2 font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="ind-asp" className="mb-1 block font-bold">
              Aspek Penilaian ({aspekDefsForForm.length} Aspek) *
            </label>
            <select
              id="ind-asp"
              value={
                useCustomAspek ||
                !aspekDefsForForm.some((a) => a.kode === indForm.Kode_Aspek)
                  ? '__CUSTOM__'
                  : indForm.Kode_Aspek
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__CUSTOM__') {
                  setUseCustomAspek(true);
                  const nextNum = aspekDefsForForm.length + 1;
                  setIndForm((p) => ({
                    ...p,
                    Kode_Aspek: String(nextNum),
                    Aspek: p.Aspek || `${nextNum}. `,
                  }));
                } else {
                  setUseCustomAspek(false);
                  const found = aspekDefsForForm.find((a) => a.kode === val);
                  setIndForm((p) => ({
                    ...p,
                    Kode_Aspek: val,
                    Aspek: found?.name || '',
                  }));
                }
              }}
              className="cell-blue w-full rounded-lg p-2"
            >
              {aspekDefsForForm.map((a) => (
                <option key={a.kode} value={a.kode}>
                  {a.name}
                </option>
              ))}
              <option value="__CUSTOM__">+ Tambah Aspek Baru / Custom...</option>
            </select>
          </div>
          <div>
            <label htmlFor="ind-sub" className="mb-1 block font-bold">
              Sub-Aspek *
            </label>
            <input
              id="ind-sub"
              type="text"
              required
              value={indForm.Sub_Aspek}
              onChange={(e) => setIndForm((p) => ({ ...p, Sub_Aspek: e.target.value }))}
              placeholder="Misal: a. Kehadiran & Kepatuhan"
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          {(useCustomAspek || !aspekDefsForForm.some((a) => a.kode === indForm.Kode_Aspek)) && (
            <>
              <div>
                <label htmlFor="ind-kode-asp" className="mb-1 block font-bold text-indigo-900">
                  Kode Aspek Baru *
                </label>
                <input
                  id="ind-kode-asp"
                  type="text"
                  required
                  value={indForm.Kode_Aspek}
                  onChange={(e) => setIndForm((p) => ({ ...p, Kode_Aspek: e.target.value }))}
                  placeholder="Misal: 5"
                  className="cell-blue w-full rounded-lg p-2 font-mono font-bold"
                />
              </div>
              <div className="sm:col-span-1 lg:col-span-3">
                <label htmlFor="ind-nama-asp" className="mb-1 block font-bold text-indigo-900">
                  Nama Aspek Penilaian Baru *
                </label>
                <input
                  id="ind-nama-asp"
                  type="text"
                  required
                  value={indForm.Aspek}
                  onChange={(e) => setIndForm((p) => ({ ...p, Aspek: e.target.value }))}
                  placeholder="Misal: 5. Kemandirian dan Kepemimpinan"
                  className="cell-blue w-full rounded-lg p-2 font-medium"
                />
              </div>
            </>
          )}
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="ind-nama" className="mb-1 block font-bold">
              Rumusan Indikator Penilaian *
            </label>
            <input
              id="ind-nama"
              type="text"
              required
              value={indForm.Indikator}
              onChange={(e) => setIndForm((p) => ({ ...p, Indikator: e.target.value }))}
              placeholder="Tuliskan rumusan indikator..."
              className="cell-blue w-full rounded-lg p-2 font-medium"
            />
          </div>
          <div>
            <label htmlFor="ind-d4" className="mb-1 block font-bold text-emerald-800">
              Deskripsi Tingkat 4 ({activeScale.tiers[0].label})
            </label>
            <textarea
              id="ind-d4"
              rows={2}
              required
              value={indForm.Desc_4}
              onChange={(e) => setIndForm((p) => ({ ...p, Desc_4: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="ind-d3" className="mb-1 block font-bold text-blue-800">
              Deskripsi Tingkat 3 ({activeScale.tiers[1].label})
            </label>
            <textarea
              id="ind-d3"
              rows={2}
              required
              value={indForm.Desc_3}
              onChange={(e) => setIndForm((p) => ({ ...p, Desc_3: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="ind-d2" className="mb-1 block font-bold text-amber-800">
              Deskripsi Tingkat 2 ({activeScale.tiers[2].label})
            </label>
            <textarea
              id="ind-d2"
              rows={2}
              required
              value={indForm.Desc_2}
              onChange={(e) => setIndForm((p) => ({ ...p, Desc_2: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="ind-d1" className="mb-1 block font-bold text-rose-800">
              Deskripsi Tingkat 1 ({activeScale.tiers[3].label})
            </label>
            <textarea
              id="ind-d1"
              rows={2}
              required
              value={indForm.Desc_1}
              onChange={(e) => setIndForm((p) => ({ ...p, Desc_1: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1 sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={() => resetIndForm()}
              className="rounded-lg bg-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-300"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-900 px-5 py-2 font-semibold text-white hover:bg-blue-800"
            >
              {indEditMode ? 'Perbarui Indikator' : 'Simpan Indikator'}
            </button>
          </div>
        </form>

        <div className="table-wrap max-h-80 rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-blue-950 text-white">
              <tr>
                <th className="w-20 p-2.5 text-center">Jenjang / No</th>
                <th className="p-2.5">Aspek / Sub-Aspek</th>
                <th className="p-2.5">Indikator Penilaian</th>
                <th className="w-28 p-2.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredIndikator.map((ind: Indikator, idx: number) => (
                <tr key={`${ind.Jenjang}-${ind.No}-${idx}`}>
                  <td className="p-2.5 text-center font-bold tabular-nums whitespace-nowrap">
                    <span className="text-blue-900">{ind.Jenjang}</span> #{ind.No}
                  </td>
                  <td className="p-2.5">
                    <span className="font-semibold text-blue-900">{ind.Aspek}</span>
                    <br />
                    <span className="text-slate-500">{ind.Sub_Aspek}</span>
                  </td>
                  <td className="p-2.5 font-medium">{ind.Indikator}</td>
                  <td className="space-x-2 p-2.5 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setIndEditMode(true);
                        setIndOrig({ no: ind.No, jenjang: ind.Jenjang });
                        setUseCustomAspek(false);
                        setIndForm({
                          Jenjang: ind.Jenjang,
                          No: ind.No,
                          Kode_Aspek: ind.Kode_Aspek,
                          Aspek: ind.Aspek,
                          Sub_Aspek: ind.Sub_Aspek,
                          Indikator: ind.Indikator,
                          Desc_4: ind.Desc_4,
                          Desc_3: ind.Desc_3,
                          Desc_2: ind.Desc_2,
                          Desc_1: ind.Desc_1,
                        });
                      }}
                      className="font-bold text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIndikator(ind.Jenjang, ind.No)}
                      className="font-bold text-rose-600 hover:underline"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2C. Database Pejabat */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
            <UserCheck className="h-5 w-5 text-blue-700" />
            <span>Database Pimpinan &amp; Pembina Asrama</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadExcelTemplate('pejabat')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Template Excel</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
              <FileUp className="h-3.5 w-3.5" />
              <span>Impor Excel</span>
              <input
                type="file"
                aria-label="Impor Excel Pejabat Asrama"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => handleExcelFile(e, 'pejabat')}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => exportDatabaseTableExcel('pejabat', db)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSavePejabat(pjForm);
            setPjForm({
              ID: '',
              Jabatan: 'Wali Asuh SRMP',
              Nama_Lengkap: '',
              NIP: '',
              Keterangan_Tambahan: '',
            });
          }}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label htmlFor="pj-jabatan" className="mb-1 block text-xs font-bold">
              Jabatan Struktural
            </label>
            <select
              id="pj-jabatan"
              value={pjForm.Jabatan}
              onChange={(e) => setPjForm((p) => ({ ...p, Jabatan: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              <option value="Wali Asuh SRMP">Wali Asuh SRMP</option>
              <option value="Wali Asuh SRMA">Wali Asuh SRMA</option>
              <option value="Wali Asrama">Wali Asrama</option>
              <option value="Wakasek Asrama">Wakasek Asrama</option>
              <option value="Kepala Sekolah">Kepala Sekolah</option>
            </select>
          </div>
          <div>
            <label htmlFor="pj-nama" className="mb-1 block text-xs font-bold">
              Nama Lengkap &amp; Gelar
            </label>
            <input
              id="pj-nama"
              type="text"
              required
              value={pjForm.Nama_Lengkap}
              onChange={(e) => setPjForm((p) => ({ ...p, Nama_Lengkap: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="pj-nip" className="mb-1 block text-xs font-bold">
              NIP
            </label>
            <input
              id="pj-nip"
              type="text"
              value={pjForm.NIP}
              onChange={(e) => setPjForm((p) => ({ ...p, NIP: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2 font-mono"
            />
          </div>
          <div>
            <label htmlFor="pj-ket" className="mb-1 block text-xs font-bold">
              Unit / Keterangan
            </label>
            <input
              id="pj-ket"
              type="text"
              value={pjForm.Keterangan_Tambahan}
              onChange={(e) => setPjForm((p) => ({ ...p, Keterangan_Tambahan: e.target.value }))}
              placeholder="Misal: Kamar A1-A3"
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white transition hover:bg-emerald-700"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() =>
                setPjForm({
                  ID: '',
                  Jabatan: 'Wali Asuh SRMP',
                  Nama_Lengkap: '',
                  NIP: '',
                  Keterangan_Tambahan: '',
                })
              }
              className="rounded-lg bg-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-300"
            >
              Reset
            </button>
          </div>
        </form>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3">ID</th>
                <th className="p-3">Jabatan</th>
                <th className="p-3">Nama Lengkap</th>
                <th className="p-3">NIP</th>
                <th className="p-3">Unit / Keterangan</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {db.pejabat.map((p, idx) => (
                <tr key={`${p.ID}-${idx}`}>
                  <td className="p-3 font-mono text-xs text-slate-500">{p.ID}</td>
                  <td className="p-3 text-xs font-bold text-blue-900">{p.Jabatan}</td>
                  <td className="p-3 font-semibold">{p.Nama_Lengkap}</td>
                  <td className="p-3 font-mono text-xs">{p.NIP || p.NIP_NIY || '-'}</td>
                  <td className="p-3 text-slate-600">{p.Keterangan_Tambahan || '-'}</td>
                  <td className="space-x-2 p-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setPjForm({ ...p })}
                      className="text-xs font-bold text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePejabat(p.ID)}
                      className="text-xs font-bold text-rose-600 hover:underline"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2D. Manajemen Akun Login Pengguna */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
              <KeyRound className="h-5 w-5 text-blue-700" />
              <span>Manajemen Akun Login Pengguna</span>
            </h2>
            <p className="text-xs text-slate-500">
              Akun <b>Wali Asuh</b> terhubung langsung dengan anak asuhnya (SRMP atau SRMA).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadExcelTemplate('akun')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Template Excel</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
              <FileUp className="h-3.5 w-3.5" />
              <span>Impor Excel</span>
              <input
                type="file"
                aria-label="Impor Excel Akun Pengguna"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => handleExcelFile(e, 'akun')}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => exportDatabaseTableExcel('akun', db)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const pj = db.pejabat.find((p) => p.ID === akunForm.ID_Pejabat);
            onSaveAkun({
              ...akunForm,
              Nama_Tampilan: pj ? pj.Nama_Lengkap : akunForm.Username,
            });
            setAkunForm({
              Username: '',
              Password: '',
              Role: 'WALI_ASUH',
              ID_Pejabat: db.pejabat[0]?.ID || '',
              Nama_Tampilan: '',
              Status: 'Aktif',
            });
          }}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-6"
        >
          <div>
            <label htmlFor="ak-user" className="mb-1 block text-xs font-bold">
              Username *
            </label>
            <input
              id="ak-user"
              type="text"
              required
              value={akunForm.Username}
              onChange={(e) => setAkunForm((p) => ({ ...p, Username: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="ak-pass" className="mb-1 block text-xs font-bold">
              Password *
            </label>
            <input
              id="ak-pass"
              type="text"
              required
              value={akunForm.Password}
              onChange={(e) => setAkunForm((p) => ({ ...p, Password: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="ak-role" className="mb-1 block text-xs font-bold">
              Hak Akses (Role)
            </label>
            <select
              id="ak-role"
              value={akunForm.Role}
              onChange={(e) => setAkunForm((p) => ({ ...p, Role: e.target.value as Role }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              <option value="WALI_ASUH">Wali Asuh (SRMP / SRMA)</option>
              <option value="WALI_ASRAMA">Wali Asrama (Verifikator)</option>
              <option value="WAKASEK">Wakasek Asrama (Persetujuan 1)</option>
              <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
              <option value="ADMIN">Admin Asrama (Penuh)</option>
            </select>
          </div>
          <div>
            <label htmlFor="ak-pj" className="mb-1 block text-xs font-bold">
              Tautkan Profil Pejabat
            </label>
            <select
              id="ak-pj"
              value={akunForm.ID_Pejabat}
              onChange={(e) => setAkunForm((p) => ({ ...p, ID_Pejabat: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              {db.pejabat.map((p, idx) => (
                <option key={`${p.ID}-${idx}`} value={p.ID}>
                  {p.Nama_Lengkap} ({p.Jabatan})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ak-st" className="mb-1 block text-xs font-bold">
              Status
            </label>
            <select
              id="ak-st"
              value={akunForm.Status}
              onChange={(e) => setAkunForm((p) => ({ ...p, Status: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              <option value="Aktif">Aktif</option>
              <option value="Non-Aktif">Non-Aktif</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-900 px-3 py-2 font-semibold text-white hover:bg-blue-800"
            >
              Simpan Akun
            </button>
            <button
              type="button"
              onClick={() =>
                setAkunForm({
                  Username: '',
                  Password: '',
                  Role: 'WALI_ASUH',
                  ID_Pejabat: db.pejabat[0]?.ID || '',
                  Nama_Tampilan: '',
                  Status: 'Aktif',
                })
              }
              className="rounded-lg bg-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-300"
            >
              Reset
            </button>
          </div>
        </form>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3">Username</th>
                <th className="p-3">Password</th>
                <th className="p-3">Role</th>
                <th className="p-3">Nama Pejabat Tertaut</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {db.akunList.map((a, idx) => (
                <tr key={`${a.Username}-${idx}`}>
                  <td className="p-3 font-mono font-semibold">{a.Username}</td>
                  <td className="p-3 font-mono text-xs">{a.Password}</td>
                  <td className="p-3 text-xs font-bold text-indigo-900">{a.Role}</td>
                  <td className="p-3">{a.Nama_Tampilan || pjMap.get(a.ID_Pejabat) || '-'}</td>
                  <td className="p-3">{a.Status}</td>
                  <td className="space-x-2 p-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setAkunForm({ ...a })}
                      className="text-xs font-bold text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                    {a.Username !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => onDeleteAkun(a.Username)}
                        className="text-xs font-bold text-rose-600 hover:underline"
                      >
                        Hapus
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2E. Database Peserta Didik */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
            <Users className="h-5 w-5 text-blue-700" />
            <span>Database Peserta Didik Asrama (SRMP &amp; SRMA)</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSeedSampleStudents}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Muat Sampel Siswa</span>
            </button>
            <button
              type="button"
              onClick={() => downloadExcelTemplate('siswa')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Template Excel</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
              <FileUp className="h-3.5 w-3.5" />
              <span>Impor Excel</span>
              <input
                type="file"
                aria-label="Impor Excel Peserta Didik"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => handleExcelFile(e, 'siswa')}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => exportDatabaseTableExcel('siswa', db)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const ok = onSaveSiswa(siswaForm, siswaEditMode);
            if (ok) resetSiswaForm();
          }}
          className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="sw-jg" className="mb-1 block text-xs font-bold">
              Jenjang Pendidikan *
            </label>
            <select
              id="sw-jg"
              value={siswaForm.Jenjang}
              onChange={(e) => {
                const jg = e.target.value as Jenjang;
                setSiswaForm((p) => ({ ...p, Jenjang: jg }));
              }}
              className="cell-blue w-full rounded-lg p-2 font-bold text-blue-950"
            >
              <option value="SRMP">SRMP (Menengah Pertama)</option>
              <option value="SRMA">SRMA (Menengah Atas)</option>
            </select>
          </div>
          <div>
            <label htmlFor="sw-nis" className="mb-1 block text-xs font-bold">
              NIS *
            </label>
            <input
              id="sw-nis"
              type="text"
              required
              readOnly={siswaEditMode}
              value={siswaForm.NIS}
              onChange={(e) => setSiswaForm((p) => ({ ...p, NIS: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2 font-mono"
            />
          </div>
          <div>
            <label htmlFor="sw-nisn" className="mb-1 block text-xs font-bold">
              NISN
            </label>
            <input
              id="sw-nisn"
              type="text"
              value={siswaForm.NISN}
              onChange={(e) => setSiswaForm((p) => ({ ...p, NISN: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2 font-mono"
            />
          </div>
          <div>
            <label htmlFor="sw-nik" className="mb-1 block text-xs font-bold">
              NIK
            </label>
            <input
              id="sw-nik"
              type="text"
              value={siswaForm.NIK}
              onChange={(e) => setSiswaForm((p) => ({ ...p, NIK: e.target.value }))}
              placeholder="16 digit NIK"
              className="cell-blue w-full rounded-lg p-2 font-mono"
            />
          </div>
          <div>
            <label htmlFor="sw-nama" className="mb-1 block text-xs font-bold">
              Nama Lengkap Peserta Didik *
            </label>
            <input
              id="sw-nama"
              type="text"
              required
              value={siswaForm.Nama_Siswa}
              onChange={(e) => setSiswaForm((p) => ({ ...p, Nama_Siswa: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="sw-ttl" className="mb-1 block text-xs font-bold">
              Tempat, Tanggal Lahir
            </label>
            <input
              id="sw-ttl"
              type="text"
              value={siswaForm.TTL}
              onChange={(e) => setSiswaForm((p) => ({ ...p, TTL: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="sw-jk" className="mb-1 block text-xs font-bold">
              Jenis Kelamin
            </label>
            <select
              id="sw-jk"
              value={siswaForm.JK}
              onChange={(e) => setSiswaForm((p) => ({ ...p, JK: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              <option value="Laki-laki">Laki-laki</option>
              <option value="Perempuan">Perempuan</option>
            </select>
          </div>
          <div>
            <label htmlFor="sw-agama" className="mb-1 block text-xs font-bold">
              Agama
            </label>
            <input
              id="sw-agama"
              type="text"
              value={siswaForm.Agama}
              onChange={(e) => setSiswaForm((p) => ({ ...p, Agama: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <span className="mb-1 block text-xs font-bold">Kelas &amp; Kamar</span>
            <div className="flex gap-2">
              <input
                aria-label="Kelas siswa"
                type="text"
                value={siswaForm.Kelas}
                onChange={(e) => setSiswaForm((p) => ({ ...p, Kelas: e.target.value }))}
                placeholder="Kelas"
                className="cell-blue w-1/2 rounded-lg p-2"
              />
              <input
                aria-label="Kamar siswa"
                type="text"
                value={siswaForm.Kamar}
                onChange={(e) => setSiswaForm((p) => ({ ...p, Kamar: e.target.value }))}
                placeholder="Kamar"
                className="cell-blue w-1/2 rounded-lg p-2"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sw-ortu" className="mb-1 block text-xs font-bold">
              Nama Orang Tua / Wali
            </label>
            <input
              id="sw-ortu"
              type="text"
              value={siswaForm.Nama_Ortu}
              onChange={(e) => setSiswaForm((p) => ({ ...p, Nama_Ortu: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div>
            <label htmlFor="sw-wa" className="mb-1 block text-xs font-bold">
              Wali Asuh (Sesuai Jenjang)
            </label>
            <select
              id="sw-wa"
              value={siswaForm.ID_Wali_Asuh}
              onChange={(e) => setSiswaForm((p) => ({ ...p, ID_Wali_Asuh: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              {waliAsuhForForm.map((p, idx) => (
                <option key={`${p.ID}-${idx}`} value={p.ID}>
                  {p.Nama_Lengkap} ({p.Jabatan})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sw-was" className="mb-1 block text-xs font-bold">
              Wali Asrama
            </label>
            <select
              id="sw-was"
              value={siswaForm.ID_Wali_Asrama}
              onChange={(e) => setSiswaForm((p) => ({ ...p, ID_Wali_Asrama: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            >
              {waliAsramaList.map((p, idx) => (
                <option key={`${p.ID}-${idx}`} value={p.ID}>
                  {p.Nama_Lengkap}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="sw-alamat" className="mb-1 block text-xs font-bold">
              Alamat
            </label>
            <input
              id="sw-alamat"
              type="text"
              value={siswaForm.Alamat}
              onChange={(e) => setSiswaForm((p) => ({ ...p, Alamat: e.target.value }))}
              className="cell-blue w-full rounded-lg p-2"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="sw-foto" className="mb-1 block text-xs font-bold">
              Pas Foto Peserta Didik 3x4 (URL atau Unggah Foto)
            </label>
            <div className="flex flex-col items-center gap-2 sm:flex-row">
              <input
                id="sw-foto"
                type="text"
                value={siswaForm.Foto_URL || ''}
                onChange={(e) => setSiswaForm((p) => ({ ...p, Foto_URL: e.target.value }))}
                placeholder="https://... atau klik Unggah Foto Siswa"
                className="cell-blue w-full flex-1 rounded-lg p-2"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                <span>Unggah Foto Siswa</span>
                <input type="file" accept="image/*" onChange={handleSiswaFormPhoto} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={resetSiswaForm}
              className="rounded-xl bg-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-300"
            >
              Reset Form
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-900 px-5 py-2 font-semibold text-white hover:bg-blue-800"
            >
              {siswaEditMode ? 'Perbarui Data Siswa' : 'Simpan Data Siswa'}
            </button>
          </div>
        </form>

        <div className="mb-3 flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Search className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                aria-label="Cari peserta didik di database"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Ketik kata kunci pencarian peserta didik..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-blue-800 sm:text-sm"
              />
            </div>
            <select
              aria-label="Mode pencarian siswa"
              value={searchMode}
              onChange={(e) =>
                setSearchMode(e.target.value as 'ALL' | 'NAMA' | 'NIS' | 'KELAS_KAMAR' | 'PEMBINA')
              }
              className="rounded-lg border border-slate-300 bg-white p-2 text-xs font-bold text-slate-700"
            >
              <option value="ALL">Mode: Semua Kolom</option>
              <option value="NAMA">Mode: Nama Siswa</option>
              <option value="NIS">Mode: NIS / NISN / NIK</option>
              <option value="KELAS_KAMAR">Mode: Kelas / Kamar</option>
              <option value="PEMBINA">Mode: Wali Asuh / Asrama</option>
            </select>
            <select
              aria-label="Filter jenjang database siswa"
              value={filterSiswaJg}
              onChange={(e) => setFilterSiswaJg(e.target.value as 'ALL' | Jenjang)}
              className="rounded-lg border border-slate-300 bg-white p-2 text-xs font-bold text-blue-950"
            >
              <option value="ALL">Jenjang: Semua</option>
              <option value="SRMP">Jenjang: SRMP</option>
              <option value="SRMA">Jenjang: SRMA</option>
            </select>
          </div>
          <span className="text-xs font-bold text-slate-600 tabular-nums whitespace-nowrap">
            Menampilkan {filteredStudents.length} dari {db.siswa.length} siswa
          </span>
        </div>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3 text-center">Foto</th>
                <th className="p-3">Jenjang</th>
                <th className="p-3">NIS / NISN / NIK</th>
                <th className="p-3">Nama Peserta Didik</th>
                <th className="p-3">Kelas / Kamar</th>
                <th className="p-3">Wali Asuh</th>
                <th className="p-3">Wali Asrama</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStudents.length > 0 ? (
                filteredStudents.map((s, idx) => (
                  <tr key={`${s.NIS}-${idx}`}>
                    <td className="p-2 text-center">
                      {s.Foto_URL ? (
                        <img
                          src={s.Foto_URL}
                          alt={s.Nama_Siswa}
                          referrerPolicy="no-referrer"
                          className="mx-auto h-11 w-9 rounded border border-slate-300 object-cover"
                        />
                      ) : (
                        <div className="mx-auto flex h-11 w-9 items-center justify-center rounded border border-slate-300 bg-slate-100 text-xs text-slate-400">
                          3x4
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-xs font-bold text-blue-900">{s.Jenjang}</td>
                    <td className="p-3 font-mono text-xs tabular-nums">
                      <b>{s.NIS}</b>
                      <br />
                      <span className="text-slate-500">NISN: {s.NISN || '-'}</span>
                      <br />
                      <span className="text-slate-500">NIK: {s.NIK || '-'}</span>
                    </td>
                    <td className="p-3 font-bold text-slate-900">{s.Nama_Siswa}</td>
                    <td className="p-3">
                      {s.Kelas} / {s.Kamar}
                    </td>
                    <td className="p-3 text-xs">{pjMap.get(s.ID_Wali_Asuh) || '-'}</td>
                    <td className="p-3 text-xs">{pjMap.get(s.ID_Wali_Asrama) || '-'}</td>
                    <td className="space-x-2 p-3 text-center whitespace-nowrap">
                      {allowUploadPhoto && (
                        <label className="cursor-pointer text-xs font-bold text-indigo-600 hover:underline">
                          Foto
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleDirectPhoto(e, s.NIS)}
                            className="hidden"
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSiswaEditMode(true);
                          setSiswaForm({ ...s });
                        }}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSiswa(s.NIS)}
                        className="text-xs font-bold text-rose-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400">
                    Tidak ada data peserta didik yang sesuai dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
