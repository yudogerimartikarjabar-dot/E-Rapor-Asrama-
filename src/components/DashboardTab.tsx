import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Eye,
  FileDown,
  FileText,
  History,
  Search,
  TrendingDown,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import type { EraporDatabase, Jenjang, ScaleConfig, Siswa } from '../types/erapor';
import {
  buildStudentSemesterHistory,
  DEFAULT_SCALE_CONFIG,
  extractAspekDefs,
  formatWorkflowLabel,
} from '../utils/scoring';

interface DashboardTabProps {
  db: EraporDatabase;
  visibleStudents: Siswa[];
  scale?: ScaleConfig;
  onOpenHistoricalRapor: (nis: string, semester: string, action: 'view' | 'pdf' | 'word') => void;
}

const ASPEK_BAR_PALETTE = [
  'bg-blue-700',
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-cyan-600',
  'bg-teal-600',
  'bg-violet-600',
  'bg-orange-600',
  'bg-sky-700',
  'bg-lime-700',
  'bg-fuchsia-600',
];

export const DashboardTab: React.FC<DashboardTabProps> = ({
  db,
  visibleStudents,
  scale = DEFAULT_SCALE_CONFIG,
  onOpenHistoricalRapor,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenjang, setFilterJenjang] = useState<'ALL' | Jenjang>('ALL');
  const [selectedNis, setSelectedNis] = useState<string>(visibleStudents[0]?.NIS || '');

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleStudents.filter((s) => {
      const matchJg = filterJenjang === 'ALL' || s.Jenjang === filterJenjang;
      if (!matchJg) return false;
      if (!q) return true;
      return `${s.Nama_Siswa} ${s.NIS} ${s.NISN} ${s.Kelas} ${s.Kamar}`.toLowerCase().includes(q);
    });
  }, [visibleStudents, searchQuery, filterJenjang]);

  const activeStudent = useMemo(() => {
    return (
      filteredStudents.find((s) => s.NIS === selectedNis) ||
      filteredStudents[0] ||
      visibleStudents[0] ||
      null
    );
  }, [filteredStudents, selectedNis, visibleStudents]);

  const pjMap = useMemo(() => {
    const m = new Map<string, string>();
    db.pejabat.forEach((p) => m.set(p.ID, p.Nama_Lengkap));
    return m;
  }, [db.pejabat]);

  const aspekDefs = useMemo(
    () =>
      activeStudent
        ? extractAspekDefs(db.indikator, activeStudent.Jenjang)
        : extractAspekDefs(db.indikator),
    [db.indikator, activeStudent]
  );

  const history = useMemo(() => {
    if (!activeStudent) return [];
    return buildStudentSemesterHistory(
      activeStudent,
      db.indikator,
      db.scores,
      db.catatanRapor,
      scale
    );
  }, [activeStudent, db.indikator, db.scores, db.catatanRapor, scale]);

  const trendInfo = useMemo(() => {
    const filled = history.filter((h) => h.indikatorTerisi > 0);
    if (filled.length >= 2) {
      const diff = filled[filled.length - 1].nilaiAkhir100 - filled[0].nilaiAkhir100;
      if (diff > 0) {
        return {
          type: 'up' as const,
          text: `+${diff} Poin (${filled[0].semester} → ${filled[filled.length - 1].semester})`,
        };
      }
      if (diff < 0) {
        return {
          type: 'down' as const,
          text: `${diff} Poin (${filled[0].semester} → ${filled[filled.length - 1].semester})`,
        };
      }
      return {
        type: 'flat' as const,
        text: `Stabil (${filled[filled.length - 1].nilaiAkhir100})`,
      };
    }
    if (filled.length === 1) {
      return {
        type: 'single' as const,
        text: `Skor ${filled[0].semester}: ${filled[0].nilaiAkhir100} (${filled[0].predikat})`,
      };
    }
    return { type: 'empty' as const, text: 'Belum ada skor semester' };
  }, [history]);

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 space-y-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold text-blue-800">
              Monitoring Perkembangan Peserta Didik · Permensos No. 9 Th. 2026
            </p>
            <h2 className="mt-1 text-lg font-bold text-blue-950 sm:text-xl">
              Dashboard Evaluasi & Histori Rapor per Semester
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Pantau grafik perkembangan {aspekDefs.length} aspek keasramaan tiap peserta didik
              serta unduh arsip rapor per semester.
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
            <div className="relative shrink-0 sm:w-56">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Search className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                aria-label="Cari peserta didik di dashboard"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama / NIS / kelas..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-8 text-xs font-medium outline-none focus:border-blue-800"
              />
            </div>

            <select
              aria-label="Filter jenjang di dashboard"
              value={filterJenjang}
              onChange={(e) => setFilterJenjang(e.target.value as 'ALL' | Jenjang)}
              className="shrink-0 rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs font-bold text-slate-700 sm:w-44"
            >
              <option value="ALL">Semua Jenjang</option>
              <option value="SRMP">Jenjang SRMP</option>
              <option value="SRMA">Jenjang SRMA</option>
            </select>

            <select
              aria-label="Pilih peserta didik"
              value={activeStudent?.NIS || ''}
              onChange={(e) => setSelectedNis(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border-2 border-blue-900 bg-blue-50 p-2.5 text-sm font-semibold text-blue-950"
            >
              {filteredStudents.length > 0 ? (
                filteredStudents.map((s, idx) => (
                  <option key={`${s.NIS}-${idx}`} value={s.NIS}>
                    [{s.Jenjang}] {s.Nama_Siswa} ({s.Kelas} - {s.Kamar})
                  </option>
                ))
              ) : (
                <option value="">-- Tidak ada peserta didik --</option>
              )}
            </select>
          </div>
        </div>

        {activeStudent ? (
          <>
            <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-300 bg-white">
                  {activeStudent.Foto_URL ? (
                    <img
                      src={activeStudent.Foto_URL}
                      alt={activeStudent.Nama_Siswa}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserRound className="h-7 w-7 text-slate-400" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                      {activeStudent.Nama_Siswa}
                    </h3>
                    <span className="text-xs font-bold text-blue-800">
                      · Jenjang {activeStudent.Jenjang}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    NIS: {activeStudent.NIS} · NISN: {activeStudent.NISN || '-'} · Kelas: {activeStudent.Kelas || '-'} · Kamar: {activeStudent.Kamar || '-'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Wali Asuh: {pjMap.get(activeStudent.ID_Wali_Asuh) || '-'} · Wali Asrama:{' '}
                    {pjMap.get(activeStudent.ID_Wali_Asrama) || '-'}
                  </p>
                </div>
              </div>

              <div className="self-end text-right sm:self-center">
                <p className="text-xs font-semibold text-slate-500">Tren Perkembangan</p>
                <p
                  className={`mt-0.5 flex items-center justify-end gap-1.5 text-sm font-extrabold tabular-nums ${
                    trendInfo.type === 'up'
                      ? 'text-emerald-700'
                      : trendInfo.type === 'down'
                        ? 'text-rose-600'
                        : trendInfo.type === 'empty'
                          ? 'text-slate-400'
                          : 'text-blue-900'
                  }`}
                >
                  {trendInfo.type === 'up' && <TrendingUp className="h-4 w-4" />}
                  {trendInfo.type === 'down' && <TrendingDown className="h-4 w-4" />}
                  <span>{trendInfo.text}</span>
                </p>
              </div>
            </div>

            <div className="mb-6">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-blue-950">
                <BarChart3 className="h-4 w-4 text-blue-700" />
                <span>
                  Grafik Perkembangan Capaian per Aspek &amp; Semester (Skala {scale.raporMin}–
                  {scale.raporMax})
                </span>
              </h3>
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {aspekDefs.map((asp, idx) => {
                  const barClass = ASPEK_BAR_PALETTE[idx % ASPEK_BAR_PALETTE.length];
                  return (
                    <div key={asp.kode} className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <p className="mb-2.5 text-xs font-bold leading-snug text-slate-800">{asp.name}</p>
                      <div className="space-y-2.5">
                        {history.map((h) => {
                          const val = h.aspekScores?.[asp.kode] ?? 0;
                          const pctBar =
                            scale.raporMax > 0
                              ? Math.min(100, Math.max(0, Math.round((val / scale.raporMax) * 100)))
                              : 0;
                          return (
                            <div key={h.semester}>
                              <div className="mb-1 flex justify-between text-xs font-semibold">
                                <span className="text-slate-600">Semester {h.semester}</span>
                                <span className="font-bold text-slate-900 tabular-nums">
                                  {h.indikatorTerisi > 0
                                    ? `${val} / ${scale.raporMax}`
                                    : 'Belum dinilai'}
                                </span>
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                                  style={{ width: `${h.indikatorTerisi > 0 ? pctBar : 0}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-blue-950">
                <History className="h-4 w-4 text-blue-700" />
                <span>Histori Evaluasi & Unduh Rapor per Semester</span>
              </h3>
              <div className="table-wrap rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-blue-950 text-white">
                    <tr>
                      <th className="p-3">Semester</th>
                      <th className="p-3 text-center">Indikator Terisi</th>
                      {aspekDefs.map((asp) => (
                        <th
                          key={asp.kode}
                          className="p-3 text-center whitespace-nowrap"
                          title={asp.name}
                        >
                          Aspek {asp.kode}
                        </th>
                      ))}
                      <th className="p-3 text-center">Nilai Akhir</th>
                      <th className="p-3 text-center">Predikat</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-center">Aksi / Unduh Rapor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {history.map((h) => {
                      const hasData = h.indikatorTerisi > 0;
                      const statusColor =
                        h.statusWorkflow === 'APPROVED_WAKASEK'
                          ? 'text-emerald-700'
                          : h.statusWorkflow === 'VERIFIED_WALI_ASRAMA'
                            ? 'text-blue-700'
                            : h.statusWorkflow === 'SUBMITTED_WALI_ASUH'
                              ? 'text-amber-700'
                              : 'text-slate-600';
                      return (
                        <tr key={h.semester} className="hover:bg-slate-50">
                          <td className="p-3 font-bold text-blue-950">Semester {h.semester}</td>
                          <td className="p-3 text-center font-mono tabular-nums">
                            {h.indikatorTerisi}/{h.totalIndikator}
                          </td>
                          {aspekDefs.map((asp) => (
                            <td key={asp.kode} className="p-3 text-center font-mono tabular-nums">
                              {hasData ? (h.aspekScores?.[asp.kode] ?? '-') : '-'}
                            </td>
                          ))}
                          <td className="p-3 text-center font-extrabold text-blue-950 tabular-nums">
                            {hasData ? h.nilaiAkhir100 : '-'}
                          </td>
                          <td className="p-3 text-center font-bold">{h.predikat}</td>
                          <td className={`p-3 text-center text-xs font-bold ${statusColor}`}>
                            {formatWorkflowLabel(h.statusWorkflow)}
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenHistoricalRapor(activeStudent.NIS, h.semester, 'view')}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>Lihat Rapor</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenHistoricalRapor(activeStudent.NIS, h.semester, 'pdf')}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800 whitespace-nowrap"
                              >
                                <FileDown className="h-3.5 w-3.5" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenHistoricalRapor(activeStudent.NIS, h.semester, 'word')}
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-sky-800 whitespace-nowrap"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>Word</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            Belum ada data peserta didik pada binaan atau filter pencarian Anda.
          </div>
        )}
      </div>
    </section>
  );
};
