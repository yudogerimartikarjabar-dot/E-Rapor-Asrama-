import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, FileDown, FileText, Printer, Save, UserRound } from 'lucide-react';
import type { EraporDatabase, ScaleConfig, SessionUser, Siswa } from '../types/erapor';
import {
  canUserUploadPhoto,
  computeIndicatorRow,
  convertScale1to4To100,
  DEFAULT_SCALE_CONFIG,
  formatWorkflowLabel,
  getPredikatFrom100,
  groupIndikatorsByAspek,
} from '../utils/scoring';
import {
  compressImageFile,
  exportRaporToPdf,
  exportRaporToWord,
  getPaperConfig,
} from '../utils/exports';

interface RaporTabProps {
  db: EraporDatabase;
  currentUser: SessionUser;
  visibleStudents: Siswa[];
  selectedNis: string;
  selectedSemester: string;
  scale?: ScaleConfig;
  onSelectNis: (nis: string) => void;
  onSelectSemester: (sem: string) => void;
  onSaveCatatanRapor: (
    nis: string,
    semester: string,
    catatanWali: string,
    catatanWaliAsuh: string
  ) => void;
  onUploadStudentPhoto: (nis: string, dataUrl: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const RaporTab: React.FC<RaporTabProps> = ({
  db,
  currentUser,
  visibleStudents,
  selectedNis,
  selectedSemester,
  scale = DEFAULT_SCALE_CONFIG,
  onSelectNis,
  onSelectSemester,
  onSaveCatatanRapor,
  onUploadStudentPhoto,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [paperSize, setPaperSize] = useState<'A4' | 'F4' | 'Legal'>('A4');
  const [catatanWali, setCatatanWali] = useState('');
  const [catatanWaliAsuh, setCatatanWaliAsuh] = useState('');
  const printAreaRef = useRef<HTMLDivElement>(null);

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

  const wfRecord = useMemo(() => {
    if (!activeStudent) return null;
    return (
      (db.catatanRapor[selectedSemester] && db.catatanRapor[selectedSemester][activeStudent.NIS]) ||
      null
    );
  }, [db.catatanRapor, selectedSemester, activeStudent]);

  useEffect(() => {
    setCatatanWali(wfRecord?.catatanWali || '');
    setCatatanWaliAsuh(wfRecord?.catatanWaliAsuh || '');
  }, [wfRecord, activeStudent?.NIS, selectedSemester]);

  const pjMap = useMemo(() => {
    const m = new Map<string, typeof db.pejabat[number]>();
    db.pejabat.forEach((p) => m.set(p.ID, p));
    return m;
  }, [db.pejabat]);

  const jenjangSiswa = activeStudent?.Jenjang || 'SRMP';
  const listIndikator = useMemo(
    () =>
      db.indikator
        .filter((i) => i.Jenjang === jenjangSiswa)
        .sort((a, b) => Number(a.No) - Number(b.No)),
    [db.indikator, jenjangSiswa]
  );

  const studentScores = useMemo(() => {
    if (!activeStudent) return {};
    return (db.scores[selectedSemester] && db.scores[selectedSemester][activeStudent.NIS]) || {};
  }, [db.scores, selectedSemester, activeStudent]);

  const { rowsData, aspekSummary, overall } = useMemo(() => {
    const grouped = groupIndikatorsByAspek(listIndikator, jenjangSiswa);
    const aspekTotals100: Record<string, number> = {};
    const aspekCounts: Record<string, number> = {};
    grouped.groups.forEach((g) => {
      aspekTotals100[g.kode] = 0;
      aspekCounts[g.kode] = 0;
    });

    const rows = listIndikator.map((ind) => {
      const kd =
        grouped.aspekKeyByInd.get(`${jenjangSiswa}_${Number(ind.No)}`) ||
        String(ind.Kode_Aspek || ind.Aspek || '1').trim();
      if (!(kd in aspekTotals100)) {
        aspekTotals100[kd] = 0;
        aspekCounts[kd] = 0;
      }

      const sc = studentScores[ind.No];
      const computed = computeIndicatorRow(sc, ind, scale);
      let nilai100: number | '-' = '-';
      if (computed.avgNumeric !== null) {
        const converted = convertScale1to4To100(computed.avgNumeric, scale);
        if (converted !== null) {
          nilai100 = converted;
          aspekTotals100[kd] += converted;
          aspekCounts[kd] += 1;
        }
      }

      return {
        ind,
        kd,
        nilai100,
        predikat: computed.predikat,
        deskripsi: computed.deskripsi,
      };
    });

    let totalSum100 = 0;
    let totalFilled = 0;
    const summary = grouped.groups.map((g) => {
      const cnt = aspekCounts[g.kode] || 0;
      const sum100 = aspekTotals100[g.kode] || 0;
      totalSum100 += sum100;
      totalFilled += cnt;
      const avg100 = cnt > 0 ? Math.round(sum100 / cnt) : null;
      return {
        kd: g.kode,
        name: g.name,
        avg100,
        predikat: avg100 !== null ? getPredikatFrom100(avg100, scale) : '-',
      };
    });

    const overallAvg = totalFilled > 0 ? Math.round(totalSum100 / totalFilled) : null;
    const overallPred = overallAvg !== null ? getPredikatFrom100(overallAvg, scale) : '-';

    return {
      rowsData: rows,
      aspekSummary: summary,
      overall: { avg100: overallAvg, predikat: overallPred },
    };
  }, [listIndikator, jenjangSiswa, studentScores, scale]);

  const allowPhotoUpload = canUserUploadPhoto(currentUser, db.school);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeStudent) return;
    try {
      const dataUrl = await compressImageFile(file, 240, 320, 'image/jpeg');
      onUploadStudentPhoto(activeStudent.NIS, dataUrl);
    } catch {
      onNotify('Gagal mengunggah pas foto peserta didik.', true);
    } finally {
      e.target.value = '';
    }
  };

  const handlePrint = () => {
    const paper = getPaperConfig(paperSize);
    const styleEl = document.createElement('style');
    styleEl.id = 'dynamic-print-page';
    styleEl.innerHTML = `@media print { @page { size: ${paper.cssSize}; margin: 12mm; } }`;
    document.head.appendChild(styleEl);
    window.print();
    window.setTimeout(() => styleEl.remove(), 1000);
  };

  const handleDownloadPdf = async () => {
    if (!printAreaRef.current || !activeStudent) return;
    try {
      await exportRaporToPdf(
        printAreaRef.current,
        activeStudent.Nama_Siswa,
        selectedSemester,
        paperSize
      );
      onNotify(`PDF (${paperSize} - Semester ${selectedSemester}) berhasil diunduh.`);
    } catch {
      onNotify('Gagal membuat file PDF.', true);
    }
  };

  const handleDownloadWord = () => {
    if (!printAreaRef.current || !activeStudent) return;
    exportRaporToWord(printAreaRef.current, activeStudent.Nama_Siswa, selectedSemester, paperSize);
    onNotify(`Dokumen Word (${paperSize} - Semester ${selectedSemester}) berhasil diunduh.`);
  };

  const waliAsuh = (activeStudent && pjMap.get(activeStudent.ID_Wali_Asuh)) || {
    Nama_Lengkap: '_________________________',
    NIP: '-',
    Jabatan: `Wali Asuh ${jenjangSiswa}`,
  };
  const waliAsrama = (activeStudent && pjMap.get(activeStudent.ID_Wali_Asrama)) || {
    Nama_Lengkap: '_________________________',
    NIP: '-',
  };
  const wakasek = db.pejabat.find((p) => p.Jabatan === 'Wakasek Asrama') || {
    Nama_Lengkap: '_________________________',
    NIP: '-',
  };
  const kepsek = db.pejabat.find((p) => p.Jabatan === 'Kepala Sekolah') || {
    Nama_Lengkap: '_________________________',
    NIP: '-',
  };

  let lastAspek = '';
  let lastSub = '';

  return (
    <section className="space-y-6">
      <div className="no-print space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-2.5">
            <label
              htmlFor="rapor-siswa-sel"
              className="shrink-0 whitespace-nowrap text-xs font-bold text-slate-700 sm:text-sm"
            >
              Peserta Didik:
            </label>
            <input
              type="text"
              aria-label="Cari peserta didik untuk rapor"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama / NIS..."
              className="w-full shrink-0 rounded-xl border border-slate-300 bg-white p-2.5 text-xs font-medium outline-none focus:border-blue-800 sm:w-44"
            />
            <select
              id="rapor-siswa-sel"
              value={activeStudent?.NIS || ''}
              onChange={(e) => onSelectNis(e.target.value)}
              className="w-full min-w-0 flex-1 rounded-xl border-2 border-blue-900 bg-blue-50 p-2.5 text-sm font-semibold text-blue-950 sm:max-w-md"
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

          <select
            aria-label="Pilih semester rapor"
            value={selectedSemester}
            onChange={(e) => onSelectSemester(e.target.value)}
            className="shrink-0 rounded-xl border-2 border-sky-700 bg-sky-50 p-2.5 text-xs font-bold text-sky-950 sm:text-sm"
          >
            <option value="Ganjil">Semester Ganjil</option>
            <option value="Genap">Semester Genap</option>
          </select>
        </div>

        <div className="flex flex-col justify-between gap-2.5 border-t border-slate-100 pt-3 md:flex-row md:items-center">
          <div className="flex items-center justify-between gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 sm:w-fit sm:justify-start">
            <label htmlFor="paper-sel" className="shrink-0 whitespace-nowrap text-xs font-bold text-slate-700">
              Kertas:
            </label>
            <select
              id="paper-sel"
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as 'A4' | 'F4' | 'Legal')}
              className="bg-transparent text-xs font-bold text-blue-950 outline-none"
            >
              <option value="A4">A4 (210 x 297 mm)</option>
              <option value="F4">F4 / Folio (215 x 330 mm)</option>
              <option value="Legal">Legal (216 x 356 mm)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <button
              type="button"
              disabled={!activeStudent}
              onClick={() =>
                activeStudent &&
                onSaveCatatanRapor(activeStudent.NIS, selectedSemester, catatanWali, catatanWaliAsuh)
              }
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Catatan</span>
            </button>

            {allowPhotoUpload && (
              <label className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2.5 text-xs font-bold text-white shadow hover:bg-indigo-800 whitespace-nowrap">
                <Camera className="h-3.5 w-3.5" />
                <span>Unggah Foto Anak</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            )}

            <button
              type="button"
              disabled={!activeStudent}
              onClick={handleDownloadWord}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2.5 text-xs font-bold text-white shadow hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Word (.doc)</span>
            </button>

            <button
              type="button"
              disabled={!activeStudent}
              onClick={handleDownloadPdf}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2.5 text-xs font-bold text-white shadow hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>PDF (.pdf)</span>
            </button>

            <button
              type="button"
              disabled={!activeStudent}
              onClick={handlePrint}
              className="col-span-2 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap sm:col-span-1"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak Rapor</span>
            </button>
          </div>
        </div>
      </div>

      {activeStudent ? (
        <div
          id="print-area"
          ref={printAreaRef}
          className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-8 md:p-10"
        >
          {/* KOP RAPOR */}
          <div className="mb-6 flex flex-col items-center gap-3 border-b-2 border-slate-900 pb-4 text-center sm:flex-row sm:gap-4 sm:text-left">
            {db.school.Logo_URL && (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center">
                <img
                  src={db.school.Logo_URL}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="max-h-16 max-w-16 object-contain"
                />
              </div>
            )}
            <div className="flex-1 text-center">
              <p className="text-xs font-bold tracking-wider text-slate-700 uppercase">
                {db.school.Kop_Instansi || 'KEMENTERIAN SOSIAL REPUBLIK INDONESIA'}
              </p>
              <h1 className="mt-0.5 text-lg font-bold tracking-wide uppercase sm:text-xl">
                {db.school.Kop_Judul || 'RAPOR KEASRAMAAN PESERTA DIDIK'}
              </h1>
              <p className="mt-0.5 text-xs font-semibold sm:text-sm">
                {db.school.Kop_Subjudul || db.school.Nama_Sekolah}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                Tahun Pelajaran {db.school.Tahun_Pelajaran || '2026/2027'} · Semester{' '}
                {selectedSemester}
              </p>
            </div>
          </div>

          {/* BIODATA & PAS FOTO */}
          <div className="mb-6 flex flex-col items-center justify-between gap-4 rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-xs sm:p-4 sm:text-sm md:flex-row md:items-start">
            <div className="grid w-full flex-1 grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Nama Peserta Didik</span>
                <span>
                  : <b>{activeStudent.Nama_Siswa}</b>
                </span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Jenjang / Kelas</span>
                <span>
                  : {jenjangSiswa} · {activeStudent.Kelas || '-'} / {activeStudent.Kamar || '-'}
                </span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">NIS / NISN</span>
                <span className="tabular-nums">
                  : {activeStudent.NIS} / {activeStudent.NISN || '-'}
                </span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Wali Asuh</span>
                <span>: {waliAsuh.Nama_Lengkap}</span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Tempat, Tgl Lahir</span>
                <span>: {activeStudent.TTL || '-'}</span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Wali Asrama</span>
                <span>: {waliAsrama.Nama_Lengkap}</span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Agama</span>
                <span>: {activeStudent.Agama || '-'}</span>
              </div>
              <div className="flex">
                <span className="w-32 shrink-0 font-semibold sm:w-36">Status Pengesahan</span>
                <span>
                  : <b>{formatWorkflowLabel(wfRecord?.statusWorkflow || 'DRAFT_INPUT')}</b>
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-center">
              <div className="flex h-32 w-24 items-center justify-center overflow-hidden rounded-md border border-slate-400 bg-white">
                {activeStudent.Foto_URL ? (
                  <img
                    src={activeStudent.Foto_URL}
                    alt={`Pas Foto ${activeStudent.Nama_Siswa}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="px-2 text-center text-[11px] leading-tight text-slate-400">
                    <UserRound className="mx-auto mb-1 h-5 w-5 text-slate-300" />
                    Pas Foto
                    <br />3 x 4
                  </div>
                )}
              </div>
            </div>
          </div>

          <h3 className="mb-2 text-sm font-bold text-blue-950 uppercase">
            A. Capaian Indikator Sikap dan Perilaku Keasramaan (Jenjang {jenjangSiswa})
          </h3>
          <div className="table-wrap mb-6">
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-navy-print bg-blue-950 text-white">
                  <th className="w-10 border border-slate-400 p-2 text-center">No</th>
                  <th className="border border-slate-400 p-2 text-left">
                    Aspek / Sub-Aspek / Indikator Penilaian
                  </th>
                  <th className="w-24 border border-slate-400 p-2 text-center">
                    Nilai ({scale.raporMin}–{scale.raporMax})
                  </th>
                  <th className="w-24 border border-slate-400 p-2 text-center">Predikat</th>
                  <th className="w-1/3 border border-slate-400 p-2 text-left">Deskripsi Capaian</th>
                </tr>
              </thead>
              <tbody>
                {rowsData.map(({ ind, kd, nilai100, predikat, deskripsi }, idx) => {
                  const aspekKey = `${kd}|${ind.Aspek}`;
                  const subKey = `${aspekKey}|${ind.Sub_Aspek}`;
                  const showAspek = aspekKey !== lastAspek;
                  if (showAspek) lastAspek = aspekKey;
                  const showSub = subKey !== lastSub;
                  if (showSub) lastSub = subKey;

                  return (
                    <React.Fragment key={`${ind.Jenjang}-${ind.No}-${idx}`}>
                      {showAspek && (
                        <tr className="bg-sub-print bg-blue-100 font-bold">
                          <td colSpan={5} className="border border-slate-400 p-2">
                            {ind.Aspek}
                          </td>
                        </tr>
                      )}
                      {showSub && (
                        <tr className="bg-slate-50 font-semibold italic">
                          <td colSpan={5} className="border border-slate-400 p-1.5 pl-4">
                            {ind.Sub_Aspek}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="border border-slate-400 p-2 text-center tabular-nums">
                          {ind.No}
                        </td>
                        <td className="border border-slate-400 p-2">{ind.Indikator}</td>
                        <td className="border border-slate-400 p-2 text-center font-bold tabular-nums">
                          {nilai100}
                        </td>
                        <td className="border border-slate-400 p-2 text-center font-semibold">
                          {predikat}
                        </td>
                        <td className="border border-slate-400 p-2 text-slate-700">{deskripsi}</td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3 className="mb-2 text-sm font-bold text-blue-950 uppercase">
            B. Rekapitulasi Capaian per Aspek (Skala {scale.raporMin}–{scale.raporMax})
          </h3>
          <div className="table-wrap mb-6">
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-navy-print bg-blue-950 text-white">
                  <th className="border border-slate-400 p-2 text-left">Aspek Penilaian</th>
                  <th className="w-28 border border-slate-400 p-2 text-center">Rata-rata Nilai</th>
                  <th className="w-28 border border-slate-400 p-2 text-center">Skala Maksimal</th>
                  <th className="w-28 border border-slate-400 p-2 text-center">Predikat</th>
                </tr>
              </thead>
              <tbody>
                {aspekSummary.map((asp) => (
                  <tr key={asp.kd}>
                    <td className="border border-slate-400 p-2 font-medium">{asp.name}</td>
                    <td className="border border-slate-400 p-2 text-center font-bold tabular-nums">
                      {asp.avg100 ?? '-'}
                    </td>
                    <td className="border border-slate-400 p-2 text-center tabular-nums">
                      {scale.raporMax}
                    </td>
                    <td className="border border-slate-400 p-2 text-center font-bold">
                      {asp.predikat}
                    </td>
                  </tr>
                ))}
                <tr className="bg-sub-print bg-blue-100 font-bold">
                  <td className="border border-slate-400 p-2">
                    RATA-RATA NILAI KESELURUHAN ({jenjangSiswa})
                  </td>
                  <td className="border border-slate-400 p-2 text-center tabular-nums">
                    {overall.avg100 ?? '-'}
                  </td>
                  <td className="border border-slate-400 p-2 text-center tabular-nums">
                    {scale.raporMax}
                  </td>
                  <td className="border border-slate-400 p-2 text-center">{overall.predikat}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 className="mb-2 text-sm font-bold text-blue-950 uppercase">
            C. Catatan Wali Asuh &amp; Wali Asrama
          </h3>
          <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="r-catatan-waliasuh"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                1. Catatan Wali Asuh
              </label>
              <textarea
                id="r-catatan-waliasuh"
                rows={3}
                value={catatanWaliAsuh}
                onChange={(e) => setCatatanWaliAsuh(e.target.value)}
                placeholder="Tuliskan catatan pendampingan harian, perkembangan, atau motivasi dari Wali Asuh..."
                className="w-full rounded-lg border border-slate-400 bg-sky-50/40 p-3 text-sm focus:bg-white"
              />
            </div>
            <div>
              <label htmlFor="r-catatan-wali" className="mb-1 block text-xs font-bold text-slate-700">
                2. Catatan Wali Asrama
              </label>
              <textarea
                id="r-catatan-wali"
                rows={3}
                value={catatanWali}
                onChange={(e) => setCatatanWali(e.target.value)}
                placeholder="Tuliskan catatan perkembangan, apresiasi, atau rekomendasi pembinaan Wali Asrama..."
                className="w-full rounded-lg border border-slate-400 bg-sky-50/40 p-3 text-sm focus:bg-white"
              />
            </div>
          </div>

          <div className="mt-6 space-y-6 text-xs">
            <div className="pr-4 text-right">
              <p>
                {db.school.Tempat_Rapor || 'Bandung'},{' '}
                {db.school.Tanggal_Rapor || '18 Desember 2026'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 text-center sm:grid-cols-3">
              <div>
                <p>Mengetahui,</p>
                <p className="font-semibold">{waliAsuh.Jabatan || `Wali Asuh ${jenjangSiswa}`}</p>
                <div className="h-16" />
                <p className="font-bold underline">{waliAsuh.Nama_Lengkap}</p>
                <p className="tabular-nums">NIP. {waliAsuh.NIP || '-'}</p>
              </div>
              <div>
                <p>Menyetujui,</p>
                <p className="font-semibold">Wakasek Asrama</p>
                <div className="h-16" />
                <p className="font-bold underline">{wakasek.Nama_Lengkap}</p>
                <p className="tabular-nums">NIP. {wakasek.NIP || '-'}</p>
              </div>
              <div>
                <p>Mengesahkan,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-16" />
                <p className="font-bold underline">{kepsek.Nama_Lengkap}</p>
                <p className="tabular-nums">NIP. {kepsek.NIP || '-'}</p>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-300 pt-3 text-[11px] italic text-slate-500">
            Dasar: Peraturan Menteri Sosial Nomor 9 Tahun 2026; Modul Laporan Hasil Belajar Asrama
            Sekolah Rakyat Terintegrasi 16 Bandung.
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada peserta didik yang tersedia untuk dicetak rapornya.
        </div>
      )}
    </section>
  );
};
