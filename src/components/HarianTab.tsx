import React, { useMemo, useState } from 'react';
import { ClipboardList, Plus, Trash2 } from 'lucide-react';
import type { CatatanHarian, Indikator, Jenjang, SessionUser, Siswa } from '../types/erapor';

interface HarianTabProps {
  currentUser: SessionUser;
  visibleStudents: Siswa[];
  indikatorList: Indikator[];
  catatanHarian: CatatanHarian[];
  onSaveCatatan: (item: Omit<CatatanHarian, 'ID_Log'>) => void;
  onDeleteCatatan: (idLog: string) => void;
}

export const HarianTab: React.FC<HarianTabProps> = ({
  currentUser,
  visibleStudents,
  indikatorList,
  catatanHarian,
  onSaveCatatan,
  onDeleteCatatan,
}) => {
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().split('T')[0]);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedNis, setSelectedNis] = useState(visibleStudents[0]?.NIS || '');
  const [kodeIndikator, setKodeIndikator] = useState('');
  const [catatanObservasi, setCatatanObservasi] = useState('');
  const [tindakLanjut, setTindakLanjut] = useState('');
  const [filterJenjang, setFilterJenjang] = useState<'ALL' | Jenjang>('ALL');

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return visibleStudents;
    return visibleStudents.filter((s) =>
      `${s.Nama_Siswa} ${s.NIS} ${s.Kelas} ${s.Kamar} ${s.Jenjang}`.toLowerCase().includes(q)
    );
  }, [visibleStudents, studentSearch]);

  const activeStudent = useMemo(
    () =>
      filteredStudents.find((s) => s.NIS === selectedNis) ||
      filteredStudents[0] ||
      visibleStudents[0] ||
      null,
    [filteredStudents, selectedNis, visibleStudents]
  );

  const activeJenjang: Jenjang = activeStudent?.Jenjang || 'SRMP';

  const indikatorOptions = useMemo(
    () =>
      indikatorList
        .filter((i) => i.Jenjang === activeJenjang)
        .sort((a, b) => Number(a.No) - Number(b.No)),
    [indikatorList, activeJenjang]
  );

  const effectiveKodeIndikator = useMemo(() => {
    if (kodeIndikator && indikatorOptions.some((i) => `${i.No}. ${i.Indikator}` === kodeIndikator)) {
      return kodeIndikator;
    }
    const first = indikatorOptions[0];
    return first ? `${first.No}. ${first.Indikator}` : '';
  }, [kodeIndikator, indikatorOptions]);

  const studentMap = useMemo(() => {
    const m = new Map<string, Siswa>();
    visibleStudents.forEach((s) => m.set(s.NIS, s));
    return m;
  }, [visibleStudents]);

  const filteredLogs = useMemo(() => {
    return [...catatanHarian]
      .reverse()
      .filter((c) => {
        if (filterJenjang === 'ALL') return true;
        const sw = studentMap.get(c.NIS);
        return (sw?.Jenjang || 'SRMP') === filterJenjang;
      });
  }, [catatanHarian, filterJenjang, studentMap]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    onSaveCatatan({
      Tanggal: tanggal,
      NIS: activeStudent.NIS,
      Kode_Indikator: effectiveKodeIndikator,
      Catatan_Observasi: catatanObservasi.trim(),
      Tindak_Lanjut: tindakLanjut.trim(),
      Pencatat: currentUser.Nama_Tampilan || currentUser.Username,
    });
    setCatatanObservasi('');
    setTindakLanjut('');
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950 sm:text-xl">
              <ClipboardList className="h-5 w-5 text-blue-700" />
              <span>Catatan Observasi Harian Keasramaan</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Pencatatan perilaku harian peserta didik SRMP &amp; SRMA oleh Wali Asuh, Wali Asrama,
              maupun Wakasek.
            </p>
          </div>
          <span className="self-start text-xs font-bold text-indigo-800">
            Jenjang aktif: {activeJenjang}
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mb-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label htmlFor="h-tgl" className="mb-1 block text-xs font-bold">
              Tanggal Observasi *
            </label>
            <input
              id="h-tgl"
              type="date"
              required
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="cell-blue w-full rounded-lg p-2.5 font-mono"
            />
          </div>

          <div>
            <label htmlFor="h-siswa" className="mb-1 block text-xs font-bold">
              Peserta Didik *
            </label>
            <input
              type="text"
              aria-label="Cari anak asuh untuk catatan harian"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Cari nama / NIS / kelas anak..."
              className="mb-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-800"
            />
            <select
              id="h-siswa"
              required
              value={activeStudent?.NIS || ''}
              onChange={(e) => setSelectedNis(e.target.value)}
              className="cell-blue w-full rounded-lg p-2.5 font-semibold"
            >
              {filteredStudents.length > 0 ? (
                filteredStudents.map((s, idx) => (
                  <option key={`${s.NIS}-${idx}`} value={s.NIS}>
                    [{s.Jenjang}] {s.Nama_Siswa} ({s.Kelas} - {s.Kamar})
                  </option>
                ))
              ) : (
                <option value="">-- Tidak ditemukan --</option>
              )}
            </select>
          </div>

          <div>
            <label htmlFor="h-pencatat" className="mb-1 block text-xs font-bold">
              Pencatat / Pembina
            </label>
            <input
              id="h-pencatat"
              type="text"
              readOnly
              value={currentUser.Nama_Tampilan || currentUser.Username}
              className="cell-blue w-full rounded-lg bg-slate-100 p-2.5"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label htmlFor="h-ind" className="mb-1 block text-xs font-bold">
              Indikator Terkait (Sesuai Jenjang Siswa) *
            </label>
            <select
              id="h-ind"
              required
              value={effectiveKodeIndikator}
              onChange={(e) => setKodeIndikator(e.target.value)}
              className="cell-blue w-full rounded-lg p-2.5"
            >
              {indikatorOptions.map((i, idx) => {
                const label = `${i.No}. ${i.Indikator}`;
                return (
                  <option key={`${i.Jenjang}-${i.No}-${idx}`} value={label}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="h-cat" className="mb-1 block text-xs font-bold">
              Catatan Observasi Perilaku *
            </label>
            <textarea
              id="h-cat"
              rows={2}
              required
              value={catatanObservasi}
              onChange={(e) => setCatatanObservasi(e.target.value)}
              placeholder="Tuliskan kejadian atau perilaku yang teramati..."
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>

          <div>
            <label htmlFor="h-tl" className="mb-1 block text-xs font-bold">
              Tindak Lanjut / Pembinaan
            </label>
            <textarea
              id="h-tl"
              rows={2}
              value={tindakLanjut}
              onChange={(e) => setTindakLanjut(e.target.value)}
              placeholder="Arahan/apresiasi yang diberikan..."
              className="cell-blue w-full rounded-lg p-2.5"
            />
          </div>

          <div className="flex justify-end sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={!activeStudent}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-5 py-2.5 text-xs font-semibold text-white shadow transition hover:bg-blue-800 disabled:opacity-50 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Simpan Catatan Harian</span>
            </button>
          </div>
        </form>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800">Riwayat Catatan Observasi Harian</h3>
          <select
            aria-label="Filter riwayat catatan harian berdasarkan jenjang"
            value={filterJenjang}
            onChange={(e) => setFilterJenjang(e.target.value as 'ALL' | Jenjang)}
            className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-xs font-bold"
          >
            <option value="ALL">Semua Jenjang (SRMP &amp; SRMA)</option>
            <option value="SRMP">Jenjang SRMP</option>
            <option value="SRMA">Jenjang SRMA</option>
          </select>
        </div>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3">Tanggal</th>
                <th className="p-3">Jenjang</th>
                <th className="p-3">Peserta Didik</th>
                <th className="p-3">Indikator</th>
                <th className="p-3">Catatan Observasi</th>
                <th className="p-3">Tindak Lanjut</th>
                <th className="p-3">Pencatat</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLogs.length > 0 ? (
                filteredLogs.map((c, idx) => {
                  const sw = studentMap.get(c.NIS);
                  const jg = sw?.Jenjang || '-';
                  return (
                    <tr key={`${c.ID_Log}-${idx}`}>
                      <td className="p-3 font-mono text-xs whitespace-nowrap">{c.Tanggal}</td>
                      <td className="p-3 text-xs font-bold text-blue-900">{jg}</td>
                      <td className="p-3 font-semibold">{sw ? sw.Nama_Siswa : c.NIS}</td>
                      <td className="p-3 text-xs font-medium text-blue-900">{c.Kode_Indikator}</td>
                      <td className="p-3">{c.Catatan_Observasi}</td>
                      <td className="p-3 text-slate-600">{c.Tindak_Lanjut || '-'}</td>
                      <td className="p-3 text-xs font-semibold">{c.Pencatat}</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteCatatan(c.ID_Log)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400">
                    Belum ada catatan observasi harian untuk filter ini.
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
