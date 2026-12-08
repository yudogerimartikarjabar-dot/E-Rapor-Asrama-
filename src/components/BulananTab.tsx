import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Send,
} from 'lucide-react';
import type { EraporDatabase, MonthlyScoreEntry, ScaleConfig, Siswa } from '../types/erapor';
import {
  computeIndicatorRow,
  DEFAULT_SCALE_CONFIG,
  formatWorkflowLabel,
  getWorkflowStepInfo,
  matchTierFromPct,
} from '../utils/scoring';

interface BulananTabProps {
  db: EraporDatabase;
  visibleStudents: Siswa[];
  selectedNis: string;
  scale?: ScaleConfig;
  onSelectNis: (nis: string) => void;
  onSaveScores: (nis: string, semester: string, entries: MonthlyScoreEntry[], silent?: boolean) => void;
  onSubmitVerification: (nis: string, semester: string) => void;
  onOpenStatusAjuan?: () => void;
}

export const BulananTab: React.FC<BulananTabProps> = ({
  db,
  visibleStudents,
  selectedNis,
  scale = DEFAULT_SCALE_CONFIG,
  onSelectNis,
  onSaveScores,
  onSubmitVerification,
  onOpenStatusAjuan,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [draftRows, setDraftRows] = useState<Record<number, MonthlyScoreEntry>>({});
  const autoSaveTimerRef = useRef<number | null>(null);

  const semester = db.school.Semester || 'Ganjil';

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visibleStudents;
    return visibleStudents.filter((s) =>
      `${s.Nama_Siswa} ${s.NIS} ${s.Kelas} ${s.Kamar} ${s.Jenjang}`.toLowerCase().includes(q)
    );
  }, [visibleStudents, searchQuery]);

  const activeStudent = useMemo(
    () =>
      filteredStudents.find((s) => s.NIS === selectedNis) ||
      filteredStudents[0] ||
      visibleStudents[0] ||
      null,
    [filteredStudents, selectedNis, visibleStudents]
  );

  const activeJenjang = activeStudent?.Jenjang || 'SRMP';
  const indicators = useMemo(
    () =>
      db.indikator
        .filter((i) => i.Jenjang === activeJenjang)
        .sort((a, b) => Number(a.No) - Number(b.No)),
    [db.indikator, activeJenjang]
  );

  // Sync draftRows when selected student or semester changes
  useEffect(() => {
    if (!activeStudent) {
      setDraftRows({});
      return;
    }
    const existing = (db.scores[semester] && db.scores[semester][activeStudent.NIS]) || {};
    const next: Record<number, MonthlyScoreEntry> = {};
    indicators.forEach((ind) => {
      const sc = existing[ind.No];
      next[ind.No] = {
        No: ind.No,
        Bln1: sc?.Bln1 || '',
        Bln2: sc?.Bln2 || '',
        Bln3: sc?.Bln3 || '',
        Bln4: sc?.Bln4 || '',
        Bln5: sc?.Bln5 || '',
        Bln6: sc?.Bln6 || '',
      };
    });
    setDraftRows(next);
    setSaveState('saved');
  }, [activeStudent?.NIS, semester, db.scores, indicators]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  const wfRecord =
    (activeStudent &&
      db.catatanRapor[semester] &&
      db.catatanRapor[semester][activeStudent.NIS]) ||
    null;
  const wfStatus = wfRecord?.statusWorkflow || 'DRAFT_INPUT';
  const stepInfo = getWorkflowStepInfo(wfStatus);

  const handleCellChange = (no: number, monthKey: 'Bln1' | 'Bln2' | 'Bln3' | 'Bln4' | 'Bln5' | 'Bln6', raw: string) => {
    let clean = raw;
    if (raw !== '') {
      const num = Number(raw);
      if (!Number.isNaN(num)) {
        if (num > scale.skorMax) clean = String(scale.skorMax);
        else if (num < scale.skorMin && raw.length >= String(scale.skorMin).length) {
          clean = String(scale.skorMin);
        } else {
          clean = String(Math.round(num));
        }
      }
    }

    setDraftRows((prev) => {
      const currentRow = prev[no] || { No: no, Bln1: '', Bln2: '', Bln3: '', Bln4: '', Bln5: '', Bln6: '' };
      const updatedMap = {
        ...prev,
        [no]: { ...currentRow, [monthKey]: clean },
      };

      if (activeStudent) {
        setSaveState('saving');
        if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = window.setTimeout(() => {
          onSaveScores(activeStudent.NIS, semester, Object.values(updatedMap), true);
          setSaveState('saved');
        }, 400);
      }

      return updatedMap;
    });
  };

  const handleManualSave = () => {
    if (!activeStudent) return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    onSaveScores(activeStudent.NIS, semester, Object.values(draftRows), false);
    setSaveState('saved');
  };

  let lastAspek = '';
  let lastSub = '';

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-blue-950 sm:text-xl">
                Input Skor Bulanan (Bln 1–6)
              </h2>
              <span className="text-xs font-bold text-indigo-800">
                · Jenjang {activeJenjang} ({indicators.length} Indikator)
              </span>
              <span className="text-xs font-semibold text-slate-500">
                · {formatWorkflowLabel(wfStatus)}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold ${
                  saveState === 'saving' ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {saveState === 'saving' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Menyimpan otomatis...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Tersimpan Otomatis</span>
                  </>
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Isi skor skala <b>{scale.skorMin}–{scale.skorMax}</b> tiap bulan. Perubahan tersimpan
              otomatis ke database (nilai otomatis dikonversi ke skala{' '}
              <b>{scale.raporMin}–{scale.raporMax}</b> pada Rapor).
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Search className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                aria-label="Cari anak asuh untuk input skor"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari anak asuh..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-8 text-xs font-medium outline-none focus:border-blue-800 sm:w-44"
              />
            </div>

            <select
              aria-label="Pilih siswa untuk skor bulanan"
              value={activeStudent?.NIS || ''}
              onChange={(e) => onSelectNis(e.target.value)}
              className="w-full rounded-xl border-2 border-blue-900 bg-blue-50 p-2.5 text-sm font-semibold text-blue-950 sm:w-auto sm:min-w-[250px]"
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

            <button
              type="button"
              onClick={handleManualSave}
              disabled={!activeStudent}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-900 px-3.5 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Nilai</span>
            </button>
          </div>
        </div>

        {activeStudent && (
          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-blue-950">Status Proses Ajuan:</span>
                <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                      stepInfo.isReturned
                        ? 'bg-rose-100 text-rose-700'
                        : stepInfo.isSubmitted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    {stepInfo.isReturned ? (
                      <RotateCcw className="h-3 w-3" />
                    ) : stepInfo.isSubmitted ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    <span>1. Input &amp; Ajuan Wali Asuh</span>
                  </span>
                  <span className="text-slate-400">→</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                      stepInfo.isVerified
                        ? 'bg-blue-700 text-white'
                        : wfStatus === 'SUBMITTED_WALI_ASUH'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-white text-slate-400 border border-slate-200'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    <span>2. Verifikasi Wali Asrama</span>
                  </span>
                  <span className="text-slate-400">→</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                      stepInfo.isApproved
                        ? 'bg-emerald-700 text-white'
                        : wfStatus === 'VERIFIED_WALI_ASRAMA'
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : 'bg-white text-slate-400 border border-slate-200'
                    }`}
                  >
                    <CheckCheck className="h-3 w-3" />
                    <span>3. Persetujuan 1 Wakasek</span>
                  </span>
                </div>
              </div>

              {onOpenStatusAjuan && (
                <button
                  type="button"
                  onClick={onOpenStatusAjuan}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-50 whitespace-nowrap md:self-auto"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>Lihat Status Semua Siswa</span>
                </button>
              )}
            </div>

            {(wfRecord?.verifiedBy || wfRecord?.approvedBy || stepInfo.isReturned) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 pt-2 text-[11px]">
                {wfRecord?.verifiedBy && (
                  <span className="font-semibold text-blue-800">
                    Diverifikasi: {wfRecord.verifiedBy}
                  </span>
                )}
                {wfRecord?.approvedBy && (
                  <span className="font-semibold text-emerald-800">
                    Disetujui 1: {wfRecord.approvedBy}
                  </span>
                )}
                {stepInfo.isReturned && (
                  <span className="font-semibold text-rose-700">
                    Rapor dikembalikan untuk revisi. Periksa kembali skor di bawah lalu klik Ajukan Verifikasi Nilai.
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="max-h-[65vh] overflow-x-auto rounded-xl border border-slate-300">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-blue-950 text-white">
              <tr>
                <th className="w-10 border border-blue-900 p-2.5 text-center">No</th>
                <th className="min-w-[240px] border border-blue-900 p-2.5">Indikator Penilaian</th>
                <th className="w-14 border border-blue-900 p-2.5 text-center">Bln 1</th>
                <th className="w-14 border border-blue-900 p-2.5 text-center">Bln 2</th>
                <th className="w-14 border border-blue-900 p-2.5 text-center">Bln 3</th>
                <th className="w-14 border border-blue-900 p-2.5 text-center">Bln 4</th>
                <th className="w-14 border border-blue-900 p-2.5 text-center">Bln 5</th>
                <th className="w-14 border border-blue-900 p-2.5 text-center">Bln 6</th>
                <th className="w-20 border border-blue-900 p-2.5 text-center">Rata-rata</th>
                <th className="w-24 border border-blue-900 p-2.5 text-center">
                  Skor ({scale.skorMin}-{scale.skorMax})
                </th>
                <th className="w-28 border border-blue-900 p-2.5 text-center">Predikat</th>
                <th className="min-w-[240px] border border-blue-900 p-2.5">Deskripsi Otomatis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {indicators.map((ind, idx) => {
                const aspekKey = `${ind.Kode_Aspek}|${ind.Aspek}`;
                const subKey = `${aspekKey}|${ind.Sub_Aspek}`;
                const showAspek = aspekKey !== lastAspek;
                if (showAspek) lastAspek = aspekKey;
                const showSub = subKey !== lastSub;
                if (showSub) lastSub = subKey;

                const row = draftRows[ind.No];
                const calc = computeIndicatorRow(row, ind, scale);
                const tierKey =
                  calc.avgNumeric !== null && scale.skorMax > 0
                    ? matchTierFromPct((calc.avgNumeric / scale.skorMax) * 100, scale).key
                    : '';
                const predColor =
                  tierKey === '4'
                    ? 'text-emerald-700'
                    : tierKey === '3'
                      ? 'text-blue-700'
                      : tierKey === '2'
                        ? 'text-amber-600'
                        : tierKey === '1'
                          ? 'text-rose-600'
                          : 'text-slate-400';

                return (
                  <React.Fragment key={`${ind.Jenjang}-${ind.No}-${idx}`}>
                    {showAspek && (
                      <tr className="bg-blue-100 font-bold text-blue-950">
                        <td colSpan={12} className="p-2.5">
                          {ind.Aspek}
                        </td>
                      </tr>
                    )}
                    {showSub && (
                      <tr className="bg-slate-100 font-semibold italic text-slate-700">
                        <td colSpan={12} className="p-2 pl-4">
                          {ind.Sub_Aspek}
                        </td>
                      </tr>
                    )}
                    <tr className="hover:bg-slate-50">
                      <td className="p-2 text-center font-semibold tabular-nums">{ind.No}</td>
                      <td className="p-2 font-medium text-slate-800">{ind.Indikator}</td>
                      {(['Bln1', 'Bln2', 'Bln3', 'Bln4', 'Bln5', 'Bln6'] as const).map((mKey) => (
                        <td key={mKey} className="p-1 text-center">
                          <input
                            type="number"
                            min={scale.skorMin}
                            max={scale.skorMax}
                            aria-label={`Indikator ${ind.No} ${mKey}`}
                            value={row?.[mKey] ?? ''}
                            onChange={(e) => handleCellChange(ind.No, mKey, e.target.value)}
                            className="cell-blue h-9 w-11 rounded text-center font-bold text-slate-900 tabular-nums sm:h-8 sm:w-12"
                          />
                        </td>
                      ))}
                      <td className="p-2 text-center font-mono font-semibold tabular-nums">
                        {calc.avgDisplay}
                      </td>
                      <td className="p-2 text-center text-sm font-bold text-blue-950 tabular-nums">
                        {calc.rounded1to4 ?? '-'}
                      </td>
                      <td className={`p-2 text-center font-bold ${predColor}`}>{calc.predikat}</td>
                      <td className="p-2 leading-snug text-slate-600">{calc.deskripsi}</td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Info className="h-4 w-4 text-blue-700" />
            <span>Seluruh perubahan skor bulanan disinkronkan secara otomatis ke database lokal.</span>
          </p>
          <button
            type="button"
            disabled={!activeStudent}
            onClick={() => activeStudent && onSubmitVerification(activeStudent.NIS, semester)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-6 py-3 text-xs font-bold text-white shadow-md transition hover:bg-amber-700 disabled:opacity-50 sm:w-auto sm:text-sm"
          >
            <Send className="h-4 w-4" />
            <span>Ajukan Verifikasi Nilai</span>
          </button>
        </div>
      </div>
    </section>
  );
};
