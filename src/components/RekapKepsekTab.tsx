import React, { useMemo, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import type { Indikator, Jenjang, RekapSiswaItem, ScaleConfig } from '../types/erapor';
import { DEFAULT_SCALE_CONFIG } from '../utils/scoring';
import { exportRekapExcel, getRekapIndicatorColumns } from '../utils/exports';

interface RekapKepsekTabProps {
  rekapList: RekapSiswaItem[];
  indikatorList: Indikator[];
  scale?: ScaleConfig;
  onOpenRapor: (nis: string) => void;
}

export const RekapKepsekTab: React.FC<RekapKepsekTabProps> = ({
  rekapList,
  indikatorList,
  scale = DEFAULT_SCALE_CONFIG,
  onOpenRapor,
}) => {
  const [filterJenjang, setFilterJenjang] = useState<'ALL' | Jenjang>('ALL');

  const filtered = useMemo(
    () => rekapList.filter((r) => filterJenjang === 'ALL' || r.Jenjang === filterJenjang),
    [rekapList, filterJenjang]
  );

  const indCols = useMemo(
    () => getRekapIndicatorColumns(indikatorList, filterJenjang),
    [indikatorList, filterJenjang]
  );

  const topTierLabel = scale.tiers[0]?.label || 'Sangat Baik';

  const stats = useMemo(() => {
    const total = filtered.length;
    const sangatBaik = filtered.filter((d) => d.Predikat === topTierLabel).length;
    const approved = filtered.filter((d) => d.Status_Workflow === 'APPROVED_WAKASEK').length;
    const validPcts = filtered.filter((d) => d.Indikator_Terisi > 0).map((d) => d.Persentase);
    const avgPct = validPcts.length
      ? (validPcts.reduce((a, b) => a + b, 0) / validPcts.length).toFixed(1)
      : '0';
    return { total, sangatBaik, approved, avgPct };
  }, [filtered, topTierLabel]);

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-blue-950 sm:text-xl">
              Ringkasan Eksekutif, Rekapitulasi &amp; Peringkat Asrama
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Pantauan menyeluruh peringkat capaian, nilai &amp; deskripsi per indikator, serta status
              pengesahan rapor seluruh peserta didik SRMP &amp; SRMA.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter jenjang rekap kepala sekolah"
              value={filterJenjang}
              onChange={(e) => setFilterJenjang(e.target.value as 'ALL' | Jenjang)}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs font-bold"
            >
              <option value="ALL">Semua Jenjang (SRMP &amp; SRMA)</option>
              <option value="SRMP">Jenjang SRMP</option>
              <option value="SRMA">Jenjang SRMA</option>
            </select>
            <button
              type="button"
              onClick={() => exportRekapExcel(filtered, indCols, filterJenjang)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-800 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Ekspor Rekapitulasi Excel</span>
            </button>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3.5 sm:p-4">
            <p className="text-xs font-bold text-blue-800">Total Peserta Didik</p>
            <p className="mt-1 text-2xl font-extrabold text-blue-950 tabular-nums">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 sm:p-4">
            <p className="text-xs font-bold text-emerald-800">Predikat {topTierLabel}</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-950 tabular-nums">
              {stats.sangatBaik}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 sm:p-4">
            <p className="text-xs font-bold text-amber-800">Rata-Rata Capaian</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-950 tabular-nums">
              {stats.avgPct}%
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3.5 sm:p-4">
            <p className="text-xs font-bold text-indigo-800">Disetujui Wakasek</p>
            <p className="mt-1 text-2xl font-extrabold text-indigo-950 tabular-nums">
              {stats.approved}
            </p>
          </div>
        </div>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3 text-center whitespace-nowrap">Peringkat</th>
                <th className="p-3 whitespace-nowrap">NISN</th>
                <th className="p-3 whitespace-nowrap">NIK</th>
                <th className="p-3 whitespace-nowrap">Nama Siswa</th>
                {indCols.map((ind) => (
                  <React.Fragment key={ind.no}>
                    <th className="p-3 text-center font-mono whitespace-nowrap" title={ind.label}>
                      {ind.no}_nilai
                    </th>
                    <th className="min-w-[220px] p-3 font-mono" title={ind.label}>
                      {ind.no}_deskripsi
                    </th>
                  </React.Fragment>
                ))}
                <th className="p-3 text-center whitespace-nowrap">Total (%)</th>
                <th className="p-3 text-center whitespace-nowrap">Predikat</th>
                <th className="p-3 text-center whitespace-nowrap">Rapor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length > 0 ? (
                filtered.map((r, idx) => (
                  <tr key={`${r.NIS}-${idx}`} className="hover:bg-slate-50">
                    <td className="p-3 text-center font-extrabold text-blue-950 tabular-nums">
                      {r.Indikator_Terisi > 0 ? idx + 1 : '-'}
                    </td>
                    <td className="p-3 font-mono tabular-nums">{r.NISN || '-'}</td>
                    <td className="p-3 font-mono tabular-nums">{r.NIK || '-'}</td>
                    <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                      {r.Nama_Siswa}
                    </td>
                    {indCols.map((ind) => {
                      const detail = r.Indikator_Detail?.[ind.no];
                      return (
                        <React.Fragment key={ind.no}>
                          <td className="p-3 text-center font-mono font-bold text-blue-950 tabular-nums">
                            {detail ? detail.nilai : '-'}
                          </td>
                          <td className="p-3 text-xs leading-snug text-slate-700">
                            {detail ? detail.deskripsi : '-'}
                          </td>
                        </React.Fragment>
                      );
                    })}
                    <td className="p-3 text-center font-bold text-blue-950 tabular-nums">
                      {r.Persentase}%
                    </td>
                    <td className="p-3 text-center font-bold">{r.Predikat}</td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => onOpenRapor(r.NIS)}
                        className="font-bold text-blue-700 hover:underline"
                      >
                        Buka
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7 + indCols.length * 2} className="p-4 text-center text-slate-400">
                    Belum ada data peserta didik pada jenjang ini.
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
