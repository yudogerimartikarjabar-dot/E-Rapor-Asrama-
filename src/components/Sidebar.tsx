import React from 'react';
import {
  Award,
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Table2,
  UsersRound,
} from 'lucide-react';
import type { SchoolIdentity, SessionUser, TabKey } from '../types/erapor';

interface SidebarProps {
  user: SessionUser;
  school: SchoolIdentity;
  activeTab: TabKey;
  allowedTabs: TabKey[];
  onSelectTab: (tab: TabKey) => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'dashboard', label: 'Dashboard & Histori', icon: LayoutDashboard },
  { key: 'petunjuk', label: '1. Petunjuk & Rubrik', icon: BookOpen },
  { key: 'database', label: '2. Database & Hak Akses', icon: UsersRound },
  { key: 'harian', label: '3. Catatan Harian', icon: ClipboardList },
  { key: 'bulanan', label: '4. Input Skor Bulanan', icon: Table2 },
  { key: 'status_ajuan', label: 'Status Ajuan Nilai', icon: FileCheck2 },
  { key: 'verifikasi', label: '5. Verifikasi & Persetujuan', icon: ClipboardCheck },
  { key: 'rekap_kepsek', label: '6. Rekap & Peringkat', icon: Award },
  { key: 'rapor', label: '7. Cetak & Unduh Rapor', icon: FileText },
  { key: 'logo_web', label: '8. Ubah Foto / Logo Web', icon: ImageIcon },
  { key: 'supabase', label: '9. Konfigurasi Supabase', icon: Database },
];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrator Asrama',
  WALI_ASUH: 'Wali Asuh',
  WALI_ASRAMA: 'Wali Asrama',
  WAKASEK: 'Wakasek Asrama',
  KEPALA_SEKOLAH: 'Kepala Sekolah',
};

const SCOPE_LABELS: Record<string, string> = {
  ADMIN: 'Akses penuh seluruh data SRMP & SRMA, pengaturan indikator, serta manajemen akun.',
  WALI_ASUH: 'Akses penuh penilaian seluruh peserta didik SRMP & SRMA (Catatan Harian, Input Skor Bulanan, dan Cetak Rapor).',
  WALI_ASRAMA: 'Mengisi & mengedit penilaian, serta memverifikasi rapor keasramaan.',
  WAKASEK: 'Mengisi/mengedit penilaian, memberikan Persetujuan 1, dan memantau rekapitulasi.',
  KEPALA_SEKOLAH: 'Memantau ringkasan eksekutif, peringkat, dan pengesahan rapor seluruh jenjang.',
};

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  school,
  activeTab,
  allowedTabs,
  onSelectTab,
  onLogout,
}) => {
  const visibleItems = NAV_ITEMS.filter((item) => allowedTabs.includes(item.key));

  return (
    <aside className="no-print flex w-full shrink-0 flex-col justify-between border-b border-slate-200 bg-white lg:static lg:w-72 lg:border-r lg:border-b-0">
      <div>
        <div className="bg-gradient-to-r from-blue-950 to-blue-900 p-3 text-white lg:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-400/30 bg-white/10 text-sky-200 lg:h-10 lg:w-10">
                {school.Logo_URL ? (
                  <img
                    src={school.Logo_URL}
                    alt="Logo Sekolah"
                    referrerPolicy="no-referrer"
                    className="h-full w-full bg-white object-contain p-0.5"
                  />
                ) : (
                  <Building2 className="h-4 w-4 lg:h-5 lg:w-5" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xs font-bold leading-snug lg:line-clamp-2 lg:whitespace-normal lg:text-sm">
                  {school.Judul_Web || 'E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung'}
                </h1>
                <p className="truncate text-[11px] text-sky-200 lg:hidden">
                  {user.Nama_Tampilan || user.Username} · {ROLE_LABELS[user.Role] || user.Role}
                </p>
                <p className="hidden truncate text-[11px] text-sky-200 lg:block">
                  {school.Subjudul_Web || 'SRMP & SRMA · Permensos No. 9 Th. 2026'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 lg:hidden whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>

          <div className="mt-3 hidden items-center justify-between gap-2 border-t border-blue-800/80 pt-2.5 text-xs lg:flex">
            <div className="min-w-0">
              <p className="truncate font-bold text-white">{user.Nama_Tampilan || user.Username}</p>
              <p className="mt-0.5 truncate text-[11px] text-sky-200">
                {ROLE_LABELS[user.Role] || user.Role}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar atau ganti akun"
              title="Keluar / Ganti Akun"
              className="shrink-0 rounded-lg p-2 text-sky-200 transition hover:bg-blue-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama aplikasi"
          className="no-scrollbar flex gap-1.5 overflow-x-auto bg-white p-2 lg:block lg:space-y-1.5 lg:p-3"
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`flex w-auto shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition whitespace-nowrap lg:w-full lg:gap-2.5 lg:px-4 lg:py-3 lg:text-sm ${
                  isActive
                    ? 'bg-blue-900 text-white shadow-md shadow-blue-900/20'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="m-3 hidden space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 lg:block">
        <p className="flex items-center gap-1.5 font-bold text-slate-800">
          <ShieldCheck className="h-4 w-4 text-blue-700" />
          <span>Hak Akses & Jenjang</span>
        </p>
        <p className="leading-relaxed">{SCOPE_LABELS[user.Role] || 'Akses sesuai kewenangan akun.'}</p>
      </div>
    </aside>
  );
};
