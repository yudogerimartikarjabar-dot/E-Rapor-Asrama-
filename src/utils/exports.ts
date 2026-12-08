import * as XLSX from 'xlsx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { AkunPengguna, Indikator, Pejabat, RekapSiswaItem, Siswa } from '../types/erapor';

export interface PaperConfig {
  name: 'A4' | 'F4' | 'Legal';
  cssSize: string;
  jsPdfFormat: 'a4' | 'legal' | [number, number];
  wordW: string;
  wordH: string;
}

export function getPaperConfig(size: string): PaperConfig {
  if (size === 'F4') {
    return {
      name: 'F4',
      cssSize: '215mm 330mm',
      jsPdfFormat: [215, 330],
      wordW: '21.5cm',
      wordH: '33.0cm',
    };
  }
  if (size === 'Legal') {
    return {
      name: 'Legal',
      cssSize: 'legal portrait',
      jsPdfFormat: 'legal',
      wordW: '21.6cm',
      wordH: '35.6cm',
    };
  }
  return {
    name: 'A4',
    cssSize: 'A4 portrait',
    jsPdfFormat: 'a4',
    wordW: '21.0cm',
    wordH: '29.7cm',
  };
}

export function downloadExcelTemplate(type: 'pejabat' | 'akun' | 'siswa' | 'indikator'): void {
  let headers: string[] = [];
  let sample: Array<Array<string | number>> = [];
  let fileName = '';

  if (type === 'pejabat') {
    headers = ['ID', 'Jabatan', 'Nama_Lengkap', 'NIP', 'Keterangan_Tambahan'];
    sample = [['PJ-10', 'Wali Asuh SRMP', 'Dian Permata, S.Pd.', '199401012020122001', 'Kamar A4']];
    fileName = 'Template_Pejabat_Asrama.xlsx';
  } else if (type === 'akun') {
    headers = ['Username', 'Password', 'Role', 'ID_Pejabat', 'Nama_Tampilan', 'Status'];
    sample = [['dian', '123456', 'WALI_ASUH', 'PJ-10', 'Dian Permata, S.Pd.', 'Aktif']];
    fileName = 'Template_Akun_Pengguna.xlsx';
  } else if (type === 'indikator') {
    headers = [
      'Jenjang',
      'No',
      'Kode_Aspek',
      'Aspek',
      'Sub_Aspek',
      'Indikator',
      'Desc_4',
      'Desc_3',
      'Desc_2',
      'Desc_1',
    ];
    sample = [
      [
        'SRMP',
        1,
        '1',
        '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama',
        'a. Kehadiran dan Kepatuhan Jadwal Harian',
        'Melaksanakan aktivitas sesuai jadwal',
        'Selalu melaksanakan seluruh aktivitas sesuai jadwal secara konsisten, tepat waktu, dan menjadi teladan.',
        'Umumnya melaksanakan aktivitas sesuai jadwal secara tepat waktu dan tertib.',
        'Kadang melaksanakan aktivitas sesuai jadwal, namun masih sering terlambat atau perlu diingatkan.',
        'Tidak melaksanakan aktivitas sesuai jadwal dan sering terlambat tanpa alasan.',
      ],
      [
        'SRMA',
        1,
        '1',
        '1. Disiplin, Tanggung Jawab dan Ketaatan Aturan Asrama',
        'a. Kehadiran dan Ketepatan Waktu',
        'Mengikuti kegiatan belajar dan asrama tepat waktu',
        'Selalu hadir sebelum waktu dimulai dengan kesiapan penuh dan menjadi teladan ketepatan waktu.',
        'Hadir tepat waktu pada sebagian besar kegiatan belajar maupun asrama dengan tertib.',
        'Terkadang terlambat mengikuti kegiatan belajar atau asrama sehingga perlu diingatkan.',
        'Sering terlambat atau tidak hadir tanpa alasan yang sah dalam kegiatan asrama.',
      ],
    ];
    fileName = 'Template_Master_Indikator_SRMP_SRMA.xlsx';
  } else {
    headers = [
      'Jenjang',
      'NIS',
      'NISN',
      'NIK',
      'Nama_Siswa',
      'TTL',
      'JK',
      'Agama',
      'Kelas',
      'Kamar',
      'Alamat',
      'Nama_Ortu',
      'ID_Wali_Asuh',
      'ID_Wali_Asrama',
    ];
    sample = [
      [
        'SRMP',
        '2026010',
        '0089911223',
        '3273011001120010',
        'Bagas Pratama',
        'Bandung, 10 Januari 2012',
        'Laki-laki',
        'Islam',
        'VII-B',
        'Kamar A2',
        'Jl. Melati No. 5',
        'Surya Saputra',
        'PJ-05',
        'PJ-03',
      ],
    ];
    fileName = 'Template_Peserta_Didik_SRMP_SRMA.xlsx';
  }

  const ws = XLSX.utils.aoa_to_sheet([headers, ...sample]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, fileName);
}

export function exportDatabaseTableExcel(
  type: 'pejabat' | 'akun' | 'siswa' | 'indikator',
  data: { pejabat: Pejabat[]; akunList: AkunPengguna[]; siswa: Siswa[]; indikator?: Indikator[] },
  indikatorFilter: 'ALL' | 'SRMP' | 'SRMA' = 'ALL'
): void {
  let rows: Record<string, unknown>[] = [];
  let fileName = '';
  if (type === 'pejabat') {
    rows = data.pejabat.map((p) => ({
      ID: p.ID,
      Jabatan: p.Jabatan,
      Nama_Lengkap: p.Nama_Lengkap,
      NIP: p.NIP || p.NIP_NIY || '',
      Keterangan_Tambahan: p.Keterangan_Tambahan,
    }));
    fileName = 'Database_Pejabat_Asrama.xlsx';
  } else if (type === 'akun') {
    rows = data.akunList as unknown as Record<string, unknown>[];
    fileName = 'Database_Akun_Pengguna.xlsx';
  } else if (type === 'indikator') {
    const list = (data.indikator || [])
      .filter((i) => indikatorFilter === 'ALL' || i.Jenjang === indikatorFilter)
      .sort((a, b) => {
        if (a.Jenjang !== b.Jenjang) return a.Jenjang.localeCompare(b.Jenjang);
        return Number(a.No) - Number(b.No);
      });
    rows = list.map((i) => ({
      Jenjang: i.Jenjang,
      No: i.No,
      Kode_Aspek: i.Kode_Aspek,
      Aspek: i.Aspek,
      Sub_Aspek: i.Sub_Aspek,
      Indikator: i.Indikator,
      Desc_4: i.Desc_4,
      Desc_3: i.Desc_3,
      Desc_2: i.Desc_2,
      Desc_1: i.Desc_1,
    }));
    fileName =
      indikatorFilter === 'ALL'
        ? 'Master_Indikator_SRMP_SRMA.xlsx'
        : `Master_Indikator_${indikatorFilter}.xlsx`;
  } else {
    rows = data.siswa.map((s) => ({
      Jenjang: s.Jenjang,
      NIS: s.NIS,
      NISN: s.NISN,
      NIK: s.NIK,
      Nama_Siswa: s.Nama_Siswa,
      TTL: s.TTL,
      JK: s.JK,
      Agama: s.Agama,
      Kelas: s.Kelas,
      Kamar: s.Kamar,
      Alamat: s.Alamat,
      Nama_Ortu: s.Nama_Ortu,
      ID_Wali_Asuh: s.ID_Wali_Asuh,
      ID_Wali_Asrama: s.ID_Wali_Asrama,
      Foto_URL: s.Foto_URL && s.Foto_URL.length <= 32000 ? s.Foto_URL : '',
    }));
    fileName = 'Database_Peserta_Didik_SRMP_SRMA.xlsx';
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, fileName);
}

export function exportRekapExcel(
  rekapRows: RekapSiswaItem[],
  indCols: Array<{ no: number; label: string }>,
  filterJg: string
): void {
  const rows = rekapRows.map((r, idx) => {
    const baseRow: Record<string, unknown> = {
      Peringkat: r.Indikator_Terisi > 0 ? idx + 1 : '-',
      NISN: r.NISN || '',
      NIK: r.NIK || '',
      nama_siswa: r.Nama_Siswa,
    };
    indCols.forEach((ind) => {
      const detail = r.Indikator_Detail?.[ind.no];
      baseRow[`${ind.no}_nilai`] = detail ? detail.nilai : '-';
      baseRow[`${ind.no}_deskripsi`] = detail ? detail.deskripsi : '-';
    });
    baseRow.Total_Persentase = r.Persentase;
    baseRow.Predikat = r.Predikat;
    return baseRow;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Per_Indikator');
  XLSX.writeFile(wb, `Rekap_Per_Indikator_Asrama_${filterJg}.xlsx`);
}

export function getRekapIndicatorColumns(
  indikatorList: Indikator[],
  filterJg: string
): Array<{ no: number; label: string }> {
  const noSet = new Set<number>();
  const metaByNo: Record<number, { no: number; label: string }> = {};
  const sorted = [...indikatorList].sort((a, b) => Number(a.No) - Number(b.No));

  sorted.forEach((ind) => {
    const jg = String(ind.Jenjang || 'SRMP').toUpperCase();
    if (filterJg !== 'ALL' && jg !== filterJg) return;
    const no = Number(ind.No);
    if (!no || Number.isNaN(no)) return;
    noSet.add(no);
    if (!metaByNo[no]) {
      metaByNo[no] = {
        no,
        label: String(ind.Indikator || `Indikator ${no}`).trim(),
      };
    }
  });

  return Array.from(noSet)
    .sort((a, b) => a - b)
    .map((no) => metaByNo[no]);
}

export function compressImageFile(
  file: File,
  maxW: number,
  maxH: number,
  mime: 'image/png' | 'image/jpeg' = 'image/jpeg'
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL(mime, 0.88));
      };
      img.onerror = () => reject(new Error('Gagal memuat gambar'));
      img.src = String(e.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function buildCleanPrintableClone(element: HTMLElement): HTMLElement {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('textarea').forEach((ta) => {
    const box = document.createElement('div');
    box.style.border = '1px solid #334155';
    box.style.padding = '8px 10px';
    box.style.minHeight = '54px';
    box.style.whiteSpace = 'pre-wrap';
    box.style.fontSize = '10pt';
    box.innerText = ta.value || '-';
    ta.parentNode?.replaceChild(box, ta);
  });
  return clone;
}

export async function exportRaporToPdf(
  element: HTMLElement,
  namaSiswa: string,
  semester: string,
  paperSize: string
): Promise<void> {
  const paper = getPaperConfig(paperSize);
  const cleanName = (namaSiswa || 'Peserta_Didik').replace(/\s+/g, '_');
  const clone = buildCleanPrintableClone(element);
  clone.style.position = 'fixed';
  clone.style.left = '-9999px';
  clone.style.top = '0';
  clone.style.width = '900px';
  clone.style.background = '#ffffff';
  clone.style.padding = '24px';
  document.body.appendChild(clone);

  try {
    const canvas = await html2canvas(clone, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    const pdf = new jsPDF({
      unit: 'mm',
      format: paper.jsPdfFormat,
      orientation: 'portrait',
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 10;
    const printableW = pageWidth - margin * 2;
    const imgH = (canvas.height * printableW) / canvas.width;

    let heightLeft = imgH;
    let position = margin;
    pdf.addImage(imgData, 'JPEG', margin, position, printableW, imgH);
    heightLeft -= pageHeight - margin * 2;

    while (heightLeft > 0) {
      position = heightLeft - imgH + margin;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', margin, position, printableW, imgH);
      heightLeft -= pageHeight - margin * 2;
    }

    pdf.save(`Rapor_Asrama_${cleanName}_Semester_${semester}_${paper.name}.pdf`);
  } finally {
    document.body.removeChild(clone);
  }
}

export function exportRaporToWord(
  element: HTMLElement,
  namaSiswa: string,
  semester: string,
  paperSize: string
): void {
  const paper = getPaperConfig(paperSize);
  const cleanName = (namaSiswa || 'Peserta_Didik').replace(/\s+/g, '_');
  const clone = buildCleanPrintableClone(element);

  const header = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office'
          xmlns:w='urn:schemas-microsoft-com:office:word'
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head><meta charset='utf-8'>
    <style>
      @page Section1 { size: ${paper.wordW} ${paper.wordH}; margin: 1.5cm; }
      div.Section1 { page: Section1; font-family: Arial, sans-serif; font-size: 10pt; }
      table { border-collapse: collapse; width: 100%; margin-bottom: 10px; }
      th, td { border: 1px solid #333; padding: 5px; font-size: 9.5pt; }
      th { background-color: #1e3a8a; color: #ffffff; }
      .bg-sub-print { background-color: #dbeafe; font-weight: bold; }
      h1, h3, p { margin: 3px 0; }
    </style></head><body><div class="Section1">`;
  const footer = `</div></body></html>`;
  const sourceHTML = header + clone.innerHTML + footer;

  const blob = new Blob(['\ufeff', sourceHTML], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Rapor_Asrama_${cleanName}_Semester_${semester}_${paper.name}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
