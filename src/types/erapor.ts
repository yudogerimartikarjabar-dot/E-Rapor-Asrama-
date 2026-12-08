export type Role = 'ADMIN' | 'WALI_ASUH' | 'WALI_ASRAMA' | 'WAKASEK' | 'KEPALA_SEKOLAH';

export type Jenjang = 'SRMP' | 'SRMA';

export type WorkflowStatus =
  | 'DRAFT_INPUT'
  | 'SUBMITTED_WALI_ASUH'
  | 'VERIFIED_WALI_ASRAMA'
  | 'APPROVED_WAKASEK'
  | 'RETURNED_REVISION';

export type TabKey =
  | 'dashboard'
  | 'petunjuk'
  | 'database'
  | 'harian'
  | 'bulanan'
  | 'status_ajuan'
  | 'verifikasi'
  | 'rekap_kepsek'
  | 'rapor'
  | 'logo_web'
  | 'supabase';

export type PermissionKey = TabKey | 'upload_foto';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  autoSync: boolean;
  lastSyncAt?: string;
}

export type RolePermissionsMap = Record<Exclude<Role, 'ADMIN'>, PermissionKey[]>;

export interface PredikatTier {
  key: '4' | '3' | '2' | '1';
  label: string;
  minPct: number;
  makna: string;
}

export interface ScaleConfig {
  skorMin: number;
  skorMax: number;
  raporMin: number;
  raporMax: number;
  tiers: [PredikatTier, PredikatTier, PredikatTier, PredikatTier];
}

export interface SchoolIdentity {
  Judul_Web: string;
  Subjudul_Web: string;
  Nama_Sekolah: string;
  NPSN: string;
  Alamat_Sekolah: string;
  Tahun_Pelajaran: string;
  Semester: 'Ganjil' | 'Genap' | string;
  Tempat_Rapor: string;
  Tanggal_Rapor: string;
  Logo_URL: string;
  Kop_Instansi: string;
  Kop_Judul: string;
  Kop_Subjudul: string;
  Menu_Perms_JSON: string;
  Scale_Config_JSON?: string;
}

export interface Pejabat {
  ID: string;
  Jabatan: string;
  Nama_Lengkap: string;
  NIP: string;
  NIP_NIY?: string;
  Keterangan_Tambahan: string;
}

export interface AkunPengguna {
  Username: string;
  Password: string;
  Role: Role;
  ID_Pejabat: string;
  Nama_Tampilan: string;
  Status: 'Aktif' | 'Non-Aktif' | string;
}

export interface SessionUser {
  Username: string;
  Role: Role;
  ID_Pejabat: string;
  Nama_Tampilan: string;
}

export interface Siswa {
  NIS: string;
  NISN: string;
  NIK: string;
  Nama_Siswa: string;
  TTL: string;
  JK: 'Laki-laki' | 'Perempuan' | string;
  Agama: string;
  Kelas: string;
  Kamar: string;
  Alamat: string;
  Nama_Ortu: string;
  ID_Wali_Asuh: string;
  ID_Wali_Asrama: string;
  Jenjang: Jenjang;
  Foto_URL?: string;
}

export interface Indikator {
  Jenjang: Jenjang;
  No: number;
  Kode_Aspek: string;
  Aspek: string;
  Sub_Aspek: string;
  Indikator: string;
  Desc_1: string;
  Desc_2: string;
  Desc_3: string;
  Desc_4: string;
}

export interface CatatanHarian {
  ID_Log: string;
  Tanggal: string;
  NIS: string;
  Kode_Indikator: string;
  Catatan_Observasi: string;
  Tindak_Lanjut: string;
  Pencatat: string;
}

export interface MonthlyScoreEntry {
  No: number;
  Bln1: string;
  Bln2: string;
  Bln3: string;
  Bln4: string;
  Bln5: string;
  Bln6: string;
  Rata_Rata?: string;
  Nilai_Rapor?: number;
  Predikat?: string;
  Deskripsi?: string;
}

export interface CatatanRaporWorkflow {
  catatanWali: string;
  catatanWaliAsuh: string;
  statusWorkflow: WorkflowStatus;
  verifiedBy: string;
  approvedBy: string;
}

export interface RekapIndikatorDetail {
  nilai: number;
  skor1to4: number;
  deskripsi: string;
}

export interface RekapSiswaItem {
  Jenjang: Jenjang;
  NIS: string;
  NISN: string;
  NIK: string;
  Nama_Siswa: string;
  Kelas: string;
  Kamar: string;
  Wali_Asuh: string;
  Wali_Asrama: string;
  Indikator_Terisi: number;
  Total_Indikator_Jenjang: number;
  Skor_Total: number;
  Skor_Maksimal: number;
  Persentase: number;
  Predikat: string;
  Aspek_Pcts: Record<string, number>;
  Aspek1_Pct: number;
  Aspek2_Pct: number;
  Aspek3_Pct: number;
  Aspek4_Pct: number;
  Indikator_Detail: Record<number, RekapIndikatorDetail>;
  Status_Workflow: WorkflowStatus;
  Verified_By: string;
  Approved_By: string;
  Peringkat: number | string;
}

export interface SemesterHistoryItem {
  semester: string;
  indikatorTerisi: number;
  totalIndikator: number;
  nilaiAkhir100: number;
  predikat: string;
  aspek1: number;
  aspek2: number;
  aspek3: number;
  aspek4: number;
  aspekScores: Record<string, number>;
  statusWorkflow: WorkflowStatus;
  catatanWali: string;
  catatanWaliAsuh: string;
  scoresMap: Record<number, MonthlyScoreEntry>;
}

export interface EraporDatabase {
  school: SchoolIdentity;
  pejabat: Pejabat[];
  akunList: AkunPengguna[];
  siswa: Siswa[];
  indikator: Indikator[];
  catatanHarian: CatatanHarian[];
  scores: Record<string, Record<string, Record<number, MonthlyScoreEntry>>>;
  catatanRapor: Record<string, Record<string, CatatanRaporWorkflow>>;
}
