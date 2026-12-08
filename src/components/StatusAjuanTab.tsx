import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock,
  ClipboardEdit,
  Eye,
  FileCheck2,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { Jenjang, RekapSiswaItem, WorkflowStatus } from '../types/erapor';
import {
  buildStatusAjuanSummary,
  filterStatusAjuanList,
  formatWorkflowLabel,
  getWorkflowStepInfo,
} from '../utils/scoring';

interface StatusAjuanTabProps {
  semester: string;
  rekapList: RekapSiswaItem[];
  onSelectStudentForInput: (nis: string) => void;
  onOpenRapor: (nis: string) => void;
}

export const StatusAjuanTab: React.FC<StatusAjuanTabProps> = ({
  semester,
  rekapList,
  onSelectStudentForInput,
  onOpenRapor,
}) => {
  const [filterJenjang, setFilterJenjang] = useState<'ALL' | Jenjang>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | WorkflowStatus>('ALL');
  const [searchKeyword, setSearchKeyword] = useState('');

  const summary = useMemo(() => buildStatusAjuanSummary(rekapList), [rekapList]);

  const filteredList = useMemo(
    () => filterStatusAjuanList(rekapList, filterJenjang, filterStatus, searchKeyword),
    [rekapList, filterJenjang, filterStatus, searchKeyword]
  );

  const toggleStatusFilter = (status: WorkflowStatus) => {
    setFilterStatus((prev) => (prev === status ? 'ALL' : status));
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950 sm:text-xl">
              <FileCheck2 className="h-5 w-5 text-blue-700" />
              <span>Status Proses Ajuan Nilai · Semester {semester}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Pantau progres nilai peserta didik dari tahap <b>Input &amp; Ajuan Wali Asuh</b>,{' '}
              <b>Verifikasi Wali Asrama</b>, hingga <b>Persetujuan 1 Wakasek Asrama</b>.
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Search className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                aria-label="Cari peserta didik pada status ajuan"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Cari nama / NIS / kelas..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs font-medium outline-none focus:border-blue-800 sm:w-48"
              />
            </div>

            <select
              aria-label="Filter jenjang status ajuan"
              value={filterJenjang}
              onChange={(e) => setFilterJenjang(e.target.value as 'ALL' | Jenjang)}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-xs font-bold text-slate-800"
            >
              <option value="ALL">Semua Jenjang (SRMP &amp; SRMA)</option>
              <option value="SRMP">Jenjang SRMP</option>
              <option value="SRMA">Jenjang SRMA</option>
            </select>

            <select
              aria-label="Filter status proses ajuan"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | WorkflowStatus)}
              className="rounded-xl border border-slate-300 bg-slate-50 p-2 text-xs font-bold text-slate-800"
            >
              <option value="ALL">Semua Status ({summary.total})</option>
              <option value="DRAFT_INPUT">Draft Input ({summary.draft})</option>
              <option value="SUBMITTED_WALI_ASUH">Menunggu Verifikasi ({summary.submitted})</option>
              <option value="VERIFIED_WALI_ASRAMA">Sudah Verifikasi ({summary.verified})</option>
              <option value="APPROVED_WAKASEK">Sudah Disetujui ({summary.approved})</option>
              <option value="RETURNED_REVISION">Perlu Revisi ({summary.returned})</option>
            </select>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => toggleStatusFilter('DRAFT_INPUT')}
            className={`rounded-xl border p-3 text-left transition ${
              filterStatus === 'DRAFT_INPUT'
                ? 'border-slate-600 bg-slate-100 ring-2 ring-slate-300'
                : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-500">Draft Input</p>
            <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">{summary.draft}</p>
          </button>

          <button
            type="button"
            onClick={() => toggleStatusFilter('SUBMITTED_WALI_ASUH')}
            className={`rounded-xl border p-3 text-left transition ${
              filterStatus === 'SUBMITTED_WALI_ASUH'
                ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-200'
                : 'border-amber-200 bg-amber-50/70 hover:bg-amber-50'
            }`}
          >
            <p className="text-[11px] font-semibold text-amber-800">Menunggu Verifikasi</p>
            <p className="mt-1 text-xl font-bold text-amber-900 tabular-nums">{summary.submitted}</p>
          </button>

          <button
            type="button"
            onClick={() => toggleStatusFilter('VERIFIED_WALI_ASRAMA')}
            className={`rounded-xl border p-3 text-left transition ${
              filterStatus === 'VERIFIED_WALI_ASRAMA'
                ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-200'
                : 'border-blue-200 bg-blue-50/70 hover:bg-blue-50'
            }`}
          >
            <p className="text-[11px] font-semibold text-blue-800">Sudah Verifikasi</p>
            <p className="mt-1 text-xl font-bold text-blue-950 tabular-nums">{summary.verified}</p>
          </button>

          <button
            type="button"
            onClick={() => toggleStatusFilter('APPROVED_WAKASEK')}
            className={`rounded-xl border p-3 text-left transition ${
              filterStatus === 'APPROVED_WAKASEK'
                ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200'
                : 'border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50'
            }`}
          >
            <p className="text-[11px] font-semibold text-emerald-800">Sudah Disetujui</p>
            <p className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">{summary.approved}</p>
          </button>

          <button
            type="button"
            onClick={() => toggleStatusFilter('RETURNED_REVISION')}
            className={`col-span-2 rounded-xl border p-3 text-left transition sm:col-span-1 ${
              filterStatus === 'RETURNED_REVISION'
                ? 'border-rose-500 bg-rose-50 ring-2 ring-rose-200'
                : 'border-rose-200 bg-rose-50/70 hover:bg-rose-50'
            }`}
          >
            <p className="text-[11px] font-semibold text-rose-800">Dikembalikan / Revisi</p>
            <p className="mt-1 text-xl font-bold text-rose-900 tabular-nums">{summary.returned}</p>
          </button>
        </div>

        <div className="table-wrap rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-blue-950 text-white">
              <tr>
                <th className="p-3">Jenjang</th>
                <th className="p-3">Peserta Didik</th>
                <th className="p-3 text-center">Indikator Terisi</th>
                <th className="p-3 text-center">Capaian (%)</th>
                <th className="p-3 text-center">Tahap Proses</th>
                <th className="p-3 text-center">Status Ajuan</th>
                <th className="p-3">Riwayat Verifikasi &amp; Persetujuan</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredList.length > 0 ? (
                filteredList.map((r, idx) => {
                  const info = getWorkflowStepInfo(r.Status_Workflow);
                  const statusColor =
                    r.Status_Workflow === 'APPROVED_WAKASEK'
                      ? 'text-emerald-700'
                      : r.Status_Workflow === 'VERIFIED_WALI_ASRAMA'
                        ? 'text-blue-700'
                        : r.Status_Workflow === 'SUBMITTED_WALI_ASUH'
                          ? 'text-amber-700'
                          : r.Status_Workflow === 'RETURNED_REVISION'
                            ? 'text-rose-700'
                            : 'text-slate-600';

                  return (
                    <tr key={`${r.NIS}-${idx}`} className="hover:bg-slate-50">
                      <td className="p-3 text-xs font-bold text-blue-900">{r.Jenjang}</td>
                      <td className="p-3 font-bold text-slate-900">
                        {r.Nama_Siswa}
                        <br />
                        <span className="text-xs font-normal text-slate-500">
                          {r.Kelas} · {r.Kamar || '-'}
                        </span>
                      </td>
                      <td className="p-3 text-center font-mono tabular-nums">
                        {r.Indikator_Terisi}/{r.Total_Indikator_Jenjang}
                      </td>
                      <td className="p-3 text-center font-bold tabular-nums">
                        {r.Persentase}% ({r.Predikat})
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap">
                          <span
                            className={`rounded px-2 py-0.5 whitespace-nowrap ${
                              info.isReturned
                                ? 'bg-rose-100 text-rose-700'
                                : info.isSubmitted
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            1. Ajuan
                          </span>
                          <span className="text-slate-400">→</span>
                          <span
                            className={`rounded px-2 py-0.5 whitespace-nowrap ${
                              info.isVerified
                                ? 'bg-blue-700 text-white'
                                : r.Status_Workflow === 'SUBMITTED_WALI_ASUH'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            2. Verif
                          </span>
                          <span className="text-slate-400">→</span>
                          <span
                            className={`rounded px-2 py-0.5 whitespace-nowrap ${
                              info.isApproved
                                ? 'bg-emerald-700 text-white'
                                : r.Status_Workflow === 'VERIFIED_WALI_ASRAMA'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            3. Setuju
                          </span>
                        </div>
                      </td>
                      <td className={`p-3 text-center text-xs font-bold ${statusColor}`}>
                        {formatWorkflowLabel(r.Status_Workflow)}
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {r.Verified_By && (
                          <div className="flex items-center gap-1 text-blue-800">
                            <Check className="h-3.5 w-3.5 shrink-0" />
                            <span>Verif: {r.Verified_By}</span>
                          </div>
                        )}
                        {r.Approved_By && (
                          <div className="flex items-center gap-1 text-emerald-800">
                            <CheckCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>Setuju 1: {r.Approved_By}</span>
                          </div>
                        )}
                        {!r.Verified_By && !r.Approved_By && (
                          <>
                            {r.Status_Workflow === 'RETURNED_REVISION' ? (
                              <div className="flex items-center gap-1 text-rose-700">
                                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                <span>Perlu diperbaiki &amp; diajukan ulang</span>
                              </div>
                            ) : r.Status_Workflow === 'SUBMITTED_WALI_ASUH' ? (
                              <div className="flex items-center gap-1 text-amber-700">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span>Menunggu pemeriksaan Wali Asrama</span>
                              </div>
                            ) : (
                              <span>-</span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectStudentForInput(r.NIS)}
                            className="inline-flex items-center gap-1 rounded bg-blue-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-800 whitespace-nowrap"
                          >
                            <ClipboardEdit className="h-3 w-3" />
                            <span>{info.isReturned ? 'Revisi Nilai' : 'Input Nilai'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenRapor(r.NIS)}
                            className="inline-flex items-center gap-1 rounded bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-300 whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Lihat Rapor</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-xs text-slate-400">
                    Tidak ada peserta didik yang sesuai dengan filter status ajuan saat ini.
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
