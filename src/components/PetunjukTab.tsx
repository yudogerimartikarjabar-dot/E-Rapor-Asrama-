import React, { useMemo, useState } from 'react';
import type { Indikator, Jenjang, ScaleConfig } from '../types/erapor';
import { DEFAULT_SCALE_CONFIG, groupIndikatorsByAspek } from '../utils/scoring';

interface PetunjukTabProps {
  indikatorList: Indikator[];
  scale?: ScaleConfig;
}

function formatPctId(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
}

export const PetunjukTab: React.FC<PetunjukTabProps> = ({
  indikatorList,
  scale = DEFAULT_SCALE_CONFIG,
}) => {
  const [jenjang, setJenjang] = useState<Jenjang>('SRMP');

  const filteredList = useMemo(
    () =>
      indikatorList
        .filter((i) => i.Jenjang === jenjang)
        .sort((a, b) => Number(a.No) - Number(b.No)),
    [indikatorList, jenjang]
  );

  const aspekRows = useMemo(
    () => groupIndikatorsByAspek(filteredList, jenjang).groups,
    [filteredList, jenjang]
  );

  const totals = useMemo(() => {
    return aspekRows.reduce(
      (acc, row) => ({
        sub: acc.sub + row.subs.size,
        ind: acc.ind + row.count,
        skor: acc.skor + row.count * scale.skorMax,
      }),
      { sub: 0, ind: 0, skor: 0 }
    );
  }, [aspekRows, scale.skorMax]);

  const sortedTiers = useMemo(
    () => [...scale.tiers].sort((a, b) => b.minPct - a.minPct),
    [scale.tiers]
  );

  const isStandard1to4 = scale.skorMin === 1 && scale.skorMax === 4;

  const getTierScoreDisplay = (idx: number): string => {
    if (isStandard1to4) {
      return sortedTiers[idx]?.key || String(4 - idx);
    }
    const curr = sortedTiers[idx];
    const minVal = Math.max(
      scale.skorMin,
      Number(((curr.minPct / 100) * scale.skorMax).toFixed(1))
    );
    if (idx === 0) {
      return `${minVal}–${scale.skorMax}`;
    }
    const upper = sortedTiers[idx - 1];
    const maxVal = Math.max(
      scale.skorMin,
      Number((((upper.minPct - 0.1) / 100) * scale.skorMax).toFixed(1))
    );
    return idx === sortedTiers.length - 1 ? `< ${Number(((upper.minPct / 100) * scale.skorMax).toFixed(1))}` : `${minVal}–${maxVal}`;
  };

  const getTierPctRange = (idx: number): string => {
    const curr = sortedTiers[idx];
    if (idx === 0) return `≥ ${formatPctId(curr.minPct)}%`;
    const upper = sortedTiers[idx - 1];
    if (idx === sortedTiers.length - 1) return `< ${formatPctId(upper.minPct)}%`;
    const highPct = Math.max(curr.minPct, Number((upper.minPct - 0.1).toFixed(1)));
    return `${formatPctId(curr.minPct)}% – ${formatPctId(highPct)}%`;
  };

  const tierTextColor = (idx: number) => {
    if (idx === 0) return 'text-emerald-700';
    if (idx === 1) return 'text-blue-700';
    if (idx === 2) return 'text-amber-700';
    return 'text-rose-700';
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold text-blue-800">
              Modul Laporan Hasil Belajar Asrama · Permensos No. 9 Tahun 2026
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              Form Penilaian Rapor Keasramaan
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Instrumen penilaian Program Asrama Sekolah Rakyat Terintegrasi 16 Bandung (Jenjang{' '}
              <b>SRMP</b> &amp; <b>SRMA</b>).
            </p>
          </div>

          <div className="flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setJenjang('SRMP')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition whitespace-nowrap ${
                jenjang === 'SRMP'
                  ? 'bg-blue-900 text-white shadow'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Jenjang SRMP ({indikatorList.filter((i) => i.Jenjang === 'SRMP').length} Indikator)
            </button>
            <button
              type="button"
              onClick={() => setJenjang('SRMA')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition whitespace-nowrap ${
                jenjang === 'SRMA'
                  ? 'bg-blue-900 text-white shadow'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Jenjang SRMA ({indikatorList.filter((i) => i.Jenjang === 'SRMA').length} Indikator)
            </button>
          </div>
        </div>

        <h3 className="mb-3 text-base font-bold text-blue-950">
          A. Struktur Aspek Penilaian ({jenjang} · {aspekRows.length} Aspek · {filteredList.length} Indikator)
        </h3>
        <div className="table-wrap mb-6 rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3">Aspek Penilaian</th>
                <th className="p-3 text-center">Sub-aspek</th>
                <th className="p-3 text-center">Indikator</th>
                <th className="p-3 text-center">Skor Maks</th>
                <th className="p-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {aspekRows.map((a) => (
                <tr key={a.kode}>
                  <td className="p-3 font-medium">{a.name}</td>
                  <td className="p-3 text-center tabular-nums">{a.subs.size}</td>
                  <td className="p-3 text-center tabular-nums">{a.count}</td>
                  <td className="p-3 text-center font-semibold tabular-nums">
                    {a.count * scale.skorMax}
                  </td>
                  <td className="p-3 text-slate-600">
                    Skala {scale.skorMin}–{scale.skorMax} per indikator
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold text-slate-900">
                <td className="p-3">
                  TOTAL KESELURUHAN ({jenjang} · {aspekRows.length} Aspek)
                </td>
                <td className="p-3 text-center tabular-nums">{totals.sub}</td>
                <td className="p-3 text-center tabular-nums">{totals.ind}</td>
                <td className="p-3 text-center tabular-nums">{totals.skor}</td>
                <td className="p-3 text-xs font-normal text-slate-600">
                  Konversi Rapor {scale.raporMin}–{scale.raporMax}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h3 className="mb-3 text-base font-bold text-blue-950">B. Alur Kerja Berjenjang</h3>
            <ol className="list-inside list-decimal space-y-2 text-sm text-slate-700">
              <li>
                <b>Wali Asuh (SRMP / SRMA):</b> Menginput Catatan Harian &amp; Skor Bulanan (1–6)
                khusus anak asuhnya sesuai jenjang masing-masing, lalu mengajukan verifikasi.
              </li>
              <li>
                <b>Wali Asrama:</b> Memeriksa kelengkapan skor dan memberikan status{' '}
                <b>Terverifikasi Wali Asrama</b>.
              </li>
              <li>
                <b>Wakasek Asrama:</b> Memberikan <b>Persetujuan 1 Wakasek</b> sebelum rapor siap
                dicetak resmi.
              </li>
              <li>
                <b>Kepala Sekolah:</b> Memantau dashboard <b>Rekapitulasi &amp; Peringkat</b>{' '}
                capaian seluruh peserta didik SRMP dan SRMA.
              </li>
            </ol>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h3 className="mb-3 text-base font-bold text-blue-950">
              C. Skala Penilaian &amp; Predikat (Skala {scale.skorMin}–{scale.skorMax})
            </h3>
            <div className="table-wrap rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-blue-950 text-white">
                  <tr>
                    <th className="p-2.5 text-center">Skor</th>
                    <th className="p-2.5">Predikat</th>
                    <th className="p-2.5">Rentang Persentase</th>
                    <th className="p-2.5">Makna Umum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedTiers.map((tier, idx) => (
                    <tr key={tier.key}>
                      <td className="p-2.5 text-center font-bold tabular-nums whitespace-nowrap">
                        {getTierScoreDisplay(idx)}
                      </td>
                      <td className={`p-2.5 font-semibold whitespace-nowrap ${tierTextColor(idx)}`}>
                        {tier.label}
                      </td>
                      <td className="p-2.5 font-mono tabular-nums whitespace-nowrap">
                        {getTierPctRange(idx)}
                      </td>
                      <td className="p-2.5">{tier.makna}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h3 className="mb-3 text-base font-bold text-blue-950">
            D. Master Rubrik &amp; Deskripsi Otomatis (Jenjang {jenjang} · {filteredList.length} Indikator)
          </h3>
          <div className="max-h-96 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-800 text-white">
                <tr>
                  <th className="p-2.5 text-center">No</th>
                  <th className="p-2.5">Aspek &amp; Sub-Aspek</th>
                  <th className="p-2.5">Indikator Penilaian</th>
                  <th className="p-2.5">Tingkat 4 ({scale.tiers[0].label})</th>
                  <th className="p-2.5">Tingkat 3 ({scale.tiers[1].label})</th>
                  <th className="p-2.5">Tingkat 2 ({scale.tiers[2].label})</th>
                  <th className="p-2.5">Tingkat 1 ({scale.tiers[3].label})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredList.map((ind) => (
                  <tr key={`${ind.Jenjang}-${ind.No}`}>
                    <td className="p-2.5 text-center font-bold tabular-nums">{ind.No}</td>
                    <td className="p-2.5">
                      <span className="font-semibold text-blue-900">{ind.Aspek}</span>
                      <br />
                      <span className="text-slate-500">{ind.Sub_Aspek}</span>
                    </td>
                    <td className="p-2.5 font-medium">{ind.Indikator}</td>
                    <td className="p-2.5 text-slate-600">{ind.Desc_4}</td>
                    <td className="p-2.5 text-slate-600">{ind.Desc_3}</td>
                    <td className="p-2.5 text-slate-600">{ind.Desc_2}</td>
                    <td className="p-2.5 text-slate-600">{ind.Desc_1}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};

