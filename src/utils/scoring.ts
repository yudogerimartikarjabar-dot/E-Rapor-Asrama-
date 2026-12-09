import { ASPEK_NAMES, DEFAULT_ROLE_PERMS } from '../data/seedData';
import type {
  AkunPengguna,
  CatatanRaporWorkflow,
  Indikator,
  Jenjang,
  MonthlyScoreEntry,
  Pejabat,
  RekapIndikatorDetail,
  RekapSiswaItem,
  RolePermissionsMap,
  ScaleConfig,
  SchoolIdentity,
  SemesterHistoryItem,
  SessionUser,
  Siswa,
  WorkflowStatus,
} from '../types/erapor';

export const PREDIKAT_MAP: Record<number, string> = {
  4: 'Sangat Baik',
  3: 'Baik',
  2: 'Cukup',
  1: 'Kurang',
};

export const DEFAULT_SCALE_CONFIG: ScaleConfig = {
  skorMin: 1,
  skorMax: 4,
  raporMin: 10,
  raporMax: 100,
  tiers: [
    {
      key: '4',
      label: 'Sangat Baik',
      minPct: 87.5,
      makna: 'Seluruh aspek tampak konsisten; menonjol & teladan.',
    },
    {
      key: '3',
      label: 'Baik',
      minPct: 62.5,
      makna: 'Sebagian besar aspek tampak dan cukup konsisten.',
    },
    {
      key: '2',
      label: 'Cukup',
      minPct: 37.5,
      makna: 'Sebagian aspek mulai tampak namun belum konsisten.',
    },
    {
      key: '1',
      label: 'Kurang',
      minPct: 0,
      makna: 'Aspek belum/jarang tampak; perlu pembinaan intensif.',
    },
  ],
};

export function getParsedScaleConfig(school?: Partial<SchoolIdentity>): ScaleConfig {
  if (!school?.Scale_Config_JSON) return DEFAULT_SCALE_CONFIG;
  try {
    const parsed = JSON.parse(school.Scale_Config_JSON) as Partial<ScaleConfig>;
    const skorMin = Number(parsed.skorMin ?? DEFAULT_SCALE_CONFIG.skorMin);
    const skorMax = Number(parsed.skorMax ?? DEFAULT_SCALE_CONFIG.skorMax);
    const raporMin = Number(parsed.raporMin ?? DEFAULT_SCALE_CONFIG.raporMin);
    const raporMax = Number(parsed.raporMax ?? DEFAULT_SCALE_CONFIG.raporMax);
    const tiers =
      Array.isArray(parsed.tiers) && parsed.tiers.length === 4
        ? (parsed.tiers as ScaleConfig['tiers'])
        : DEFAULT_SCALE_CONFIG.tiers;
    if (
      Number.isNaN(skorMin) ||
      Number.isNaN(skorMax) ||
      skorMax <= skorMin ||
      Number.isNaN(raporMin) ||
      Number.isNaN(raporMax) ||
      raporMax <= raporMin
    ) {
      return DEFAULT_SCALE_CONFIG;
    }
    return { skorMin, skorMax, raporMin, raporMax, tiers };
  } catch {
    return DEFAULT_SCALE_CONFIG;
  }
}

function sortAspekCodes<T extends { kode: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const na = Number(a.kode);
    const nb = Number(b.kode);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.kode.localeCompare(b.kode, undefined, { numeric: true });
  });
}

function nextUnusedNumericCode(used: Set<string>, start = 1): string {
  let n = start;
  while (used.has(String(n))) n++;
  return String(n);
}

export interface AspekGroupInfo {
  kode: string;
  name: string;
  subs: Set<string>;
  count: number;
}

export function groupIndikatorsByAspek(
  indikatorList: Indikator[],
  jenjang?: Jenjang
): {
  groups: AspekGroupInfo[];
  aspekKeyByInd: Map<string, string>;
} {
  const filtered = jenjang
    ? indikatorList.filter((i) => String(i.Jenjang || 'SRMP').toUpperCase() === jenjang)
    : indikatorList;
  const sorted = [...filtered].sort((a, b) => Number(a.No) - Number(b.No));

  const groupMap = new Map<string, AspekGroupInfo>();
  const codeToNormName = new Map<string, string>();
  const normNameToCode = new Map<string, string>();
  const usedCodes = new Set<string>();
  const aspekKeyByInd = new Map<string, string>();

  sorted.forEach((i) => {
    const jg = String(i.Jenjang || 'SRMP').toUpperCase();
    const indKey = `${jg}_${Number(i.No)}`;
    const rawName = String(i.Aspek || '').trim();
    const rawKode = String(i.Kode_Aspek || '').trim();
    const normName = rawName.toLowerCase();

    let resolvedKode = '';
    if (normName && normNameToCode.has(normName)) {
      resolvedKode = normNameToCode.get(normName)!;
    } else if (rawKode) {
      const existingNorm = codeToNormName.get(rawKode);
      if (!existingNorm || !normName || existingNorm === normName) {
        resolvedKode = rawKode;
      } else {
        const prefixMatch = rawName.match(/^(\d+)\s*[.):\-]/);
        if (prefixMatch && !usedCodes.has(prefixMatch[1])) {
          resolvedKode = prefixMatch[1];
        } else {
          resolvedKode = nextUnusedNumericCode(usedCodes, usedCodes.size + 1);
        }
      }
    } else if (rawName) {
      const prefixMatch = rawName.match(/^(\d+)\s*[.):\-]/);
      if (prefixMatch && !usedCodes.has(prefixMatch[1])) {
        resolvedKode = prefixMatch[1];
      } else {
        resolvedKode = nextUnusedNumericCode(usedCodes, usedCodes.size + 1);
      }
    } else {
      resolvedKode = '1';
    }

    usedCodes.add(resolvedKode);
    if (normName) {
      if (!codeToNormName.has(resolvedKode)) codeToNormName.set(resolvedKode, normName);
      if (!normNameToCode.has(normName)) normNameToCode.set(normName, resolvedKode);
    }

    aspekKeyByInd.set(indKey, resolvedKode);

    if (!groupMap.has(resolvedKode)) {
      groupMap.set(resolvedKode, {
        kode: resolvedKode,
        name: rawName || ASPEK_NAMES[resolvedKode] || `Aspek ${resolvedKode}`,
        subs: new Set<string>(),
        count: 0,
      });
    }
    const entry = groupMap.get(resolvedKode)!;
    entry.subs.add(String(i.Sub_Aspek || 'Umum').trim());
    entry.count += 1;
  });

  return {
    groups: sortAspekCodes(Array.from(groupMap.values())),
    aspekKeyByInd,
  };
}

export function extractAspekDefs(
  indikatorList: Indikator[],
  jenjang?: Jenjang
): Array<{ kode: string; name: string }> {
  const { groups } = groupIndikatorsByAspek(indikatorList, jenjang);
  if (groups.length === 0) {
    return Object.entries(ASPEK_NAMES).map(([kode, name]) => ({ kode, name }));
  }
  return groups.map(({ kode, name }) => ({ kode, name }));
}

export function convertScale1to4To100(
  score: number,
  scale: ScaleConfig = DEFAULT_SCALE_CONFIG
): number | null {
  const n = Number(score);
  if (Number.isNaN(n) || n <= 0) return null;
  if (scale.skorMax <= 0) return null;
  const val = Math.round((n / scale.skorMax) * scale.raporMax);
  return Math.max(scale.raporMin, Math.min(scale.raporMax, val));
}

export function matchTierFromPct(pct: number, scale: ScaleConfig = DEFAULT_SCALE_CONFIG) {
  const sorted = [...scale.tiers].sort((a, b) => b.minPct - a.minPct);
  for (const tier of sorted) {
    if (pct >= tier.minPct) return tier;
  }
  return sorted[sorted.length - 1] || DEFAULT_SCALE_CONFIG.tiers[3];
}

export function getPredikatFrom100(
  avgRapor: number,
  scale: ScaleConfig = DEFAULT_SCALE_CONFIG
): string {
  const pct = scale.raporMax > 0 ? (avgRapor / scale.raporMax) * 100 : 0;
  return matchTierFromPct(pct, scale).label;
}

export function getPredikatFromPct(
  pct: number,
  scale: ScaleConfig = DEFAULT_SCALE_CONFIG
): string {
  return matchTierFromPct(pct, scale).label;
}

export function formatWorkflowLabel(status: WorkflowStatus | string): string {
  const map: Record<string, string> = {
    DRAFT_INPUT: 'Draft Input Wali Asuh',
    SUBMITTED_WALI_ASUH: 'Menunggu Verifikasi Wali Asrama',
    VERIFIED_WALI_ASRAMA: 'Terverifikasi (Menunggu Persetujuan 1 Wakasek)',
    APPROVED_WAKASEK: 'Disetujui Wakasek (Siap Cetak)',
    RETURNED_REVISION: 'Dikembalikan ke Wali Asuh (Revisi)',
  };
  return map[status] || status;
}

export function getWorkflowStepInfo(status: WorkflowStatus | string): {
  step: 1 | 2 | 3;
  isSubmitted: boolean;
  isVerified: boolean;
  isApproved: boolean;
  isReturned: boolean;
  label: string;
} {
  const s = String(status || 'DRAFT_INPUT');
  const isReturned = s === 'RETURNED_REVISION';
  const isApproved = s === 'APPROVED_WAKASEK';
  const isVerified = s === 'VERIFIED_WALI_ASRAMA' || isApproved;
  const isSubmitted = s === 'SUBMITTED_WALI_ASUH' || isVerified;
  const step: 1 | 2 | 3 = isApproved ? 3 : isVerified ? 2 : 1;
  return {
    step,
    isSubmitted,
    isVerified,
    isApproved,
    isReturned,
    label: formatWorkflowLabel(s),
  };
}

export interface StatusAjuanSummary {
  total: number;
  draft: number;
  submitted: number;
  verified: number;
  approved: number;
  returned: number;
}

export function buildStatusAjuanSummary(rekapList: RekapSiswaItem[]): StatusAjuanSummary {
  const summary: StatusAjuanSummary = {
    total: rekapList.length,
    draft: 0,
    submitted: 0,
    verified: 0,
    approved: 0,
    returned: 0,
  };
  rekapList.forEach((r) => {
    switch (r.Status_Workflow) {
      case 'SUBMITTED_WALI_ASUH':
        summary.submitted++;
        break;
      case 'VERIFIED_WALI_ASRAMA':
        summary.verified++;
        break;
      case 'APPROVED_WAKASEK':
        summary.approved++;
        break;
      case 'RETURNED_REVISION':
        summary.returned++;
        break;
      default:
        summary.draft++;
        break;
    }
  });
  return summary;
}

export function filterStatusAjuanList(
  rekapList: RekapSiswaItem[],
  filterJenjang: 'ALL' | Jenjang,
  filterStatus: 'ALL' | WorkflowStatus,
  keyword = ''
): RekapSiswaItem[] {
  const q = keyword.trim().toLowerCase();
  return rekapList.filter((r) => {
    if (filterJenjang !== 'ALL' && r.Jenjang !== filterJenjang) return false;
    if (filterStatus !== 'ALL' && r.Status_Workflow !== filterStatus) return false;
    if (!q) return true;
    return `${r.Nama_Siswa} ${r.NIS} ${r.Kelas} ${r.Kamar} ${r.Wali_Asuh}`
      .toLowerCase()
      .includes(q);
  });
}

export function filterVerifikasiQueue(
  rekapList: RekapSiswaItem[],
  filterJenjang: 'ALL' | Jenjang
): RekapSiswaItem[] {
  return rekapList.filter(
    (r) =>
      r.Status_Workflow !== 'RETURNED_REVISION' &&
      (filterJenjang === 'ALL' || r.Jenjang === filterJenjang)
  );
}

export function getParsedMenuPerms(school?: Partial<SchoolIdentity>): RolePermissionsMap {
  if (school?.Menu_Perms_JSON) {
    try {
      const parsed = JSON.parse(school.Menu_Perms_JSON) as Partial<RolePermissionsMap>;
      const merged: RolePermissionsMap = { ...DEFAULT_ROLE_PERMS, ...parsed };
      const hasAnyStatusAjuan = Object.values(parsed).some(
        (arr) => Array.isArray(arr) && arr.includes('status_ajuan')
      );
      if (!hasAnyStatusAjuan) {
        (['WALI_ASUH', 'WALI_ASRAMA', 'WAKASEK'] as const).forEach((roleKey) => {
          const list = Array.isArray(merged[roleKey]) ? [...merged[roleKey]] : [];
          if (list.includes('bulanan') && !list.includes('status_ajuan')) {
            list.push('status_ajuan');
          }
          merged[roleKey] = list;
        });
      }
      return merged;
    } catch {
      return DEFAULT_ROLE_PERMS;
    }
  }
  return DEFAULT_ROLE_PERMS;
}

export function canUserUploadPhoto(user: SessionUser | null, school?: Partial<SchoolIdentity>): boolean {
  if (!user) return false;
  if (user.Role === 'ADMIN') return true;
  const perms = getParsedMenuPerms(school);
  const allowed = perms[user.Role] || [];
  return allowed.includes('upload_foto');
}

export function filterSiswaByRole(siswaList: Siswa[], _user: SessionUser | null): Siswa[] {
  return siswaList;
}

export function filterStudentsBySearch(
  siswaList: Siswa[],
  pejabatList: Pejabat[],
  keyword: string,
  mode: 'ALL' | 'NAMA' | 'NIS' | 'KELAS_KAMAR' | 'PEMBINA',
  filterJenjang: 'ALL' | Jenjang
): Siswa[] {
  const q = keyword.trim().toLowerCase();
  const pjMap = new Map<string, string>();
  pejabatList.forEach((p) => pjMap.set(p.ID, p.Nama_Lengkap));

  return siswaList.filter((s) => {
    const jg = String(s.Jenjang || 'SRMP').toUpperCase() as Jenjang;
    if (filterJenjang !== 'ALL' && jg !== filterJenjang) return false;
    if (!q) return true;

    const nama = String(s.Nama_Siswa || '').toLowerCase();
    const nisInfo = `${s.NIS || ''} ${s.NISN || ''} ${s.NIK || ''}`.toLowerCase();
    const kelasKamar = `${s.Kelas || ''} ${s.Kamar || ''}`.toLowerCase();
    const pembina = `${pjMap.get(s.ID_Wali_Asuh) || ''} ${pjMap.get(s.ID_Wali_Asrama) || ''}`.toLowerCase();

    if (mode === 'NAMA') return nama.includes(q);
    if (mode === 'NIS') return nisInfo.includes(q);
    if (mode === 'KELAS_KAMAR') return kelasKamar.includes(q);
    if (mode === 'PEMBINA') return pembina.includes(q);
    return `${nama} ${nisInfo} ${kelasKamar} ${pembina}`.includes(q);
  });
}

export function computeIndicatorRow(
  entry: Partial<MonthlyScoreEntry> | undefined,
  masterInd: Indikator | undefined,
  scale: ScaleConfig = DEFAULT_SCALE_CONFIG
): {
  avgDisplay: string;
  avgNumeric: number | null;
  rounded1to4: number | null;
  nilai100: number | null;
  predikat: string;
  deskripsi: string;
} {
  if (!entry) {
    return { avgDisplay: '-', avgNumeric: null, rounded1to4: null, nilai100: null, predikat: '-', deskripsi: '-' };
  }
  const nums: number[] = [];
  for (let m = 1; m <= 6; m++) {
    const raw = entry[`Bln${m}` as keyof MonthlyScoreEntry];
    if (raw !== '' && raw !== null && raw !== undefined) {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed) && parsed >= scale.skorMin && parsed <= scale.skorMax) {
        nums.push(parsed);
      }
    }
  }
  if (nums.length === 0) {
    return { avgDisplay: '-', avgNumeric: null, rounded1to4: null, nilai100: null, predikat: '-', deskripsi: '-' };
  }

  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  const rounded = Math.round(avg);
  const pct = scale.skorMax > 0 ? (avg / scale.skorMax) * 100 : 0;
  const tier = matchTierFromPct(pct, scale);
  const nilai100 = convertScale1to4To100(avg, scale);
  const predikat = tier.label;
  const descKey = `Desc_${tier.key}` as keyof Indikator;
  const deskripsi = masterInd ? String(masterInd[descKey] || '-') : '-';

  return {
    avgDisplay: avg.toFixed(2),
    avgNumeric: avg,
    rounded1to4: rounded,
    nilai100,
    predikat,
    deskripsi,
  };
}

export function buildRekapOverview(
  pejabatList: Pejabat[],
  siswaList: Siswa[],
  indikatorList: Indikator[],
  scoresBySemester: Record<string, Record<number, MonthlyScoreEntry>>,
  wfBySemester: Record<string, CatatanRaporWorkflow>,
  scale: ScaleConfig = DEFAULT_SCALE_CONFIG
): RekapSiswaItem[] {
  const pjMap = new Map<string, string>();
  pejabatList.forEach((p) => pjMap.set(p.ID, p.Nama_Lengkap));

  const indMap = new Map<string, string>();
  const indMetaMap = new Map<string, Indikator>();
  const indCountByJenjang: Record<string, number> = {};
  const aspekDefsByJenjang: Record<string, Record<string, string>> = {};

  (['SRMP', 'SRMA'] as Jenjang[]).forEach((jg) => {
    const grouped = groupIndikatorsByAspek(indikatorList, jg);
    aspekDefsByJenjang[jg] = {};
    grouped.groups.forEach((g) => {
      aspekDefsByJenjang[jg][g.kode] = g.name;
    });
    grouped.aspekKeyByInd.forEach((kd, indKey) => {
      indMap.set(indKey, kd);
    });
  });

  indikatorList.forEach((i) => {
    const jg = String(i.Jenjang || 'SRMP').toUpperCase();
    const no = Number(i.No);
    const indKey = `${jg}_${no}`;
    if (!indMap.has(indKey)) {
      const kd = String(i.Kode_Aspek || i.Aspek || '1').trim();
      indMap.set(indKey, kd);
      if (!aspekDefsByJenjang[jg]) aspekDefsByJenjang[jg] = {};
      if (!aspekDefsByJenjang[jg][kd]) aspekDefsByJenjang[jg][kd] = String(i.Aspek || `Aspek ${kd}`).trim();
    }
    indMetaMap.set(indKey, i);
    indCountByJenjang[jg] = (indCountByJenjang[jg] || 0) + 1;
  });

  const list: RekapSiswaItem[] = siswaList.map((s) => {
    const jg = (String(s.Jenjang || 'SRMP').toUpperCase() as Jenjang);
    const scObj = scoresBySemester[s.NIS] || {};
    const wfObj = wfBySemester[s.NIS] || {
      catatanWali: '',
      catatanWaliAsuh: '',
      statusWorkflow: 'DRAFT_INPUT' as WorkflowStatus,
      verifiedBy: '',
      approvedBy: '',
    };

    let totalSum = 0;
    let totalCount = 0;
    const asp: Record<string, number> = {};
    const aspMax: Record<string, number> = {};
    const indikatorDetail: Record<number, RekapIndikatorDetail> = {};

    Object.entries(scObj).forEach(([noStr, row]) => {
      const no = Number(noStr);
      const kd = indMap.get(`${jg}_${no}`);
      if (!kd) return;
      const r = Number(row.Nilai_Rapor);
      const avg = Number(row.Rata_Rata);
      const base =
        !Number.isNaN(avg) && avg > 0
          ? avg
          : !Number.isNaN(r) && r >= scale.skorMin && r <= scale.skorMax
            ? r
            : 0;
      const meta = indMetaMap.get(`${jg}_${no}`);

      if (base > 0) {
        const nilai100 = convertScale1to4To100(base, scale) ?? scale.raporMin;
        const pctRow = scale.skorMax > 0 ? (base / scale.skorMax) * 100 : 0;
        const tier = matchTierFromPct(pctRow, scale);
        const deskripsi =
          row.Deskripsi && String(row.Deskripsi).trim() !== '' && String(row.Deskripsi).trim() !== '-'
            ? String(row.Deskripsi).trim()
            : meta
              ? String(meta[`Desc_${tier.key}` as keyof Indikator] || '-')
              : '-';
        indikatorDetail[no] = {
          nilai: nilai100,
          skor1to4: Math.round(base),
          deskripsi,
        };
      }

      if (!Number.isNaN(r) && r >= scale.skorMin && r <= scale.skorMax) {
        totalSum += r;
        totalCount++;
        asp[kd] = (asp[kd] || 0) + r;
        aspMax[kd] = (aspMax[kd] || 0) + scale.skorMax;
      }
    });

    const maxTotal = totalCount * scale.skorMax;
    const pct = maxTotal > 0 ? Number(((totalSum / maxTotal) * 100).toFixed(1)) : 0;
    const predikat = maxTotal > 0 ? getPredikatFromPct(pct, scale) : '-';
    const aspekPcts: Record<string, number> = {};
    Object.keys(aspekDefsByJenjang[jg] || {}).forEach((kd) => {
      const m = aspMax[kd] || 0;
      aspekPcts[kd] = m > 0 ? Number((((asp[kd] || 0) / m) * 100).toFixed(1)) : 0;
    });

    return {
      Jenjang: jg,
      NIS: s.NIS,
      NISN: s.NISN || '',
      NIK: s.NIK || '',
      Nama_Siswa: s.Nama_Siswa,
      Kelas: s.Kelas,
      Kamar: s.Kamar,
      Wali_Asuh: pjMap.get(s.ID_Wali_Asuh) || '-',
      Wali_Asrama: pjMap.get(s.ID_Wali_Asrama) || '-',
      Indikator_Terisi: totalCount,
      Total_Indikator_Jenjang: indCountByJenjang[jg] || 0,
      Skor_Total: totalSum,
      Skor_Maksimal: maxTotal,
      Persentase: pct,
      Predikat: predikat,
      Aspek_Pcts: aspekPcts,
      Aspek1_Pct: aspekPcts['1'] || 0,
      Aspek2_Pct: aspekPcts['2'] || 0,
      Aspek3_Pct: aspekPcts['3'] || 0,
      Aspek4_Pct: aspekPcts['4'] || 0,
      Indikator_Detail: indikatorDetail,
      Status_Workflow: wfObj.statusWorkflow || 'DRAFT_INPUT',
      Verified_By: wfObj.verifiedBy || '',
      Approved_By: wfObj.approvedBy || '',
      Peringkat: '-',
    };
  });

  list.sort((a, b) => b.Persentase - a.Persentase || b.Skor_Total - a.Skor_Total);
  list.forEach((item, idx) => {
    item.Peringkat = item.Indikator_Terisi > 0 ? idx + 1 : '-';
  });

  return list;
}

export function buildStudentSemesterHistory(
  siswa: Siswa,
  indikatorList: Indikator[],
  allScores: Record<string, Record<string, Record<number, MonthlyScoreEntry>>>,
  allWf: Record<string, Record<string, CatatanRaporWorkflow>>,
  scale: ScaleConfig = DEFAULT_SCALE_CONFIG
): SemesterHistoryItem[] {
  const jg = String(siswa.Jenjang || 'SRMP').toUpperCase() as Jenjang;
  const indList = indikatorList.filter((i) => String(i.Jenjang || 'SRMP').toUpperCase() === jg);
  const grouped = groupIndikatorsByAspek(indikatorList, jg);
  const aspekDefs =
    grouped.groups.length > 0
      ? grouped.groups.map(({ kode, name }) => ({ kode, name }))
      : extractAspekDefs(indikatorList, jg);
  const indAspekMap: Record<number, string> = {};
  indList.forEach((i) => {
    indAspekMap[Number(i.No)] =
      grouped.aspekKeyByInd.get(`${jg}_${Number(i.No)}`) ||
      String(i.Kode_Aspek || i.Aspek || '1').trim();
  });

  const semSet = new Set<string>(['Ganjil', 'Genap']);
  Object.keys(allScores || {}).forEach((s) => semSet.add(s));
  Object.keys(allWf || {}).forEach((s) => semSet.add(s));

  return Array.from(semSet).map((sem) => {
    const scMap = (allScores[sem] && allScores[sem][siswa.NIS]) || {};
    const wf = (allWf[sem] && allWf[sem][siswa.NIS]) || {
      catatanWali: '',
      catatanWaliAsuh: '',
      statusWorkflow: 'DRAFT_INPUT' as WorkflowStatus,
      verifiedBy: '',
      approvedBy: '',
    };

    const aspekSum100: Record<string, number> = {};
    const aspekCnt: Record<string, number> = {};
    aspekDefs.forEach((a) => {
      aspekSum100[a.kode] = 0;
      aspekCnt[a.kode] = 0;
    });
    let total100 = 0;
    let totalCnt = 0;

    Object.entries(scMap).forEach(([noStr, row]) => {
      const avg = Number(row.Rata_Rata);
      const rap = Number(row.Nilai_Rapor);
      const base = !Number.isNaN(avg) && avg > 0 ? avg : !Number.isNaN(rap) && rap > 0 ? rap : 0;
      if (base > 0) {
        const val100 = convertScale1to4To100(base, scale) ?? scale.raporMin;
        const kd = indAspekMap[Number(noStr)] || aspekDefs[0]?.kode || '1';
        aspekSum100[kd] = (aspekSum100[kd] || 0) + val100;
        aspekCnt[kd] = (aspekCnt[kd] || 0) + 1;
        total100 += val100;
        totalCnt += 1;
      }
    });

    const avg100 = totalCnt > 0 ? Math.round(total100 / totalCnt) : 0;
    const predikat = totalCnt > 0 ? getPredikatFrom100(avg100, scale) : '-';

    const aspekScores: Record<string, number> = {};
    aspekDefs.forEach((a) => {
      aspekScores[a.kode] =
        (aspekCnt[a.kode] || 0) > 0
          ? Math.round((aspekSum100[a.kode] || 0) / aspekCnt[a.kode])
          : 0;
    });

    return {
      semester: sem,
      indikatorTerisi: totalCnt,
      totalIndikator: indList.length,
      nilaiAkhir100: totalCnt > 0 ? avg100 : 0,
      predikat,
      aspek1: aspekScores['1'] || 0,
      aspek2: aspekScores['2'] || 0,
      aspek3: aspekScores['3'] || 0,
      aspek4: aspekScores['4'] || 0,
      aspekScores,
      statusWorkflow: wf.statusWorkflow || 'DRAFT_INPUT',
      catatanWali: wf.catatanWali || '',
      catatanWaliAsuh: wf.catatanWaliAsuh || '',
      scoresMap: scMap,
    };
  });
}

function normalizeExcelHeader(key: string): string {
  return String(key || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function mergeImportedIndikatorRows(
  existing: Indikator[],
  rows: Record<string, unknown>[],
  aspekNames: Record<string, string>,
  options?: {
    replaceImportedJenjang?: boolean;
    defaultJenjang?: Jenjang;
  }
): {
  nextIndikator: Indikator[];
  added: number;
  updated: number;
  skipped: number;
  replacedJenjangs: Jenjang[];
} {
  const replaceImportedJenjang = Boolean(options?.replaceImportedJenjang);
  const fallbackJenjang: Jenjang = options?.defaultJenjang === 'SRMA' ? 'SRMA' : 'SRMP';

  let added = 0;
  let updated = 0;
  let skipped = 0;

  const parsedItems: Indikator[] = [];
  const usedNosPerJenjang: Record<Jenjang, Set<number>> = {
    SRMP: new Set<number>(),
    SRMA: new Set<number>(),
  };
  const nextAutoNoPerJenjang: Record<Jenjang, number> = { SRMP: 1, SRMA: 1 };

  // Track distinct aspect names -> resolved non-colliding kode_aspek per Jenjang
  const codeStateByJg: Record<
    Jenjang,
    {
      normNameToCode: Map<string, string>;
      codeToNormName: Map<string, string>;
      usedCodes: Set<string>;
    }
  > = {
    SRMP: { normNameToCode: new Map(), codeToNormName: new Map(), usedCodes: new Set() },
    SRMA: { normNameToCode: new Map(), codeToNormName: new Map(), usedCodes: new Set() },
  };

  if (!replaceImportedJenjang) {
    existing.forEach((item) => {
      const jg: Jenjang = item.Jenjang === 'SRMA' ? 'SRMA' : 'SRMP';
      const st = codeStateByJg[jg];
      const nm = String(item.Aspek || '').trim().toLowerCase();
      const kd = String(item.Kode_Aspek || '').trim();
      if (kd) st.usedCodes.add(kd);
      if (nm && kd && !st.normNameToCode.has(nm)) st.normNameToCode.set(nm, kd);
      if (kd && nm && !st.codeToNormName.has(kd)) st.codeToNormName.set(kd, nm);
    });
  }

  rows.forEach((raw) => {
    const normMap = new Map<string, string>();
    Object.entries(raw || {}).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      const val = String(v).trim();
      if (val === '') return;
      const nk = normalizeExcelHeader(k);
      if (nk && !normMap.has(nk)) normMap.set(nk, val);
    });

    const getField = (...keys: string[]): string => {
      for (const k of keys) {
        if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
          return String(raw[k]).trim();
        }
        const nk = normalizeExcelHeader(k);
        if (normMap.has(nk)) return normMap.get(nk)!;
      }
      return '';
    };

    const rawJg = getField('Jenjang', 'jenjang', 'Program', 'Unit', 'Tingkat_Satuan', 'Satuan_Pendidikan').toUpperCase();
    const sheetUpper = String(raw.__sheetName || '').toUpperCase();
    const jenjang: Jenjang =
      rawJg.includes('SRMA') || /\bSMA\b|\bMA\b|\bSMK\b/.test(rawJg)
        ? 'SRMA'
        : rawJg.includes('SRMP') || /\bSMP\b|\bMTS\b/.test(rawJg)
          ? 'SRMP'
          : sheetUpper.includes('SRMA') || /\bSMA\b/.test(sheetUpper)
            ? 'SRMA'
            : sheetUpper.includes('SRMP') || /\bSMP\b/.test(sheetUpper)
              ? 'SRMP'
              : fallbackJenjang;

    const rawNoStr = getField(
      'No',
      'no',
      'Nomor',
      'No_Urut',
      'no_urut',
      'No_Indikator',
      'No Indikator'
    );
    const parsedNo = Number(rawNoStr);
    const indikatorText = getField(
      'Indikator',
      'indikator',
      'Rumusan_Indikator',
      'Rumusan Indikator',
      'Indikator_Penilaian',
      'Indikator Penilaian',
      'Nama_Indikator',
      'Nama Indikator',
      'Butir_Penilaian'
    );

    if (!indikatorText) {
      skipped++;
      return;
    }

    let noNum = !Number.isNaN(parsedNo) && parsedNo >= 1 ? Math.floor(parsedNo) : 0;
    if (noNum === 0) {
      if (!replaceImportedJenjang && rawNoStr !== '') {
        skipped++;
        return;
      }
      while (usedNosPerJenjang[jenjang].has(nextAutoNoPerJenjang[jenjang])) {
        nextAutoNoPerJenjang[jenjang]++;
      }
      noNum = nextAutoNoPerJenjang[jenjang];
    } else if (replaceImportedJenjang && usedNosPerJenjang[jenjang].has(noNum)) {
      while (usedNosPerJenjang[jenjang].has(nextAutoNoPerJenjang[jenjang])) {
        nextAutoNoPerJenjang[jenjang]++;
      }
      noNum = nextAutoNoPerJenjang[jenjang];
    }
    usedNosPerJenjang[jenjang].add(noNum);
    if (noNum >= nextAutoNoPerJenjang[jenjang]) {
      nextAutoNoPerJenjang[jenjang] = noNum + 1;
    }

    const aspekRaw = getField('Aspek', 'aspek', 'Aspek_Penilaian', 'Aspek Penilaian', 'Nama_Aspek', 'Nama Aspek');
    const rawKode = getField('Kode_Aspek', 'kode_aspek', 'KodeAspek', 'Kode Aspek', 'Kode');
    const st = codeStateByJg[jenjang];
    const normAspek = aspekRaw.toLowerCase();

    let kodeAspek = '';
    if (normAspek && st.normNameToCode.has(normAspek)) {
      kodeAspek = st.normNameToCode.get(normAspek)!;
    } else if (rawKode) {
      const existingOwner = st.codeToNormName.get(rawKode);
      if (!existingOwner || !normAspek || existingOwner === normAspek) {
        kodeAspek = rawKode;
      } else {
        const prefixMatch = aspekRaw.match(/^(\d+)\s*[.):\-]/);
        if (prefixMatch && !st.usedCodes.has(prefixMatch[1])) {
          kodeAspek = prefixMatch[1];
        } else {
          kodeAspek = nextUnusedNumericCode(st.usedCodes, st.usedCodes.size + 1);
        }
      }
    } else if (aspekRaw) {
      const prefixMatch = aspekRaw.match(/^(\d+)\s*[.):\-]/);
      if (prefixMatch && !st.usedCodes.has(prefixMatch[1])) {
        kodeAspek = prefixMatch[1];
      } else {
        kodeAspek = nextUnusedNumericCode(st.usedCodes, st.usedCodes.size + 1);
      }
    } else {
      kodeAspek = '1';
    }

    st.usedCodes.add(kodeAspek);
    if (normAspek) {
      if (!st.normNameToCode.has(normAspek)) st.normNameToCode.set(normAspek, kodeAspek);
      if (!st.codeToNormName.has(kodeAspek)) st.codeToNormName.set(kodeAspek, normAspek);
    }

    const aspek = aspekRaw || aspekNames[kodeAspek] || `Aspek ${kodeAspek}`;
    const subAspek =
      getField('Sub_Aspek', 'sub_aspek', 'SubAspek', 'Sub Aspek', 'Sub-Aspek') || 'Umum';
    const desc4 =
      getField(
        'Desc_4',
        'desc_4',
        'Skor_4',
        'Skor 4',
        'Deskripsi_4',
        'Deskripsi 4',
        'Tingkat_4',
        'Deskripsi_Tingkat_4',
        'Deskripsi Tingkat 4'
      ) || '-';
    const desc3 =
      getField(
        'Desc_3',
        'desc_3',
        'Skor_3',
        'Skor 3',
        'Deskripsi_3',
        'Deskripsi 3',
        'Tingkat_3',
        'Deskripsi_Tingkat_3',
        'Deskripsi Tingkat 3'
      ) || '-';
    const desc2 =
      getField(
        'Desc_2',
        'desc_2',
        'Skor_2',
        'Skor 2',
        'Deskripsi_2',
        'Deskripsi 2',
        'Tingkat_2',
        'Deskripsi_Tingkat_2',
        'Deskripsi Tingkat 2'
      ) || '-';
    const desc1 =
      getField(
        'Desc_1',
        'desc_1',
        'Skor_1',
        'Skor 1',
        'Deskripsi_1',
        'Deskripsi 1',
        'Tingkat_1',
        'Deskripsi_Tingkat_1',
        'Deskripsi Tingkat 1'
      ) || '-';

    parsedItems.push({
      Jenjang: jenjang,
      No: noNum,
      Kode_Aspek: kodeAspek,
      Aspek: aspek,
      Sub_Aspek: subAspek,
      Indikator: indikatorText,
      Desc_1: desc1,
      Desc_2: desc2,
      Desc_3: desc3,
      Desc_4: desc4,
    });
  });

  const importedJenjangs = Array.from(new Set(parsedItems.map((i) => i.Jenjang)));

  let list: Indikator[];
  if (replaceImportedJenjang && importedJenjangs.length > 0) {
    const replacedSet = new Set<Jenjang>(importedJenjangs);
    list = existing.filter((i) => !replacedSet.has(i.Jenjang));
    parsedItems.forEach((item) => {
      list.push(item);
      added++;
    });
  } else {
    list = [...existing];
    parsedItems.forEach((item) => {
      const idx = list.findIndex(
        (i) => i.Jenjang === item.Jenjang && Number(i.No) === item.No
      );
      if (idx >= 0) {
        list[idx] = item;
        updated++;
      } else {
        list.push(item);
        added++;
      }
    });
  }

  list.sort((a, b) => {
    if (a.Jenjang !== b.Jenjang) return a.Jenjang.localeCompare(b.Jenjang);
    return Number(a.No) - Number(b.No);
  });

  return { nextIndikator: list, added, updated, skipped, replacedJenjangs: importedJenjangs };
}

const IMPORT_HEADER_TOKENS: Record<'pejabat' | 'akun' | 'siswa' | 'indikator', Set<string>> = {
  pejabat: new Set([
    'id',
    'kode',
    'jabatan',
    'jabatan_struktural',
    'nama_lengkap',
    'nama_pejabat',
    'nama_pembina',
    'nama',
    'nip',
    'nip_niy',
    'keterangan_tambahan',
    'keterangan',
    'unit',
    'unit_kerja',
  ]),
  akun: new Set([
    'username',
    'user',
    'password',
    'kata_sandi',
    'sandi',
    'role',
    'hak_akses',
    'peran',
    'id_pejabat',
    'pejabat',
    'nama_pejabat',
    'nama_tampilan',
    'nama_lengkap',
    'nama',
    'status',
    'status_akun',
  ]),
  siswa: new Set([
    'jenjang',
    'jenjang_pendidikan',
    'program',
    'unit',
    'tingkat',
    'nis',
    'nipd',
    'no_induk',
    'nomor_induk',
    'no_induk_siswa',
    'nisn',
    'no_nisn',
    'nik',
    'no_nik',
    'nama_siswa',
    'nama_peserta_didik',
    'peserta_didik',
    'nama_lengkap',
    'nama_murid',
    'nama_anak',
    'nama',
    'ttl',
    'tempat_lahir',
    'tmp_lahir',
    'tanggal_lahir',
    'tgl_lahir',
    'tempat_tanggal_lahir',
    'jk',
    'jenis_kelamin',
    'gender',
    'l_p',
    'agama',
    'kelas',
    'rombel',
    'rombel_saat_ini',
    'kelas_rombel',
    'kamar',
    'kamar_asrama',
    'no_kamar',
    'alamat',
    'alamat_lengkap',
    'nama_ortu',
    'orang_tua',
    'nama_orang_tua',
    'nama_orang_tua_wali',
    'id_wali_asuh',
    'wali_asuh',
    'nama_wali_asuh',
    'id_wali_asrama',
    'wali_asrama',
    'nama_wali_asrama',
    'foto_url',
  ]),
  indikator: new Set([
    'jenjang',
    'jenjang_pendidikan',
    'program',
    'no',
    'nomor',
    'no_urut',
    'no_indikator',
    'kode_aspek',
    'kode',
    'aspek',
    'aspek_penilaian',
    'nama_aspek',
    'sub_aspek',
    'subaspek',
    'indikator',
    'rumusan_indikator',
    'indikator_penilaian',
    'nama_indikator',
    'desc_4',
    'desc_3',
    'desc_2',
    'desc_1',
    'skor_4',
    'skor_3',
    'skor_2',
    'skor_1',
    'deskripsi_4',
    'deskripsi_3',
    'deskripsi_2',
    'deskripsi_1',
    'tingkat_4',
    'tingkat_3',
    'tingkat_2',
    'tingkat_1',
    'deskripsi_tingkat_4',
    'deskripsi_tingkat_3',
    'deskripsi_tingkat_2',
    'deskripsi_tingkat_1',
  ]),
};

export function extractTabularRowsFromMatrices(
  sheets: Array<{ name: string; rows: unknown[][] }>,
  type: 'pejabat' | 'akun' | 'siswa' | 'indikator'
): Array<Record<string, unknown>> {
  const tokens = IMPORT_HEADER_TOKENS[type];
  const collected: Array<Record<string, unknown>> = [];
  const nonEmptySheets = sheets.filter(
    (s) =>
      Array.isArray(s.rows) &&
      s.rows.some((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''))
  );

  nonEmptySheets.forEach((sheet) => {
    const matrix = Array.isArray(sheet.rows) ? sheet.rows : [];
    if (matrix.length === 0) return;

    let bestHeaderIdx = -1;
    let bestScore = 0;
    const scanLimit = Math.min(matrix.length, 25);

    for (let r = 0; r < scanLimit; r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      const seenInRow = new Set<string>();
      let score = 0;
      row.forEach((cell) => {
        const nk = normalizeExcelHeader(String(cell ?? ''));
        if (nk && tokens.has(nk) && !seenInRow.has(nk)) {
          seenInRow.add(nk);
          score++;
        }
      });
      if (score > bestScore) {
        bestScore = score;
        bestHeaderIdx = r;
      }
    }

    // If multi-sheet workbook has a cover/instructions sheet with zero matching headers, skip it;
    // for single-sheet workbooks fall back to first non-empty row.
    if (bestHeaderIdx < 0 || bestScore === 0) {
      if (nonEmptySheets.length > 1) return;
      bestHeaderIdx = matrix.findIndex(
        (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
      );
      if (bestHeaderIdx < 0) return;
    }

    const rawHeaderRow = Array.isArray(matrix[bestHeaderIdx]) ? matrix[bestHeaderIdx] : [];
    const headerNames: string[] = [];
    const usedHeaderCounts = new Map<string, number>();

    rawHeaderRow.forEach((cell, colIdx) => {
      const base = String(cell ?? '').trim() || `COL_${colIdx + 1}`;
      const count = usedHeaderCounts.get(base) || 0;
      usedHeaderCounts.set(base, count + 1);
      headerNames.push(count === 0 ? base : `${base}_${count + 1}`);
    });

    for (let r = bestHeaderIdx + 1; r < matrix.length; r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      const hasData = row.some((c) => String(c ?? '').trim() !== '');
      if (!hasData) continue;

      const obj: Record<string, unknown> = { __sheetName: sheet.name };
      headerNames.forEach((h, colIdx) => {
        obj[h] = colIdx < row.length && row[colIdx] !== undefined && row[colIdx] !== null ? row[colIdx] : '';
      });
      collected.push(obj);
    }
  });

  return collected;
}

function formatExcelDateIfSerial(rawVal: string): string {
  const trimmed = rawVal.trim();
  if (!trimmed) return '';
  if (/^\d{5}$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial >= 18000 && serial <= 80000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      if (!Number.isNaN(dt.getTime())) {
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const yyyy = dt.getUTCFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
    }
  }
  return trimmed;
}

function resolvePejabatIdFromCell(cellVal: string, pejabatList: Pejabat[]): string {
  const clean = cellVal.trim();
  if (!clean) return '';
  const byId = pejabatList.find((p) => String(p.ID).trim().toLowerCase() === clean.toLowerCase());
  if (byId) return byId.ID;
  const cleanLower = clean.toLowerCase();
  const byName = pejabatList.find(
    (p) =>
      String(p.Nama_Lengkap || '').trim().toLowerCase() === cleanLower ||
      String(p.Nama_Lengkap || '').trim().toLowerCase().includes(cleanLower)
  );
  return byName ? byName.ID : clean;
}

function inferStudentJenjang(
  rawJg: string,
  sheetName: string,
  kelas: string,
  fallbackJenjang: Jenjang
): { jenjang: Jenjang; explicit: boolean } {
  const jgUpper = rawJg.toUpperCase();
  if (jgUpper.includes('SRMA') || /\bSMA\b|\bMA\b|\bSMK\b/.test(jgUpper)) {
    return { jenjang: 'SRMA', explicit: true };
  }
  if (jgUpper.includes('SRMP') || /\bSMP\b|\bMTS\b/.test(jgUpper)) {
    return { jenjang: 'SRMP', explicit: true };
  }

  const sheetUpper = sheetName.toUpperCase();
  if (sheetUpper.includes('SRMA') || /\bSMA\b/.test(sheetUpper)) {
    return { jenjang: 'SRMA', explicit: true };
  }
  if (sheetUpper.includes('SRMP') || /\bSMP\b/.test(sheetUpper)) {
    return { jenjang: 'SRMP', explicit: true };
  }

  const kUpper = kelas.toUpperCase().trim();
  if (/^(XII|XI|X|10|11|12)(\b|[-/\s])/.test(kUpper)) {
    return { jenjang: 'SRMA', explicit: true };
  }
  if (/^(IX|VIII|VII|9|8|7)(\b|[-/\s])/.test(kUpper)) {
    return { jenjang: 'SRMP', explicit: true };
  }

  return { jenjang: fallbackJenjang, explicit: false };
}

function normalizeJenisKelamin(rawJk: string): string {
  const v = rawJk.trim().toUpperCase();
  if (!v) return '';
  if (v === 'L' || v === 'LK' || v === 'LAKI' || v.includes('LAKI') || v === 'PRIA' || v === 'M') {
    return 'Laki-laki';
  }
  if (v === 'P' || v === 'PR' || v.includes('PEREMPUAN') || v === 'WANITA' || v === 'F') {
    return 'Perempuan';
  }
  return rawJk.trim();
}

export function mergeImportedSiswaRows(
  existing: Siswa[],
  rows: Record<string, unknown>[],
  pejabatList: Pejabat[],
  options?: { defaultJenjang?: Jenjang }
): {
  nextSiswa: Siswa[];
  added: number;
  updated: number;
  skipped: number;
} {
  const fallbackJenjang: Jenjang = options?.defaultJenjang === 'SRMA' ? 'SRMA' : 'SRMP';
  const list = existing.map((s) => ({ ...s }));
  const usedNis = new Set(list.map((s) => String(s.NIS).trim()).filter(Boolean));
  let autoSeq = 2026001;
  while (usedNis.has(String(autoSeq))) autoSeq++;

  let added = 0;
  let updated = 0;
  let skipped = 0;

  rows.forEach((raw) => {
    const normMap = new Map<string, string>();
    Object.entries(raw || {}).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      const val = String(v).trim();
      if (val === '') return;
      const nk = normalizeExcelHeader(k);
      if (nk && !normMap.has(nk)) normMap.set(nk, val);
    });

    const getField = (...keys: string[]): string => {
      for (const k of keys) {
        if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
          return String(raw[k]).trim();
        }
        const nk = normalizeExcelHeader(k);
        if (normMap.has(nk)) return normMap.get(nk)!;
      }
      return '';
    };

    const namaSiswa = getField(
      'Nama_Siswa',
      'Nama Siswa',
      'Nama_Peserta_Didik',
      'Nama Peserta Didik',
      'Peserta_Didik',
      'Peserta Didik',
      'Nama_Lengkap',
      'Nama Lengkap',
      'Nama_Murid',
      'Nama Murid',
      'Nama_Anak',
      'Nama'
    );

    const nisn = getField('NISN', 'No_NISN', 'Nomor_NISN');
    const nik = getField('NIK', 'No_NIK', 'No_KTP');
    let nis = getField(
      'NIS',
      'No_Induk',
      'Nomor_Induk',
      'No_Induk_Siswa',
      'NIPD',
      'NIS_Lokal',
      'NIS_Siswa',
      'ID_Siswa',
      'NIS_NISN'
    );

    const namaLower = namaSiswa.toLowerCase();
    const isNoiseRow =
      (!namaSiswa && !nis && !nisn && !nik) ||
      ['jumlah', 'total', 'rata-rata', 'nama siswa', 'nama peserta didik', 'nama lengkap'].includes(namaLower);

    if (isNoiseRow) {
      skipped++;
      return;
    }

    if (!nis) {
      if (nisn) {
        nis = nisn;
      } else if (nik) {
        nis = nik;
      } else {
        while (usedNis.has(String(autoSeq))) autoSeq++;
        nis = String(autoSeq++);
      }
    }

    const sheetName = String(raw.__sheetName || '');
    const kelas = getField('Kelas', 'Rombel', 'Rombel_Saat_Ini', 'Kelas_Rombel');
    const { jenjang, explicit: hasExplicitJenjang } = inferStudentJenjang(
      getField('Jenjang', 'Jenjang_Pendidikan', 'Program', 'Unit', 'Tingkat_Satuan', 'Satuan_Pendidikan'),
      sheetName,
      kelas,
      fallbackJenjang
    );

    const rawTtl = getField('TTL', 'Tempat_Tanggal_Lahir', 'Tempat_Tgl_Lahir');
    const tmpLahir = getField('Tempat_Lahir', 'Tmp_Lahir');
    const tglLahir = formatExcelDateIfSerial(getField('Tanggal_Lahir', 'Tgl_Lahir'));
    const ttl = rawTtl || [tmpLahir, tglLahir].filter(Boolean).join(', ');

    const jk = normalizeJenisKelamin(getField('JK', 'Jenis_Kelamin', 'Kelamin', 'Gender', 'L_P'));
    const agama = getField('Agama', 'Kepercayaan');
    const kamar = getField('Kamar', 'Kamar_Asrama', 'Asrama', 'Nama_Kamar', 'No_Kamar', 'Ruang');
    const alamat = getField('Alamat', 'Alamat_Lengkap', 'Alamat_Rumah', 'Domisili', 'Alamat_Tinggal');
    const namaOrtu = getField(
      'Nama_Ortu',
      'Orang_Tua',
      'Nama_Orang_Tua',
      'Nama_Orang_Tua_Wali',
      'Nama_Wali',
      'Wali_Murid',
      'Nama_Ayah',
      'Nama_Ibu'
    );
    const idWaliAsuh = resolvePejabatIdFromCell(
      getField('ID_Wali_Asuh', 'Wali_Asuh', 'Nama_Wali_Asuh', 'Pembina_Kamar', 'Pembina'),
      pejabatList
    );
    const idWaliAsrama = resolvePejabatIdFromCell(
      getField('ID_Wali_Asrama', 'Wali_Asrama', 'Nama_Wali_Asrama'),
      pejabatList
    );
    const fotoUrl = getField('Foto_URL', 'Foto', 'Pas_Foto', 'URL_Foto');

    let existingIdx = list.findIndex((s) => String(s.NIS).trim() === nis);
    if (existingIdx < 0 && nisn) {
      existingIdx = list.findIndex((s) => String(s.NISN || '').trim() === nisn);
    }

    if (existingIdx >= 0) {
      const prev = list[existingIdx];
      list[existingIdx] = {
        ...prev,
        NIS: prev.NIS || nis,
        NISN: nisn || prev.NISN,
        NIK: nik || prev.NIK,
        Nama_Siswa: namaSiswa || prev.Nama_Siswa,
        TTL: ttl || prev.TTL,
        JK: jk || prev.JK || 'Laki-laki',
        Agama: agama || prev.Agama || 'Islam',
        Kelas: kelas || prev.Kelas,
        Kamar: kamar || prev.Kamar,
        Alamat: alamat || prev.Alamat,
        Nama_Ortu: namaOrtu || prev.Nama_Ortu,
        ID_Wali_Asuh: idWaliAsuh || prev.ID_Wali_Asuh,
        ID_Wali_Asrama: idWaliAsrama || prev.ID_Wali_Asrama,
        Jenjang: hasExplicitJenjang ? jenjang : prev.Jenjang,
        Foto_URL: fotoUrl || prev.Foto_URL,
      };
      updated++;
    } else {
      usedNis.add(nis);
      list.push({
        NIS: nis,
        NISN: nisn,
        NIK: nik,
        Nama_Siswa: namaSiswa || `Peserta Didik ${nis}`,
        TTL: ttl,
        JK: jk || 'Laki-laki',
        Agama: agama || 'Islam',
        Kelas: kelas,
        Kamar: kamar,
        Alamat: alamat,
        Nama_Ortu: namaOrtu,
        ID_Wali_Asuh: idWaliAsuh,
        ID_Wali_Asrama: idWaliAsrama,
        Jenjang: jenjang,
        Foto_URL: fotoUrl,
      });
      added++;
    }
  });

  return { nextSiswa: list, added, updated, skipped };
}

export function mergeImportedPejabatRows(
  existingPejabat: Pejabat[],
  existingAkunList: AkunPengguna[],
  rows: Record<string, unknown>[]
): {
  nextPejabat: Pejabat[];
  nextAkunList: AkunPengguna[];
  added: number;
  updated: number;
  skipped: number;
} {
  const list = existingPejabat.map((p) => ({ ...p }));
  let akunList = existingAkunList.map((a) => ({ ...a }));
  let added = 0;
  let updated = 0;
  let skipped = 0;

  rows.forEach((raw, idx) => {
    const normMap = new Map<string, string>();
    Object.entries(raw || {}).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      const val = String(v).trim();
      if (val === '') return;
      const nk = normalizeExcelHeader(k);
      if (nk && !normMap.has(nk)) normMap.set(nk, val);
    });
    const getField = (...keys: string[]): string => {
      for (const k of keys) {
        if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
          return String(raw[k]).trim();
        }
        const nk = normalizeExcelHeader(k);
        if (normMap.has(nk)) return normMap.get(nk)!;
      }
      return '';
    };

    const nama = getField(
      'Nama_Lengkap',
      'Nama Lengkap',
      'Nama_Pejabat',
      'Nama Pejabat',
      'Nama_Pembina',
      'Nama Pembina',
      'Nama'
    );
    const namaLower = nama.toLowerCase();
    if (
      !nama ||
      ['nama lengkap', 'nama pejabat', 'nama pembina', 'jumlah', 'total'].includes(namaLower)
    ) {
      skipped++;
      return;
    }

    const jabatan =
      getField('Jabatan', 'Jabatan_Struktural', 'Jabatan Struktural', 'Role') || 'Wali Asuh SRMP';
    const nip = getField('NIP', 'NIP_NIY', 'NIP / NIY');
    const ket = getField('Keterangan_Tambahan', 'Keterangan', 'Unit', 'Unit_Kerja', 'Unit Kerja');
    let rawId = getField('ID', 'Id', 'Kode', 'ID_Pejabat');

    let existingIdx = rawId
      ? list.findIndex((p) => String(p.ID).trim().toLowerCase() === rawId.toLowerCase())
      : -1;
    if (existingIdx < 0 && nip && nip !== '-') {
      existingIdx = list.findIndex(
        (p) => String(p.NIP || p.NIP_NIY || '').trim().toLowerCase() === nip.toLowerCase()
      );
    }
    if (existingIdx < 0 && !rawId) {
      existingIdx = list.findIndex(
        (p) =>
          p.Nama_Lengkap.trim().toLowerCase() === namaLower &&
          p.Jabatan.trim().toLowerCase() === jabatan.toLowerCase()
      );
    }

    if (existingIdx >= 0) {
      const prev = list[existingIdx];
      const resolvedId = prev.ID;
      list[existingIdx] = {
        ...prev,
        ID: resolvedId,
        Jabatan: jabatan || prev.Jabatan,
        Nama_Lengkap: nama || prev.Nama_Lengkap,
        NIP: nip || prev.NIP || '',
        Keterangan_Tambahan: ket || prev.Keterangan_Tambahan || '',
      };
      akunList = akunList.map((a) =>
        a.ID_Pejabat === resolvedId && a.Role !== 'ADMIN'
          ? { ...a, Nama_Tampilan: nama }
          : a
      );
      updated++;
    } else {
      if (!rawId) {
        const used = new Set(list.map((p) => p.ID));
        let seq = (Date.now() + idx) % 100000;
        rawId = `PJ-${seq}`;
        while (used.has(rawId)) {
          seq++;
          rawId = `PJ-${seq}`;
        }
      }
      list.push({
        ID: rawId,
        Jabatan: jabatan,
        Nama_Lengkap: nama,
        NIP: nip,
        Keterangan_Tambahan: ket,
      });
      added++;
    }
  });

  return { nextPejabat: list, nextAkunList: akunList, added, updated, skipped };
}

function normalizeImportedRole(rawRole: string): AkunPengguna['Role'] {
  const r = rawRole.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (r.includes('ADMIN')) return 'ADMIN';
  if (r.includes('WAKASEK')) return 'WAKASEK';
  if (r.includes('KEPALA') || r.includes('KEPSEK')) return 'KEPALA_SEKOLAH';
  if (r.includes('ASRAMA')) return 'WALI_ASRAMA';
  return 'WALI_ASUH';
}

export function mergeImportedAkunRows(
  existingAkunList: AkunPengguna[],
  pejabatList: Pejabat[],
  rows: Record<string, unknown>[]
): {
  nextAkunList: AkunPengguna[];
  added: number;
  updated: number;
  skipped: number;
} {
  const list = existingAkunList.map((a) => ({ ...a }));
  let added = 0;
  let updated = 0;
  let skipped = 0;

  rows.forEach((raw) => {
    const normMap = new Map<string, string>();
    Object.entries(raw || {}).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      const val = String(v).trim();
      if (val === '') return;
      const nk = normalizeExcelHeader(k);
      if (nk && !normMap.has(nk)) normMap.set(nk, val);
    });
    const getField = (...keys: string[]): string => {
      for (const k of keys) {
        if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
          return String(raw[k]).trim();
        }
        const nk = normalizeExcelHeader(k);
        if (normMap.has(nk)) return normMap.get(nk)!;
      }
      return '';
    };

    const username = getField('Username', 'User', 'Akun');
    const userLower = username.toLowerCase();
    if (!username || ['username', 'user', 'jumlah', 'total'].includes(userLower)) {
      skipped++;
      return;
    }

    const rawPassword = getField('Password', 'Kata_Sandi', 'Kata Sandi', 'Sandi');
    const rawRole = getField('Role', 'Hak_Akses', 'Hak Akses', 'Peran');
    const rawPejabatCell = getField('ID_Pejabat', 'Id_Pejabat', 'Pejabat', 'Nama_Pejabat', 'Nama Pejabat');
    const resolvedPejabatId = rawPejabatCell
      ? resolvePejabatIdFromCell(rawPejabatCell, pejabatList)
      : '';
    const linkedPejabat = pejabatList.find((p) => p.ID === resolvedPejabatId);
    const rawNama = getField('Nama_Tampilan', 'Nama Tampilan', 'Nama_Lengkap', 'Nama Lengkap', 'Nama');
    const rawStatus = getField('Status', 'Status_Akun', 'Status Akun');
    const normalizedStatus =
      rawStatus.toLowerCase().includes('non') ? 'Non-Aktif' : rawStatus ? 'Aktif' : '';

    const existingIdx = list.findIndex(
      (a) => a.Username.trim().toLowerCase() === userLower
    );

    if (existingIdx >= 0) {
      const prev = list[existingIdx];
      list[existingIdx] = {
        ...prev,
        Password: rawPassword || prev.Password || '123456',
        Role: rawRole ? normalizeImportedRole(rawRole) : prev.Role,
        ID_Pejabat: resolvedPejabatId || prev.ID_Pejabat || '',
        Nama_Tampilan:
          rawNama || linkedPejabat?.Nama_Lengkap || prev.Nama_Tampilan || prev.Username,
        Status: normalizedStatus || prev.Status || 'Aktif',
      };
      updated++;
    } else {
      list.push({
        Username: username,
        Password: rawPassword || '123456',
        Role: rawRole ? normalizeImportedRole(rawRole) : 'WALI_ASUH',
        ID_Pejabat: resolvedPejabatId,
        Nama_Tampilan: rawNama || linkedPejabat?.Nama_Lengkap || username,
        Status: normalizedStatus || 'Aktif',
      });
      added++;
    }
  });

  return { nextAkunList: list, added, updated, skipped };
}



