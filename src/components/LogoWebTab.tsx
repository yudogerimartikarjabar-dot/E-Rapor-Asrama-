import React, { useEffect, useState } from 'react';
import { Building2, Image as ImageIcon, RotateCcw, Save, Upload } from 'lucide-react';
import type { SchoolIdentity } from '../types/erapor';
import { compressImageFile } from '../utils/exports';

interface LogoWebTabProps {
  school: SchoolIdentity;
  onSaveBrand: (patch: Partial<SchoolIdentity>) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const LogoWebTab: React.FC<LogoWebTabProps> = ({ school, onSaveBrand, onNotify }) => {
  const [judul, setJudul] = useState(
    school.Judul_Web || 'E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung'
  );
  const [subjudul, setSubjudul] = useState(
    school.Subjudul_Web || 'SRMP & SRMA · Permensos No. 9 Th. 2026'
  );
  const [logoUrl, setLogoUrl] = useState(school.Logo_URL || '');

  useEffect(() => {
    setJudul(school.Judul_Web || 'E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung');
    setSubjudul(school.Subjudul_Web || 'SRMP & SRMA · Permensos No. 9 Th. 2026');
    setLogoUrl(school.Logo_URL || '');
  }, [school.Judul_Web, school.Subjudul_Web, school.Logo_URL]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 220, 220, 'image/png');
      setLogoUrl(dataUrl);
      onNotify('File logo siap. Klik "Simpan Foto / Logo Web" untuk menyimpan.');
    } catch {
      onNotify('Gagal membaca file gambar logo.', true);
    }
  };

  return (
    <section className="space-y-6">
      <div className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 border-b border-slate-200 pb-4">
          <p className="text-xs font-semibold text-indigo-800">Pengaturan Tampilan &amp; Branding</p>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-bold text-blue-950 sm:text-xl">
            <ImageIcon className="h-5 w-5 text-blue-700" />
            <span>Ubah Foto / Logo Web &amp; Judul Aplikasi</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Logo ini akan ditampilkan pada halaman Login, Header Navigasi Sidebar, serta Kop Surat
            Rapor cetak.
          </p>
        </div>

        <div className="mb-6 grid grid-cols-1 items-center gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 md:grid-cols-3">
          <div className="flex flex-col items-center justify-center">
            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-blue-300 bg-white">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Preview Logo Web"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain p-2"
                />
              ) : (
                <Building2 className="h-10 w-10 text-blue-900" />
              )}
            </div>
            <span className="mt-2 text-xs font-semibold text-slate-500">Pratinjau Logo Aktif</span>
          </div>

          <div className="space-y-3 text-sm md:col-span-2">
            <div>
              <label htmlFor="brand-judul" className="mb-1 block text-xs font-bold text-slate-600">
                Judul Aplikasi Web
              </label>
              <input
                id="brand-judul"
                type="text"
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                className="cell-blue w-full rounded-xl p-2.5 font-semibold"
              />
            </div>
            <div>
              <label
                htmlFor="brand-subjudul"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Subjudul Web
              </label>
              <input
                id="brand-subjudul"
                type="text"
                value={subjudul}
                onChange={(e) => setSubjudul(e.target.value)}
                className="cell-blue w-full rounded-xl p-2.5"
              />
            </div>
            <div>
              <label htmlFor="brand-logo" className="mb-1 block text-xs font-bold text-slate-600">
                URL Gambar Logo atau Unggah dari Perangkat
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="brand-logo"
                  type="text"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://.../logo.png"
                  className="cell-blue flex-1 rounded-xl p-2.5"
                />
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-800 whitespace-nowrap">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Pilih File Logo</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setLogoUrl('')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Hapus Logo (Default Ikon)</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onSaveBrand({
                Judul_Web: judul,
                Subjudul_Web: subjudul,
                Logo_URL: logoUrl,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-5 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-800 sm:text-sm"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Foto / Logo Web</span>
          </button>
        </div>
      </div>
    </section>
  );
};
