import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, Eye, RotateCcw } from 'lucide-react';
import type { Jenjang, RekapSiswaItem, SessionUser, WorkflowStatus } from '../types/erapor';
import { filterVerifikasiQueue, formatWorkflowLabel } from '../utils/scoring';

interface VerifikasiTabProps {
  currentUser: SessionUser;
  rekapList: RekapSiswaItem[];
  onOpenRapor: (nis: string) => void;
  onChangeWorkflow: (nis: string, nextStatus: WorkflowStatus) => void;
}

export const VerifikasiTab: React.FC<VerifikasiTabProps> = ({
  currentUser,
  rekapList,
  onOpenRapor,
  onChangeWorkflow,
}) => {
  const [filterJenjang, setFilterJenjang] = useState<'ALL' | Jenjang>('ALL');

  const filtered = useMemo(
    () => filterVerifikasiQueue(rekapList, filterJenjang),
    [rekapList, filterJenjang]
  );

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-blue-950 sm:text-xl">
              Alur Verifikasi Wali Asrama &amp; Persetujuan Wakasek
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Tahap 1: <b>Input Wali Asuh</b> → Tahap 2: <b>Verifikasi Wali Asrama</b> → Tahap 3:{' '}
              <b>Persetujuan 1 Wakasek Asrama</b>.
            </p>
          </div>
          <select
            aria-label="Filter jenjang verifikasi"
            value={filterJenjang}
            onChange={(e) => setFilterJenjang(e.target.value as 'ALL' | Jenjang)}
            className="self-start rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs font-bold"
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
                <th className="p-3">Jenjang</th>
                <th className="p-3">Peserta Didik</th>
                <th className="p-3">Wali Asuh</th>
                <th className="p-3 text-center">Indikator Terisi</th>
                <th className="p-3 text-center">Capaian (%)</th>
                <th className="p-3 text-center">Status Alur</th>
                <th className="p-3">Riwayat Verifikasi / Persetujuan</th>
                <th className="p-3 text-center">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length > 0 ? (
                filtered.map((r, idx) => {
                  const statusColor =
                    r.Status_Workflow === 'APPROVED_WAKASEK'
                      ? 'text-emerald-700'
                      : r.Status_Workflow === 'VERIFIED_WALI_ASRAMA'
                        ? 'text-blue-700'
                        : r.Status_Workflow === 'SUBMITTED_WALI_ASUH'
                          ? 'text-amber-700'
                          : 'text-slate-600';

                  const canVerify =
                    ['WALI_ASRAMA', 'ADMIN'].includes(currentUser.Role) &&
                    r.Status_Workflow !== 'APPROVED_WAKASEK';
                  const canApprove = ['WAKASEK', 'ADMIN'].includes(currentUser.Role);
                  const canRevise = ['WALI_ASRAMA', 'WAKASEK', 'ADMIN'].includes(currentUser.Role);

                  return (
                    <tr key={`${r.NIS}-${idx}`} className="hover:bg-slate-50">
                      <td className="p-3 text-xs font-bold text-blue-900">{r.Jenjang}</td>
                      <td className="p-3 font-bold">
                        {r.Nama_Siswa}
                        <br />
                        <span className="text-xs font-normal text-slate-500">
                          {r.Kelas} · {r.Kamar}
                        </span>
                      </td>
                      <td className="p-3 text-xs">{r.Wali_Asuh}</td>
                      <td className="p-3 text-center font-mono tabular-nums">
                        {r.Indikator_Terisi}/{r.Total_Indikator_Jenjang}
                      </td>
                      <td className="p-3 text-center font-bold tabular-nums">
                        {r.Persentase}% ({r.Predikat})
                      </td>
                      <td className={`p-3 text-center text-xs font-bold ${statusColor}`}>
                        {formatWorkflowLabel(r.Status_Workflow)}
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {r.Verified_By && (
                          <div className="flex items-center gap-1">
                            <Check className="h-3.5 w-3.5 text-blue-600" />
                            <span>Verif: {r.Verified_By}</span>
                          </div>
                        )}
                        {r.Approved_By ? (
                          <div className="flex items-center gap-1">
                            <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Setuju 1: {r.Approved_By}</span>
                          </div>
                        ) : (
                          !r.Verified_By && '-'
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenRapor(r.NIS)}
                            className="inline-flex items-center gap-1 rounded bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-300"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Lihat Rapor</span>
                          </button>
                          {canVerify && (
                            <button
                              type="button"
                              onClick={() => onChangeWorkflow(r.NIS, 'VERIFIED_WALI_ASRAMA')}
                              className="rounded bg-blue-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-800"
                            >
                              Verifikasi
                            </button>
                          )}
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => onChangeWorkflow(r.NIS, 'APPROVED_WAKASEK')}
                              className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              Persetujuan 1
                            </button>
                          )}
                          {canRevise && (
                            <button
                              type="button"
                              onClick={() => onChangeWorkflow(r.NIS, 'RETURNED_REVISION')}
                              className="inline-flex items-center gap-1 rounded bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-200 whitespace-nowrap"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Dikembalikan / Revisi</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400">
                    Belum ada data penilaian untuk jenjang ini.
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
