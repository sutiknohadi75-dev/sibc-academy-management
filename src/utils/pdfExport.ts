import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import JsBarcode from 'jsbarcode';
import { SGBA_LOGO_PATH } from '../components/AcademyLogo';
import { SKILL_CATEGORY_IMAGES } from '../data/seedData';
import type {
  AttendanceLog,
  CoachAttendanceLog,
  CoachProfile,
  CustomReportParameter,
  Evaluation,
  Personnel,
  Quarter,
  SkillCategoryId,
  SkillParamKey,
  Student,
  StudentPhotoMap,
  TuitionPayment,
} from '../types';
import { ALL_SKILL_PARAM_KEYS, DEFAULT_MONTHLY_FEE, QUARTERS } from '../types';
import {
  calculateBMI,
  formatBirthDateDisplay,
  formatDynamicAge,
  formatIndonesianDate,
  getAttendancePercent,
  getAverageLevel,
  getEffectiveKuInfo,
  getLevelStyle,
  getScoreLevel,
  getSemesterFromQuarter,
  getStudentInitials,
  SKILL_CATEGORIES,
} from './calculations';

// ============================================================================
// SHARED PDF HELPERS
// ============================================================================

const NAVY: [number, number, number] = [20, 33, 87];
const RED: [number, number, number] = [200, 35, 44];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_200: [number, number, number] = [226, 232, 240];
const LIGHT_BG: [number, number, number] = [245, 247, 252];
const PINK_ACCENT: [number, number, number] = [252, 165, 165];

function sanitizeSlug(text: string): string {
  return text
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return NAVY;
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function triggerPdfDownload(doc: jsPDF, filename: string): string {
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return filename;
}

/**
 * Loads any image URL or data URL and normalizes it to a PNG data URL via canvas
 * so jsPDF can safely embed PNG, JPEG, WEBP, or SVG assets without errors.
 */
async function loadImageAsPngDataUrl(
  src: string | undefined,
  maxDim = 360
): Promise<string | null> {
  if (!src) return null;
  try {
    const resolvedUrl =
      src.startsWith('data:') || src.startsWith('blob:')
        ? src
        : typeof window !== 'undefined'
          ? new URL(src, window.location.origin).href
          : src;

    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = window.setTimeout(() => resolve(null), 5000);
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          const w = img.naturalWidth || img.width || 120;
          const h = img.naturalHeight || img.height || 120;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, cw, ch);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          // If canvas is tainted but src is already PNG/JPEG data URL, pass it through
          if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
            resolve(src);
          } else {
            resolve(null);
          }
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = resolvedUrl;
    });
  } catch {
    return null;
  }
}

/**
 * Renders a crisp scannable CODE128 barcode to PNG data URL using JsBarcode.
 */
function renderBarcodePngDataUrl(value: string, showText = true): string | null {
  try {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, value || 'SGBA', {
      format: 'CODE128',
      lineColor: '#0F172A',
      background: '#FFFFFF',
      width: 2.2,
      height: 54,
      displayValue: showText,
      fontSize: 13,
      font: 'monospace',
      fontOptions: 'bold',
      margin: 6,
    });
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function drawInitialsBadge(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  initials: string,
  subLabel = 'SGBA'
): void {
  doc.setFillColor(...NAVY);
  doc.roundedRect(x, y, w, h, 2, 2, 'F');
  doc.setDrawColor(...PINK_ACCENT);
  doc.setLineWidth(0.4);
  doc.roundedRect(x, y, w, h, 2, 2, 'S');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(8, Math.min(13, w * 0.6)));
  doc.text(initials, x + w / 2, y + h * 0.54, { align: 'center' });
  doc.setFontSize(5.5);
  doc.setTextColor(219, 234, 254);
  doc.text(subLabel, x + w / 2, y + h * 0.8, { align: 'center' });
}

function drawOfficialKopHeader(
  doc: jsPDF,
  options: {
    kicker: string;
    title: string;
    subtitle: string;
    periodText: string;
    logoDataUrl: string | null;
    rightPhotoDataUrl?: string | null;
    rightInitials?: string;
    rightSubLabel?: string;
    rightTextTop?: string;
    rightTextBottom?: string;
  }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const headerH = 31;

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, headerH, 'F');
  doc.setFillColor(...RED);
  doc.rect(0, headerH, pageWidth, 2.2, 'F');

  if (options.logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(marginX, 4.5, 22, 22, 2.5, 2.5, 'F');
      doc.addImage(options.logoDataUrl, 'PNG', marginX + 1, 5.5, 20, 20);
    } catch {
      // ignore logo error
    }
  }

  const textX = options.logoDataUrl ? marginX + 26 : marginX;
  doc.setTextColor(...PINK_ACCENT);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(options.kicker.toUpperCase(), textX, 9.2);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.text(options.title, textX, 15.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(219, 234, 254);
  doc.text(options.subtitle, textX, 21.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(191, 219, 254);
  doc.text(options.periodText, textX, 26.5);

  if (options.rightPhotoDataUrl !== undefined || options.rightInitials) {
    const photoW = 19;
    const photoH = 23;
    const photoX = pageWidth - marginX - photoW;
    const photoY = 4;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(photoX - 0.8, photoY - 0.8, photoW + 1.6, photoH + 1.6, 2.2, 2.2, 'F');
    if (options.rightPhotoDataUrl) {
      try {
        doc.addImage(options.rightPhotoDataUrl, 'PNG', photoX, photoY, photoW, photoH);
      } catch {
        drawInitialsBadge(
          doc,
          photoX,
          photoY,
          photoW,
          photoH,
          options.rightInitials || 'SG',
          options.rightSubLabel || 'SGBA'
        );
      }
    } else {
      drawInitialsBadge(
        doc,
        photoX,
        photoY,
        photoW,
        photoH,
        options.rightInitials || 'SG',
        options.rightSubLabel || 'SGBA'
      );
    }
  } else if (options.rightTextTop || options.rightTextBottom) {
    if (options.rightTextTop) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(219, 234, 254);
      doc.text(options.rightTextTop, pageWidth - marginX, 12.5, { align: 'right' });
    }
    if (options.rightTextBottom) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...PINK_ACCENT);
      doc.text(options.rightTextBottom, pageWidth - marginX, 20.5, { align: 'right' });
    }
  }

  return headerH + 2.2;
}

function addPageFooters(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `SGBA — Semen Gresik Basketball Academy · Halaman ${i} dari ${pageCount}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: 'center' }
    );
  }
}

function drawSignaturePair(
  doc: jsPDF,
  startY: number,
  left: { top: string; role: string; name: string },
  right: { top: string; role: string; name: string }
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = startY;
  if (y + 30 > pageHeight - 10) {
    doc.addPage();
    y = 22;
  }

  const leftCx = pageWidth * 0.27;
  const rightCx = pageWidth * 0.73;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_500);
  doc.text(left.top, leftCx, y, { align: 'center' });
  doc.text(right.top, rightCx, y, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text(left.role, leftCx, y + 4.8, { align: 'center' });
  doc.text(right.role, rightCx, y + 4.8, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(leftCx - 26, y + 21, leftCx + 26, y + 21);
  doc.line(rightCx - 26, y + 21, rightCx + 26, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text(left.name, leftCx, y + 25.5, { align: 'center' });
  doc.text(right.name, rightCx, y + 25.5, { align: 'center' });
}

// ============================================================================
// 1. RAPORT SISWA (A4 PORTRAIT)
// ============================================================================

export interface ReportCardPdfInput {
  student: Student;
  studentPhoto?: string;
  tahunAjaran: string;
  quarter: Quarter;
  currentEval?: Evaluation;
  quarterEvals: (Evaluation | undefined)[];
  visibleReportParams: SkillParamKey[];
  customReportParams?: CustomReportParameter[];
  permitLogs: AttendanceLog[];
}

const CATEGORY_CARTOON_MAP: Record<SkillCategoryId, string> = {
  PASS: SKILL_CATEGORY_IMAGES.passing,
  DRIBBLE: SKILL_CATEGORY_IMAGES.dribbling,
  SHOOT: SKILL_CATEGORY_IMAGES.shooting,
  ABILITY: SKILL_CATEGORY_IMAGES.ability,
  MENTALITY: SKILL_CATEGORY_IMAGES.mentality,
  CUSTOM: SKILL_CATEGORY_IMAGES.ability,
};

export async function downloadReportCardPdf(input: ReportCardPdfInput): Promise<string> {
  const {
    student,
    studentPhoto,
    tahunAjaran,
    quarter,
    currentEval,
    quarterEvals,
    visibleReportParams,
    customReportParams = [],
    permitLogs,
  } = input;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;

  const [logoDataUrl, photoDataUrl] = await Promise.all([
    loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240),
    loadImageAsPngDataUrl(studentPhoto, 260),
  ]);

  const barcodeDataUrl = renderBarcodePngDataUrl(student.nomor_id, true);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Official Student Progress Report',
    title: 'SGBA',
    subtitle: 'Semen Gresik Basketball Academy',
    periodText: `Tahun Ajaran ${tahunAjaran} · Quarter ${quarter} (${getSemesterFromQuarter(quarter)})`,
    logoDataUrl,
    rightPhotoDataUrl: photoDataUrl,
    rightInitials: getStudentInitials(student.nama),
    rightSubLabel: 'ATLET',
  });

  y += 4.5;

  // Biodata + Barcode Box
  const activeParamSet = new Set(
    visibleReportParams.length > 0 || customReportParams.some((p) => p.visible)
      ? visibleReportParams
      : ALL_SKILL_PARAM_KEYS
  );

  interface PdfParamItem {
    id: string;
    shortLabel: string;
    isCustom: boolean;
    builtInKey?: SkillParamKey;
  }
  interface PdfCategoryGroup {
    id: SkillCategoryId;
    label: string;
    params: PdfParamItem[];
  }

  const getItemScore = (ev: Evaluation | undefined, item: PdfParamItem): number => {
    if (!ev) return 0;
    if (item.isCustom) return Number(ev.custom_scores?.[item.id] ?? 0) || 0;
    return item.builtInKey ? Number(ev[item.builtInKey] || 0) : 0;
  };

  const visibleCategories: PdfCategoryGroup[] = SKILL_CATEGORIES.map((cat) => ({
    id: cat.id as SkillCategoryId,
    label: cat.label,
    params: [
      ...cat.params
        .filter((p) => activeParamSet.has(p.key))
        .map((p) => ({
          id: p.key,
          shortLabel: p.shortLabel,
          isCustom: false,
          builtInKey: p.key,
        })),
      ...customReportParams
        .filter((cp) => cp.visible && cp.category === cat.id)
        .map((cp) => ({
          id: cp.id,
          shortLabel: cp.shortLabel,
          isCustom: true,
        })),
    ],
  })).filter((cat) => cat.params.length > 0);

  const standaloneCustomParams: PdfParamItem[] = customReportParams
    .filter((cp) => cp.visible && cp.category === 'CUSTOM')
    .map((cp) => ({
      id: cp.id,
      shortLabel: cp.shortLabel,
      isCustom: true,
    }));
  if (standaloneCustomParams.length > 0) {
    visibleCategories.push({
      id: 'CUSTOM',
      label: 'TAMBAHAN',
      params: standaloneCustomParams,
    });
  }

  const visibleItems = visibleCategories.flatMap((c) => c.params);

  const maxVisiblePoints = visibleItems.length * 10;
  const totalVisiblePoints = currentEval
    ? visibleItems.reduce((sum, item) => sum + getItemScore(currentEval, item), 0)
    : 0;
  const avgScore =
    currentEval && visibleItems.length > 0 ? totalVisiblePoints / visibleItems.length : 0;
  const overallLevel = currentEval ? getAverageLevel(avgScore) : 'BEGINNER';
  const overallStyle = getLevelStyle(overallLevel);
  const attendancePct = currentEval
    ? getAttendancePercent(currentEval.jumlah_hadir, currentEval.jumlah_jadwal)
    : 0;

  const bioH = 26;
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentW, bioH, 2.5, 2.5, 'FD');

  const bioLeftW = contentW - 50;
  const col1X = marginX + 3.5;
  const col2X = marginX + 44;
  const col3X = marginX + 94;

  const drawField = (x: number, fy: number, label: string, val: string, color = SLATE_900) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_500);
    doc.text(label, x, fy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...color);
    doc.text(val, x, fy + 3.8);
  };

  drawField(col1X, y + 4.8, 'No Induk', student.nomor_id, NAVY);
  drawField(col2X, y + 4.8, 'Nama Lengkap', student.nama.slice(0, 34), SLATE_900);
  const kuInfoPdf = getEffectiveKuInfo(student);
  const jerseyBadge = [
    student.nomor_punggung ? `#${student.nomor_punggung}` : '-',
    student.nama_jersey || '',
    student.size_jersey ? `(${student.size_jersey})` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const birthPdfLabel = student.tanggal_lahir
    ? formatBirthDateDisplay(student.tanggal_lahir)
    : student.tahun_kelahiran > 1920
      ? `Th. ${student.tahun_kelahiran}`
      : 'Belum diatur';
  drawField(
    col1X,
    y + 13.2,
    'Jersey / Usia',
    `${jerseyBadge} · ${formatDynamicAge(
      student.tanggal_lahir,
      new Date(),
      '-',
      student.tahun_kelahiran
    )} (${birthPdfLabel})`
  );
  drawField(
    col2X,
    y + 13.2,
    'Kelas / Kelompok (KU)',
    `${student.kelas ? `${student.kelas} · ` : ''}${student.kelompok}${kuInfoPdf.effectiveKu !== '-' ? ` · ${kuInfoPdf.effectiveKu}` : ''} (${student.gender})`,
    RED
  );
  drawField(col3X, y + 13.2, 'Posisi Pemain', student.posisi || 'Belum diatur', NAVY);

  doc.setDrawColor(...SLATE_200);
  doc.line(marginX + 3, y + 19.6, marginX + bioLeftW - 2, y + 19.6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_700);
  const absensiStr = currentEval
    ? `Absensi: ${currentEval.jumlah_hadir}/${currentEval.jumlah_jadwal} (${attendancePct}%) · Telat ${currentEval.keterlambatan}x · Absensi Izin: ${permitLogs.length}x`
    : `Absensi: Belum dinilai · Absensi Izin: ${permitLogs.length}x`;
  doc.text(absensiStr, col1X, y + 23.6);

  // Barcode on right side of biodata box
  doc.setDrawColor(...SLATE_200);
  doc.line(marginX + bioLeftW, y + 2.5, marginX + bioLeftW, y + bioH - 2.5);
  if (barcodeDataUrl) {
    try {
      doc.addImage(barcodeDataUrl, 'PNG', marginX + bioLeftW + 3, y + 4.5, 44, 17);
    } catch {
      // ignore
    }
  }

  y += bioH + 4;

  // Load cartoon illustrations for active categories
  const cartoonDataUrls = new Map<string, string | null>();
  await Promise.all(
    visibleCategories.map(async (cat) => {
      const img = await loadImageAsPngDataUrl(CATEGORY_CARTOON_MAP[cat.id], 120);
      cartoonDataUrls.set(cat.id, img);
    })
  );

  // Build Skill Table Rows
  interface SkillRowMeta {
    score: number;
    colorHex: string;
    categoryId: string;
    isFirstInCat: boolean;
    catRowCount: number;
  }
  const rowMetas: SkillRowMeta[] = [];
  const tableBody: (string | { content: string; rowSpan?: number; styles?: Record<string, unknown> })[][] = [];

  visibleCategories.forEach((cat) => {
    const qTrend = QUARTERS.map((q, idx) => {
      const ev = quarterEvals[idx];
      if (!ev || cat.params.length === 0) return `${q}: -`;
      const catAvg =
        cat.params.reduce((sum, p) => sum + getItemScore(ev, p), 0) / cat.params.length;
      return `${q}: ${catAvg.toFixed(1)}`;
    }).join('\n');

    cat.params.forEach((param, pIdx) => {
      const score = getItemScore(currentEval, param);
      const level = getScoreLevel(score);
      const style = getLevelStyle(level);

      rowMetas.push({
        score,
        colorHex: style.hex,
        categoryId: cat.id,
        isFirstInCat: pIdx === 0,
        catRowCount: cat.params.length,
      });

      const row: (string | { content: string; rowSpan?: number; styles?: Record<string, unknown> })[] = [];
      if (pIdx === 0) {
        row.push({
          content: cat.label,
          rowSpan: cat.params.length,
          styles: {
            halign: 'center',
            valign: 'bottom',
            fontStyle: 'bold',
            textColor: NAVY,
            fillColor: [248, 250, 252],
          },
        });
      }
      row.push(param.shortLabel);
      row.push(''); // Visual score bar rendered in didDrawCell
      row.push(currentEval ? `${score} / 10` : '-');
      row.push(currentEval ? level : '-');
      if (pIdx === 0) {
        row.push({
          content: qTrend,
          rowSpan: cat.params.length,
          styles: {
            halign: 'center',
            valign: 'middle',
            fontSize: 6.8,
            textColor: SLATE_700,
            fillColor: [255, 255, 255],
          },
        });
      }
      tableBody.push(row);
    });
  });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['KATEGORI', 'PARAMETER', 'GRAFIK SKOR (0 – 10)', 'SKOR', 'LEVEL', 'TREN Q1–Q4']],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      valign: 'middle',
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.3,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 33, fontStyle: 'bold' },
      2: { cellWidth: 66 },
      3: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 24, halign: 'center', fontStyle: 'bold', fontSize: 6.8 },
      5: { cellWidth: 23, halign: 'center' },
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      const meta = rowMetas[data.row.index];
      if (!meta) return;

      // Draw cartoon thumbnail in Kategori cell (column 0) if tall enough
      if (data.column.index === 0 && meta.isFirstInCat) {
        const imgUrl = cartoonDataUrls.get(meta.categoryId);
        if (imgUrl && data.cell.height >= 12) {
          const size = Math.min(11, data.cell.height - 5.5);
          const ix = data.cell.x + (data.cell.width - size) / 2;
          const iy = data.cell.y + 1.5;
          try {
            doc.addImage(imgUrl, 'PNG', ix, iy, size, size);
          } catch {
            // ignore
          }
        }
      }

      // Draw horizontal skill progress bar in column 2
      if (data.column.index === 2) {
        const barX = data.cell.x + 2;
        const barW = data.cell.width - 4;
        const barH = 3.8;
        const barY = data.cell.y + (data.cell.height - barH) / 2;
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(barX, barY, barW, barH, 1, 1, 'F');
        if (currentEval && meta.score > 0) {
          const fillW = Math.max(2, (Math.min(10, meta.score) / 10) * barW);
          const rgb = hexToRgb(meta.colorHex);
          doc.setFillColor(...rgb);
          doc.roundedRect(barX, barY, fillW, barH, 1, 1, 'F');
        }
      }
    },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 60) + 3;

  // Overall Skill Category Bar
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, y, contentW, 9.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('SKILL CATEGORY', marginX + 4, y + 6);

  const badgeText = currentEval
    ? `${overallLevel} (${totalVisiblePoints}/${maxVisiblePoints} Poin)`
    : 'BELUM TERSEDIA';
  const badgeRgb = currentEval ? hexToRgb(overallStyle.hex) : [71, 85, 105] as [number, number, number];
  doc.setFillColor(...badgeRgb);
  doc.roundedRect(marginX + 42, y + 1.7, 66, 6.2, 1.5, 1.5, 'F');
  doc.setFontSize(7.8);
  doc.text(badgeText, marginX + 75, y + 5.8, { align: 'center' });

  if (currentEval) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Rata-rata: ${avgScore.toFixed(2)} / 10.00 (${visibleItems.length} parameter)`,
      marginX + contentW - 4,
      y + 6,
      { align: 'right' }
    );
  }

  y += 13;

  // Nutrition, Permit & Character Section
  if (y + 46 > pageHeight - 16) {
    doc.addPage();
    y = 16;
  }

  doc.setFillColor(...NAVY);
  doc.roundedRect(marginX, y, contentW, 7.5, 1.8, 1.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('NUTRITION, PERMIT RECORD & CHARACTER DEVELOPMENT', marginX + 3.5, y + 5.1);
  y += 10;

  const displayHeight = currentEval?.tinggi_cm || student.tinggi_cm || 0;
  const displayWeight = currentEval?.berat_kg || student.berat_kg || 0;
  const bmi = calculateBMI(displayHeight, displayWeight);

  const leftBoxW = 66;
  const rightBoxW = contentW - leftBoxW - 4;
  const boxStartY = y;

  // Left: Physical & BMI box
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...SLATE_200);
  doc.roundedRect(marginX, boxStartY, leftBoxW, 33, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('GRAFIK NUTRITION & BMI', marginX + 3.5, boxStartY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_700);
  doc.text('Tinggi Badan', marginX + 3.5, boxStartY + 11);
  doc.setFont('helvetica', 'bold');
  doc.text(`${displayHeight || '-'} Cm`, marginX + leftBoxW - 3.5, boxStartY + 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text('Berat Badan', marginX + 3.5, boxStartY + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`${displayWeight || '-'} Kg`, marginX + leftBoxW - 3.5, boxStartY + 16.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text('BMI', marginX + 3.5, boxStartY + 22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...RED);
  doc.text(`${bmi.value || '-'} (${bmi.label})`, marginX + leftBoxW - 3.5, boxStartY + 22, {
    align: 'right',
  });

  // BMI color scale bar
  const scaleX = marginX + 3.5;
  const scaleW = leftBoxW - 7;
  const scaleY = boxStartY + 26;
  doc.setFillColor(251, 191, 36);
  doc.rect(scaleX, scaleY, scaleW * 0.25, 2.2, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(scaleX + scaleW * 0.25, scaleY, scaleW * 0.38, 2.2, 'F');
  doc.setFillColor(239, 68, 68);
  doc.rect(scaleX + scaleW * 0.63, scaleY, scaleW * 0.37, 2.2, 'F');
  if (bmi.value > 0) {
    const pct = Math.max(0.04, Math.min(0.96, (bmi.value - 12) / 18));
    doc.setFillColor(...SLATE_900);
    doc.circle(scaleX + scaleW * pct, scaleY + 1.1, 1.6, 'F');
  }

  // Right: Nutrition + Character + Permit Notes
  const rightX = marginX + leftBoxW + 4;
  let rightY = boxStartY;

  const nutritionLines = doc.splitTextToSize(bmi.guidance, rightBoxW - 6);
  const nutH = Math.max(13, 6 + nutritionLines.length * 3.5);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...SLATE_200);
  doc.roundedRect(rightX, rightY, rightBoxW, nutH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...RED);
  doc.text('NUTRITION', rightX + 3, rightY + 4.3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_700);
  doc.text(nutritionLines.slice(0, 3), rightX + 3, rightY + 8.3);
  rightY += nutH + 2.5;

  const coachNote =
    currentEval?.catatan_coach ||
    'Belum ada catatan karakter khusus dari pelatih untuk quarter ini.';
  const charLines = doc.splitTextToSize(coachNote, rightBoxW - 6);
  const charH = Math.max(13, 6 + charLines.length * 3.5);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...SLATE_200);
  doc.roundedRect(rightX, rightY, rightBoxW, charH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...NAVY);
  doc.text('CHARACTER & CATATAN PELATIH', rightX + 3, rightY + 4.3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_700);
  doc.text(charLines.slice(0, 4), rightX + 3, rightY + 8.3);
  rightY += charH + 2.5;

  if (permitLogs.length > 0) {
    const permitText = permitLogs
      .slice(0, 3)
      .map(
        (pl) =>
          `• ${pl.tanggal}: ${pl.alasan_izin || 'Izin'}${pl.catatan_izin ? ` (${pl.catatan_izin})` : ''}`
      );
    const permH = Math.max(12, 6 + permitText.length * 3.6);
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(186, 230, 253);
    doc.roundedRect(rightX, rightY, rightBoxW, permH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(7, 89, 133);
    doc.text(`RIWAYAT ABSENSI IZIN (${permitLogs.length} KALI)`, rightX + 3, rightY + 4.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...SLATE_700);
    doc.text(permitText, rightX + 3, rightY + 8.3);
    rightY += permH + 2;
  }

  const afterSectionY = Math.max(boxStartY + 35, rightY) + 6;
  drawSignaturePair(
    doc,
    afterSectionY,
    {
      top: 'Mengetahui,',
      role: 'Head Coach SGBA',
      name: currentEval?.coach_name || '________________________',
    },
    {
      top: `Gresik, ${formatIndonesianDate(currentEval?.updated_at || new Date().toISOString())}`,
      role: 'Management / Koordinator',
      name: 'Koordinator SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Raport_${sanitizeSlug(student.nama)}_${sanitizeSlug(tahunAjaran)}_${quarter}.pdf`;
  return triggerPdfDownload(doc, filename);
}

// ============================================================================
// 2. LAPORAN IURAN TAHUNAN SISWA (A4 PORTRAIT)
// ============================================================================

export interface AnnualTuitionRow {
  bulan: number;
  monthName: string;
  payment?: TuitionPayment;
}

export interface AnnualTuitionPdfInput {
  student: Student;
  studentPhoto?: string;
  selectedYear: number;
  rows: AnnualTuitionRow[];
  totals: {
    paidMonths: number;
    unpaidMonths: number;
    totalPaid: number;
    unpaidEstimate: number;
  };
}

export async function downloadAnnualTuitionPdf(
  input: AnnualTuitionPdfInput
): Promise<string> {
  const { student, studentPhoto, selectedYear, rows, totals } = input;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;

  const [logoDataUrl, photoDataUrl] = await Promise.all([
    loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240),
    loadImageAsPngDataUrl(studentPhoto, 240),
  ]);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Official Annual Tuition Statement',
    title: 'SGBA',
    subtitle: 'Semen Gresik Basketball Academy',
    periodText: `Laporan Pembayaran Iuran Tahunan · Periode Januari – Desember ${selectedYear}`,
    logoDataUrl,
    rightPhotoDataUrl: photoDataUrl,
    rightInitials: getStudentInitials(student.nama),
    rightSubLabel: 'SGBA',
  });

  y += 5;

  // Biodata box
  const bioH = 22;
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...SLATE_200);
  doc.roundedRect(marginX, y, contentW, bioH, 2.5, 2.5, 'FD');

  const drawInfo = (x: number, iy: number, label: string, val: string, color = SLATE_900) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_500);
    doc.text(label, x, iy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...color);
    doc.text(val, x, iy + 4);
  };

  drawInfo(marginX + 4, y + 4.8, 'No Induk', student.nomor_id, NAVY);
  drawInfo(marginX + 44, y + 4.8, 'Nama Lengkap Siswa', student.nama.slice(0, 38), SLATE_900);
  drawInfo(
    marginX + 140,
    y + 4.8,
    'No Jersey',
    student.nomor_punggung ? `#${student.nomor_punggung}` : '-',
    SLATE_900
  );

  drawInfo(
    marginX + 4,
    y + 14,
    'Kelas / KU',
    `${student.kelas ? `${student.kelas} · ` : ''}${student.kelompok}`,
    RED
  );
  drawInfo(marginX + 54, y + 14, 'Posisi', student.posisi || '-', SLATE_900);
  drawInfo(marginX + 96, y + 14, 'No. WhatsApp', student.no_whatsapp || '-', SLATE_900);
  drawInfo(marginX + 140, y + 14, 'Tahun Laporan', String(selectedYear), NAVY);

  y += bioH + 5;

  const body = rows.map((row) => {
    const pay = row.payment;
    return [
      String(row.bulan),
      `${row.monthName} ${selectedYear}`,
      pay ? 'LUNAS' : 'BELUM BAYAR',
      formatRupiah(pay ? pay.nominal : DEFAULT_MONTHLY_FEE),
      pay ? `${formatIndonesianDate(pay.tanggal_bayar)} · ${pay.metode}` : '-',
      pay?.catatan || (pay ? 'Tidak ada catatan tambahan' : 'Belum ada pembayaran'),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        'NO',
        'BULAN',
        'STATUS',
        'NOMINAL',
        'TGL BAYAR / METODE',
        'CATATAN / REFERENSI BUKTI TRANSFER',
      ],
    ],
    body,
    foot: [
      [
        {
          content: `RINGKASAN TAHUN ${selectedYear} (${totals.paidMonths}/12 Bulan Lunas)`,
          colSpan: 3,
          styles: { halign: 'left' },
        },
        {
          content: formatRupiah(totals.totalPaid),
          styles: { halign: 'right', textColor: [110, 231, 183] },
        },
        {
          content: `Sisa Belum Lunas (${totals.unpaidMonths} bln): ${formatRupiah(totals.unpaidEstimate)}`,
          colSpan: 2,
          styles: { halign: 'right', textColor: PINK_ACCENT },
        },
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7.8,
      cellPadding: 2.5,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.3,
    },
    footStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 30, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 38 },
      5: { cellWidth: 58 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        const isPaid = data.cell.text[0] === 'LUNAS';
        data.cell.styles.textColor = isPaid ? [4, 120, 87] : [180, 83, 9];
        data.cell.styles.fillColor = isPaid ? [236, 253, 245] : [255, 251, 235];
      }
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 190;

  drawSignaturePair(
    doc,
    lastY + 12,
    {
      top: 'Diverifikasi oleh,',
      role: 'Admin Keuangan SGBA',
      name: 'Bendahara / Admin SGBA',
    },
    {
      top: `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
      role: 'Mengetahui, Koordinator',
      name: 'Koordinator SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Laporan_Iuran_${sanitizeSlug(student.nama)}_${selectedYear}.pdf`;
  return triggerPdfDownload(doc, filename);
}

// ============================================================================
// 3. PEMBAYARAN PELATIH — LAPORAN TOTAL (A4 LANDSCAPE) & SLIP PER PELATIH (A4 PORTRAIT)
// ============================================================================

export interface CoachPayrollPdfRow {
  coach: CoachProfile;
  logsForCoach: CoachAttendanceLog[];
  jumlahHadir: number;
  totalSesi: number;
  attendancePct: number;
  feePerComing: number;
  totalBayar: number;
  status: 'Lunas' | 'Belum Dibayar';
  tanggalBayar: string;
  catatan: string;
}

export async function downloadCoachPayrollAllPdf(options: {
  monthLabel: string;
  selectedYear: number;
  rows: CoachPayrollPdfRow[];
  totals: {
    totalSessions: number;
    totalAmount: number;
    paidCoaches: number;
    totalPaidAmount: number;
  };
}): Promise<string> {
  const { monthLabel, selectedYear, rows, totals } = options;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const marginX = 12;

  const logoDataUrl = await loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Laporan Total Absensi & Pembayaran Pelatih',
    title: 'SGBA — Semen Gresik Basketball Academy',
    subtitle: `Periode ${monthLabel} ${selectedYear} · Total ${rows.length} Pelatih`,
    periodText: `Dicetak: ${formatIndonesianDate(new Date().toISOString())} · Terbayar ${totals.paidCoaches}/${rows.length} Pelatih`,
    logoDataUrl,
    rightTextTop: 'TOTAL PAYROLL',
    rightTextBottom: formatRupiah(totals.totalAmount),
  });

  y += 5;

  const body = rows.map((r, idx) => [
    String(idx + 1),
    `${r.coach.nama}\n${r.coach.barcode_code}`,
    r.coach.no_telepon || '-',
    formatRupiah(r.feePerComing),
    `${r.jumlahHadir}/${r.totalSesi} Sesi (${r.attendancePct}%)`,
    formatRupiah(r.totalBayar),
    r.status === 'Lunas' ? 'LUNAS' : 'BELUM',
    r.catatan || (r.tanggalBayar ? `Dibayar ${r.tanggalBayar}` : '-'),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        'NO',
        'NAMA PELATIH',
        'NO. TELEPON',
        'FEE / COMING',
        'KEHADIRAN',
        'TOTAL GAJI',
        'STATUS',
        'CATATAN TRANSFER',
      ],
    ],
    body,
    foot: [
      [
        {
          content: `TOTAL KESELURUHAN (${rows.length} PELATIH · ${monthLabel.toUpperCase()} ${selectedYear})`,
          colSpan: 4,
          styles: { halign: 'left' },
        },
        { content: `${totals.totalSessions} Sesi`, styles: { halign: 'center' } },
        {
          content: formatRupiah(totals.totalAmount),
          styles: { halign: 'right', textColor: PINK_ACCENT },
        },
        {
          content: `Terbayar: ${totals.paidCoaches}/${rows.length} (${formatRupiah(totals.totalPaidAmount)})`,
          colSpan: 2,
          styles: { halign: 'right', textColor: [110, 231, 183] },
        },
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    footStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 50, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 32 },
      3: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 34, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 34, halign: 'right', fontStyle: 'bold', textColor: RED },
      6: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 60 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6) {
        const isPaid = data.cell.text[0] === 'LUNAS';
        data.cell.styles.textColor = isPaid ? [4, 120, 87] : [180, 83, 9];
        data.cell.styles.fillColor = isPaid ? [236, 253, 245] : [255, 251, 235];
      }
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;

  drawSignaturePair(
    doc,
    lastY + 10,
    {
      top: 'Disiapkan oleh,',
      role: 'Admin Keuangan SGBA',
      name: 'Administrator SGBA',
    },
    {
      top: `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
      role: 'Menyetujui, Koordinator',
      name: 'Koordinator SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Laporan_Payroll_Pelatih_${sanitizeSlug(monthLabel)}_${selectedYear}.pdf`;
  return triggerPdfDownload(doc, filename);
}

export async function downloadCoachPayrollSlipPdf(options: {
  monthLabel: string;
  selectedYear: number;
  row: CoachPayrollPdfRow;
}): Promise<string> {
  const { monthLabel, selectedYear, row } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;

  const [logoDataUrl, photoDataUrl] = await Promise.all([
    loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240),
    loadImageAsPngDataUrl(row.coach.photo_url, 240),
  ]);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Slip Pembayaran & Rekap Kehadiran Pelatih',
    title: 'SGBA',
    subtitle: 'Semen Gresik Basketball Academy',
    periodText: `Periode ${monthLabel} ${selectedYear}`,
    logoDataUrl,
    rightPhotoDataUrl: photoDataUrl,
    rightInitials: getStudentInitials(row.coach.nama),
    rightSubLabel: 'COACH',
  });

  y += 5;

  // Coach Summary Box
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...SLATE_200);
  doc.roundedRect(marginX, y, contentW, 20, 2.5, 2.5, 'FD');

  const drawCol = (x: number, label: string, v1: string, v2?: string, color = SLATE_900) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_500);
    doc.text(label, x, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...color);
    doc.text(v1, x, y + 10);
    if (v2) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_500);
      doc.text(v2, x, y + 15);
    }
  };

  drawCol(marginX + 4, 'Nama Pelatih', `Coach ${row.coach.nama}`, undefined, NAVY);
  drawCol(
    marginX + 54,
    'Kode / No. Telepon',
    row.coach.barcode_code,
    row.coach.no_telepon || 'Belum diisi'
  );
  drawCol(marginX + 104, 'Fee / Coming', formatRupiah(row.feePerComing));
  drawCol(
    marginX + 144,
    `Kehadiran (${monthLabel})`,
    `${row.jumlahHadir}/${row.totalSesi} Sesi (${row.attendancePct}%)`,
    undefined,
    [4, 120, 87]
  );

  y += 24;

  // Total Honorarium Highlight Box
  doc.setFillColor(245, 247, 252);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.roundedRect(marginX, y, contentW, 22, 2.5, 2.5, 'FD');
  doc.setLineWidth(0.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_500);
  const isManualSlip = row.totalBayar !== row.jumlahHadir * row.feePerComing;
  doc.text(
    isManualSlip
      ? `TOTAL HONORARIUM DITERIMA (NOMINAL MANUAL · ${row.jumlahHadir} SESI)`
      : `TOTAL HONORARIUM DITERIMA (${row.jumlahHadir} × ${formatRupiah(row.feePerComing)})`,
    marginX + 4.5,
    y + 6
  );
  doc.setFontSize(16);
  doc.setTextColor(...NAVY);
  doc.text(formatRupiah(row.totalBayar), marginX + 4.5, y + 14);

  if (row.catatan) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_700);
    doc.text(`Ref / Catatan: ${row.catatan}`, marginX + 4.5, y + 19.2);
  }

  const isPaid = row.status === 'Lunas';
  doc.setFillColor(isPaid ? 236 : 255, isPaid ? 253 : 251, isPaid ? 245 : 235);
  doc.setDrawColor(isPaid ? 110 : 252, isPaid ? 231 : 211, isPaid ? 183 : 77);
  doc.roundedRect(marginX + contentW - 50, y + 6, 45.5, 10, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(isPaid ? 4 : 180, isPaid ? 120 : 83, isPaid ? 87 : 9);
  doc.text(
    isPaid ? `LUNAS · ${row.tanggalBayar || '-'}` : 'BELUM DIBAYAR',
    marginX + contentW - 27.25,
    y + 12.2,
    { align: 'center' }
  );

  y += 27;

  // Attendance dates table
  const attBody =
    row.logsForCoach.length > 0
      ? row.logsForCoach.map((l, idx) => [
          String(idx + 1),
          l.tanggal,
          l.waktu_wib,
          l.kelompok,
          l.status,
        ])
      : [['-', `Belum ada rincian tanggal absensi untuk ${monthLabel} ${selectedYear}`, '-', '-', '-']];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [['NO', 'TANGGAL', 'WAKTU (WIB)', 'KELOMPOK UMUR', 'STATUS']],
    body: attBody,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.4,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' },
      1: { cellWidth: 36, fontStyle: 'bold' },
      2: { cellWidth: 34 },
      3: { cellWidth: 72, fontStyle: 'bold', textColor: NAVY },
      4: { cellWidth: 30, halign: 'center', fontStyle: 'bold', textColor: [4, 120, 87] },
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 170;

  drawSignaturePair(
    doc,
    lastY + 12,
    {
      top: 'Diterima oleh,',
      role: 'Pelatih SGBA',
      name: `Coach ${row.coach.nama}`,
    },
    {
      top: `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
      role: 'Admin Keuangan SGBA',
      name: 'Administrator SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Slip_Pelatih_${sanitizeSlug(row.coach.nama)}_${sanitizeSlug(monthLabel)}_${selectedYear}.pdf`;
  return triggerPdfDownload(doc, filename);
}

// ============================================================================
// 4. KARTU BARCODE SISWA — SINGLE CARD & BULK SHEET (A4 PORTRAIT, 2x4 = 8/PAGE)
// ============================================================================

async function drawStudentIdCardOnDoc(
  doc: jsPDF,
  student: Student,
  x: number,
  y: number,
  w: number,
  h: number,
  logoDataUrl: string | null,
  photoDataUrl: string | null
): Promise<void> {
  // Card outer shell
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, w, h, 3, 3, 'FD');

  // Top Navy Header
  const headerH = 12.5;
  doc.setFillColor(...NAVY);
  doc.roundedRect(x, y, w, headerH, 3, 3, 'F');
  doc.rect(x, y + headerH - 3, w, 3, 'F');

  // Red stripe
  doc.setFillColor(...RED);
  doc.rect(x, y + headerH, w, 1.3, 'F');

  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x + 3, y + 2, 8.5, 8.5, 1.5, 1.5, 'F');
      doc.addImage(logoDataUrl, 'PNG', x + 3.4, y + 2.4, 7.7, 7.7);
    } catch {
      // ignore
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('SGBA', x + 13.5, y + 6.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(219, 234, 254);
  doc.text('Semen Gresik Basketball Academy', x + 13.5, y + 9.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PINK_ACCENT);
  doc.text(`#${student.nomor_punggung}`, x + w - 3.5, y + 7.5, { align: 'right' });

  // Body: student info + photo on right
  const bodyY = y + headerH + 3.5;
  const photoW = 16.5;
  const photoH = 21;
  const photoX = x + w - photoW - 3.5;

  if (photoDataUrl) {
    try {
      doc.addImage(photoDataUrl, 'PNG', photoX, bodyY, photoW, photoH);
      doc.setDrawColor(203, 213, 225);
      doc.rect(photoX, bodyY, photoW, photoH, 'S');
    } catch {
      drawInitialsBadge(doc, photoX, bodyY, photoW, photoH, getStudentInitials(student.nama), 'SGBA');
    }
  } else {
    drawInitialsBadge(doc, photoX, bodyY, photoW, photoH, getStudentInitials(student.nama), 'SGBA');
  }

  const infoX = x + 3.8;
  const maxTextW = photoX - infoX - 2.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(...SLATE_500);
  doc.text('NAMA ATLET', infoX, bodyY + 2.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  const nameLines = doc.splitTextToSize(student.nama, maxTextW);
  doc.text(nameLines[0] || student.nama, infoX, bodyY + 6.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(...SLATE_500);
  doc.text('NOMOR ID', infoX, bodyY + 10.5);
  doc.text('KELOMPOK UMUR', infoX + 27, bodyY + 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_900);
  doc.text(student.nomor_id, infoX, bodyY + 13.8);
  doc.setTextColor(...RED);
  doc.text(student.kelompok, infoX + 27, bodyY + 13.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(...SLATE_500);
  doc.text('POSISI & KATEGORI', infoX, bodyY + 17.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_700);
  const kuCardInfo = getEffectiveKuInfo(student);
  const posLine = `${student.kelas ? `${student.kelas} · ` : ''}${
    kuCardInfo.effectiveKu !== '-' ? `${kuCardInfo.effectiveKu} · ` : ''
  }${student.gender === 'Putri' ? 'P' : 'L'} (${formatDynamicAge(
    student.tanggal_lahir,
    new Date(),
    '-',
    student.tahun_kelahiran
  )})`;
  doc.text(posLine.slice(0, 34), infoX, bodyY + 21);

  // Barcode footer strip
  const footerY = y + h - 18.5;
  doc.setFillColor(248, 250, 252);
  doc.rect(x + 0.3, footerY, w - 0.6, 18.2, 'F');
  doc.setDrawColor(...SLATE_200);
  doc.line(x, footerY, x + w, footerY);

  const barcodePng = renderBarcodePngDataUrl(student.nomor_id, true);
  if (barcodePng) {
    try {
      const bw = Math.min(w - 14, 58);
      const bh = 14.5;
      doc.addImage(barcodePng, 'PNG', x + (w - bw) / 2, footerY + 1.8, bw, bh);
    } catch {
      // ignore
    }
  }
}

export async function downloadStudentBarcodesPdf(
  students: Student[],
  studentPhotos: StudentPhotoMap
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadImageAsPngDataUrl(SGBA_LOGO_PATH, 200);

  const marginX = 11;
  const marginY = 12;
  const gapX = 6;
  const gapY = 6;
  const cols = 2;
  const rowsPerPage = 4;
  const perPage = cols * rowsPerPage;
  const cardW = (210 - marginX * 2 - gapX) / cols; // ~91mm
  const cardH = (297 - marginY * 2 - gapY * (rowsPerPage - 1) - 6) / rowsPerPage; // ~62mm

  // Preload photos in parallel (capped cleanly)
  const photoMap = new Map<string, string | null>();
  await Promise.all(
    students.map(async (s) => {
      const raw = studentPhotos[s.nomor_id];
      if (raw) {
        const png = await loadImageAsPngDataUrl(raw, 200);
        photoMap.set(s.nomor_id, png);
      }
    })
  );

  for (let i = 0; i < students.length; i++) {
    if (i > 0 && i % perPage === 0) {
      doc.addPage();
    }
    const idxInPage = i % perPage;
    const col = idxInPage % cols;
    const row = Math.floor(idxInPage / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    await drawStudentIdCardOnDoc(
      doc,
      students[i],
      x,
      y,
      cardW,
      cardH,
      logoDataUrl,
      photoMap.get(students[i].nomor_id) ?? null
    );
  }

  addPageFooters(doc);

  const filename = `SGBA_Kartu_Barcode_Siswa_${students.length}_Atlet.pdf`;
  return triggerPdfDownload(doc, filename);
}

export async function downloadSingleStudentCardPdf(
  student: Student,
  photoUrl?: string
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const [logoDataUrl, photoDataUrl] = await Promise.all([
    loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240),
    loadImageAsPngDataUrl(photoUrl, 240),
  ]);

  // Center a crisp large ID card on A4 page (105mm × 68mm)
  const cardW = 105;
  const cardH = 68;
  const x = (210 - cardW) / 2;
  const y = 32;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text('KARTU ANGGOTA & BARCODE SISWA — SGBA', 105, 22, { align: 'center' });

  await drawStudentIdCardOnDoc(doc, student, x, y, cardW, cardH, logoDataUrl, photoDataUrl);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  doc.text(
    'Gunting mengikuti garis tepi kartu · Siap pindai untuk Absensi Lapangan, Izin, Raport & Iuran SGBA',
    105,
    y + cardH + 9,
    { align: 'center' }
  );

  addPageFooters(doc);

  const filename = `SGBA_Kartu_Siswa_${sanitizeSlug(student.nama)}_${student.nomor_id}.pdf`;
  return triggerPdfDownload(doc, filename);
}

// ============================================================================
// 5. KARTU AKSES BARCODE PERSONIL (ADMIN / COACH)
// ============================================================================

export async function downloadPersonnelCardPdf(person: Personnel): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240);
  const barcodePng = renderBarcodePngDataUrl(person.barcode_code, true);

  const cardW = 105;
  const cardH = 68;
  const x = (210 - cardW) / 2;
  const y = 32;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text('KARTU AKSES BARCODE PERSONIL — SGBA', 105, 22, { align: 'center' });

  // Outer Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(x, y, cardW, cardH, 3.5, 3.5, 'FD');

  // Navy Header
  const headerH = 15;
  doc.setFillColor(...NAVY);
  doc.roundedRect(x, y, cardW, headerH, 3.5, 3.5, 'F');
  doc.rect(x, y + headerH - 3.5, cardW, 3.5, 'F');

  // Red stripe
  doc.setFillColor(...RED);
  doc.rect(x, y + headerH, cardW, 1.5, 'F');

  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x + 4, y + 2.5, 10, 10, 1.8, 1.8, 'F');
      doc.addImage(logoDataUrl, 'PNG', x + 4.5, y + 3, 9, 9);
    } catch {
      // ignore
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SGBA', x + 16.5, y + 7.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(219, 234, 254);
  doc.text(`Semen Gresik Basketball Academy · ${person.role}`, x + 16.5, y + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...PINK_ACCENT);
  doc.text(person.role.toUpperCase(), x + cardW - 4.5, y + 9, { align: 'right' });

  // Body
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_500);
  doc.text('NAMA PERSONIL', x + cardW / 2, y + 23.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...NAVY);
  doc.text(person.nama, x + cardW / 2, y + 30.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...RED);
  doc.text(person.barcode_code, x + cardW / 2, y + 36, { align: 'center' });

  // Barcode Footer
  const footerY = y + cardH - 22;
  doc.setFillColor(248, 250, 252);
  doc.rect(x + 0.3, footerY, cardW - 0.6, 21.7, 'F');
  doc.setDrawColor(...SLATE_200);
  doc.line(x, footerY, x + cardW, footerY);

  if (barcodePng) {
    try {
      doc.addImage(barcodePng, 'PNG', x + (cardW - 68) / 2, footerY + 2.5, 68, 17);
    } catch {
      // ignore
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  doc.text(
    'Pindai barcode ini pada menu Masuk Admin / Coach atau Absensi Pelatih SGBA',
    105,
    y + cardH + 9,
    { align: 'center' }
  );

  addPageFooters(doc);

  const filename = `SGBA_Kartu_Personil_${sanitizeSlug(person.nama)}_${sanitizeSlug(person.barcode_code)}.pdf`;
  return triggerPdfDownload(doc, filename);
}

// ============================================================================
// 6. LAPORAN ABSENSI KEHADIRAN TOTAL COACH (KLARIFIKASI KE COACH — SIAP CETAK)
// ============================================================================

export interface CoachAttendanceClarificationRow {
  coach: CoachProfile;
  jumlahHadir: number;
  jumlahIzin: number;
  jumlahTidakHadir: number;
  totalSesi: number;
  attendancePct: number;
  hadirDates: string[];
  izinDates: string[];
  tidakHadirDates: string[];
}

export async function downloadCoachAttendanceClarificationPdf(options: {
  monthLabel: string;
  selectedYear: number;
  rows: CoachAttendanceClarificationRow[];
  summary: {
    totalHadir: number;
    totalIzin: number;
    totalTidakHadir: number;
    avgAttendancePct: number;
  };
}): Promise<string> {
  const { monthLabel, selectedYear, rows, summary } = options;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;

  const logoDataUrl = await loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Laporan Absensi Kehadiran Total Pelatih (Dokumen Klarifikasi Coach)',
    title: 'SGBA — Semen Gresik Basketball Academy',
    subtitle: `Rekapitulasi Kehadiran Seluruh Pelatih · Periode ${monthLabel} ${selectedYear}`,
    periodText: `Total ${rows.length} Pelatih · Dicetak: ${formatIndonesianDate(new Date().toISOString())} · Tanpa Nominal Gaji (Khusus Klarifikasi Kehadiran)`,
    logoDataUrl,
    rightTextTop: 'TOTAL KEHADIRAN',
    rightTextBottom: `${summary.totalHadir} Sesi (${summary.avgAttendancePct}%)`,
  });

  y += 4.5;

  // Clarification notice banner
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(marginX, y, contentW, 10.5, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('PETUNJUK KLARIFIKASI:', marginX + 3.5, y + 4.3);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_700);
  doc.text(
    `Mohon setiap pelatih memeriksa jumlah kehadiran dan rincian tanggal latihan pada bulan ${monthLabel} ${selectedYear}, lalu membubuhkan paraf pada kolom Klarifikasi. Jika terdapat selisih, harap segera konfirmasi ke Admin SGBA.`,
    marginX + 3.5,
    y + 8.3
  );

  y += 13.5;

  const body = rows.map((r, idx) => {
    const dateParts: string[] = [];
    if (r.hadirDates.length > 0) {
      dateParts.push(`Hadir: Tgl ${r.hadirDates.join(', ')}`);
    } else if (r.jumlahHadir > 0) {
      dateParts.push(`Hadir: ${r.jumlahHadir} sesi tercatat`);
    } else {
      dateParts.push('Belum ada catatan tanggal');
    }
    if (r.izinDates.length > 0) {
      dateParts.push(`Izin: Tgl ${r.izinDates.join(', ')}`);
    }
    if (r.tidakHadirDates.length > 0) {
      dateParts.push(`Absen: Tgl ${r.tidakHadirDates.join(', ')}`);
    }

    return [
      String(idx + 1),
      `Coach ${r.coach.nama}\n${r.coach.barcode_code}`,
      r.coach.no_telepon || '-',
      String(r.jumlahHadir),
      String(r.jumlahIzin),
      String(r.jumlahTidakHadir),
      `${r.jumlahHadir}/${r.totalSesi} (${r.attendancePct}%)`,
      dateParts.join(' | '),
      '', // Blank Paraf / Klarifikasi box for manual signature
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        'NO',
        'NAMA PELATIH',
        'NO. TELEPON',
        'HADIR',
        'IZIN',
        'TIDAK HADIR',
        'TOTAL & %',
        `RINCIAN TANGGAL KEHADIRAN (${monthLabel.toUpperCase()})`,
        'PARAF / KLARIFIKASI',
      ],
    ],
    body,
    foot: [
      [
        {
          content: `TOTAL KESELURUHAN (${rows.length} PELATIH · ${monthLabel.toUpperCase()} ${selectedYear})`,
          colSpan: 3,
          styles: { halign: 'left' },
        },
        { content: `${summary.totalHadir}`, styles: { halign: 'center', textColor: [110, 231, 183] } },
        { content: `${summary.totalIzin}`, styles: { halign: 'center', textColor: [147, 197, 253] } },
        { content: `${summary.totalTidakHadir}`, styles: { halign: 'center', textColor: PINK_ACCENT } },
        { content: `Rata-rata ${summary.avgAttendancePct}%`, styles: { halign: 'center' } },
        {
          content: 'Dokumen resmi klarifikasi absensi kehadiran pelatih SGBA sebelum finalisasi payroll',
          colSpan: 2,
          styles: { halign: 'right', fontStyle: 'normal', fontSize: 7 },
        },
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7.6,
      cellPadding: 2.3,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
      halign: 'center',
    },
    footStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 38, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 26 },
      3: { cellWidth: 14, halign: 'center', fontStyle: 'bold', textColor: [4, 120, 87] },
      4: { cellWidth: 13, halign: 'center', fontStyle: 'bold', textColor: [3, 105, 161] },
      5: { cellWidth: 18, halign: 'center', fontStyle: 'bold', textColor: RED },
      6: { cellWidth: 25, halign: 'center', fontStyle: 'bold', textColor: NAVY },
      7: { cellWidth: 97, fontSize: 7.1, textColor: SLATE_700 },
      8: { cellWidth: 32, halign: 'center' },
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;

  let sigY = lastY + 10;
  if (sigY + 30 > pageHeight - 10) {
    doc.addPage();
    sigY = 22;
  }

  drawSignaturePair(
    doc,
    sigY,
    {
      top: 'Direkap oleh,',
      role: 'Admin Absensi SGBA',
      name: 'Administrator SGBA',
    },
    {
      top: `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
      role: 'Mengetahui, Koordinator Pelatih',
      name: 'Head Coach / Koordinator SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Klarifikasi_Absensi_Total_Coach_${sanitizeSlug(monthLabel)}_${selectedYear}.pdf`;
  return triggerPdfDownload(doc, filename);
}

// ============================================================================
// 7. LAPORAN KEUANGAN SGBA (PEMASUKAN IURAN SISWA & PAYROLL PELATIH — ADMIN ONLY)
// ============================================================================

export interface FinancialMonthlyTuitionRow {
  studentName: string;
  nomorId: string;
  kelompok: string;
  tanggalBayar: string;
  metode: string;
  nominal: number;
  catatan: string;
}

export interface FinancialMonthlyPayrollRow {
  coachName: string;
  barcodeCode: string;
  kategori?: 'rutin' | 'private' | 'event';
  judulKegiatan?: string;
  tanggalKegiatan?: string;
  jumlahHadir: number;
  feePerComing: number;
  totalGaji: number;
  status: 'Lunas' | 'Belum Dibayar';
  tanggalBayar: string;
  catatan: string;
}

export interface FinancialMonthlyPdfInput {
  monthLabel: string;
  selectedYear: number;
  totalIncome: number;
  tuitionCount: number;
  totalPayrollPaid: number;
  totalPayrollPending: number;
  totalPayrollAll: number;
  rutinPaid?: number;
  nonRutinPaid?: number;
  privatePaid?: number;
  eventPaid?: number;
  netCashBalance: number;
  netAccruedBalance: number;
  tuitionRows: FinancialMonthlyTuitionRow[];
  payrollRows: FinancialMonthlyPayrollRow[];
}

export async function downloadFinancialReportMonthlyPdf(
  input: FinancialMonthlyPdfInput
): Promise<string> {
  const {
    monthLabel,
    selectedYear,
    totalIncome,
    tuitionCount,
    totalPayrollPaid,
    totalPayrollPending,
    totalPayrollAll,
    netCashBalance,
    netAccruedBalance,
    tuitionRows,
    payrollRows,
  } = input;

  const computedRutinPaid =
    input.rutinPaid ??
    payrollRows
      .filter((r) => (!r.kategori || r.kategori === 'rutin') && r.status === 'Lunas')
      .reduce((sum, r) => sum + r.totalGaji, 0);
  const computedPrivatePaid =
    input.privatePaid ??
    payrollRows
      .filter((r) => r.kategori === 'private' && r.status === 'Lunas')
      .reduce((sum, r) => sum + r.totalGaji, 0);
  const computedEventPaid =
    input.eventPaid ??
    payrollRows
      .filter((r) => r.kategori === 'event' && r.status === 'Lunas')
      .reduce((sum, r) => sum + r.totalGaji, 0);
  const computedNonRutinPaid = input.nonRutinPaid ?? computedPrivatePaid + computedEventPaid;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;

  const logoDataUrl = await loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Laporan Keuangan Bulanan · Pemasukan Iuran & Payroll Pelatih',
    title: 'SGBA — Semen Gresik Basketball Academy',
    subtitle: `Laporan Arus Kas & Neraca Bulanan · Periode ${monthLabel} ${selectedYear}`,
    periodText: `Dokumen Internal Khusus Admin · Dicetak: ${formatIndonesianDate(new Date().toISOString())}`,
    logoDataUrl,
    rightTextTop: 'SALDO BERSIH (KAS)',
    rightTextBottom: `${netCashBalance >= 0 ? '+' : ''}${formatRupiah(netCashBalance)}`,
  });

  y += 5;

  // Executive Financial Summary Table
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['RINGKASAN ARUS KAS BULANAN', 'KETERANGAN', 'NOMINAL (IDR)']],
    body: [
      [
        'A. Pemasukan Iuran Siswa',
        `${tuitionCount} transaksi iuran lunas bulan ${monthLabel} ${selectedYear}`,
        formatRupiah(totalIncome),
      ],
      [
        'B1. Payroll Latihan Rutin (Lunas)',
        'Realisasi kas keluar honorarium latihan rutin berstatus Lunas',
        `- ${formatRupiah(computedRutinPaid)}`,
      ],
      [
        'B2. Payroll Non-Rutin — Private & Event (Lunas)',
        `Private: ${formatRupiah(computedPrivatePaid)} · Event: ${formatRupiah(computedEventPaid)}`,
        `- ${formatRupiah(computedNonRutinPaid)}`,
      ],
      [
        'C. Kewajiban Payroll Belum Dibayar',
        'Estimasi honorarium rutin & non-rutin yang belum dicairkan',
        formatRupiah(totalPayrollPending),
      ],
      [
        'SALDO KAS BERSIH (A - B1 - B2)',
        netCashBalance >= 0 ? 'Surplus Arus Kas Realisasi' : 'Defisit Arus Kas Realisasi',
        `${netCashBalance >= 0 ? '+' : ''}${formatRupiah(netCashBalance)}`,
      ],
      [
        'ESTIMASI SALDO SETELAH SEMUA PAYROLL',
        `Total seluruh payroll (Rutin + Non-Rutin): ${formatRupiah(totalPayrollAll)}`,
        `${netAccruedBalance >= 0 ? '+' : ''}${formatRupiah(netAccruedBalance)}`,
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 74, textColor: SLATE_700 },
      2: { cellWidth: 44, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 0 && data.column.index === 2) {
        data.cell.styles.textColor = [4, 120, 87];
      }
      if (
        data.section === 'body' &&
        (data.row.index === 1 || data.row.index === 2) &&
        data.column.index === 2
      ) {
        data.cell.styles.textColor = RED;
      }
      if (data.section === 'body' && data.row.index === 4) {
        data.cell.styles.fillColor = netCashBalance >= 0 ? [236, 253, 245] : [254, 242, 242];
        if (data.column.index === 2) {
          data.cell.styles.textColor = netCashBalance >= 0 ? [4, 120, 87] : RED;
        }
      }
    },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 40) + 6;

  // Section A: Pemasukan Iuran Siswa
  doc.setFillColor(...NAVY);
  doc.roundedRect(marginX, y, contentW, 7, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(`A. RINCIAN PEMASUKAN IURAN SISWA (${tuitionRows.length} TRANSAKSI)`, marginX + 3.5, y + 4.8);
  y += 9;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [['NO', 'NAMA SISWA', 'KU', 'TGL BAYAR', 'METODE', 'NOMINAL', 'CATATAN']],
    body:
      tuitionRows.length > 0
        ? tuitionRows.map((r, i) => [
            String(i + 1),
            `${r.studentName}\nID: ${r.nomorId}`,
            r.kelompok.replace(/^SIBA\s+/i, ''),
            formatIndonesianDate(r.tanggalBayar),
            r.metode,
            formatRupiah(r.nominal),
            r.catatan || '-',
          ])
        : [['-', `Belum ada pemasukan iuran siswa pada bulan ${monthLabel} ${selectedYear}`, '-', '-', '-', 'Rp 0', '-']],
    foot: [
      [
        { content: `TOTAL PEMASUKAN IURAN (${tuitionRows.length} TRANSAKSI)`, colSpan: 5, styles: { halign: 'left' } },
        { content: formatRupiah(totalIncome), styles: { halign: 'right', textColor: [110, 231, 183] } },
        { content: '', styles: { halign: 'right' } },
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7.3,
      cellPadding: 2,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: { fillColor: [30, 50, 125], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
    footStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 42, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 24 },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] },
      6: { cellWidth: 47 },
    },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 40) + 6;

  if (y + 30 > doc.internal.pageSize.getHeight() - 16) {
    doc.addPage();
    y = 16;
  }

  // Section B: Pengeluaran Payroll Pelatih
  doc.setFillColor(...RED);
  doc.roundedRect(marginX, y, contentW, 7, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `B. RINCIAN PENGELUARAN PAYROLL PELATIH — RUTIN & NON-RUTIN (${payrollRows.length} ITEM)`,
    marginX + 3.5,
    y + 4.8
  );
  y += 9;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [['NO', 'PELATIH & KATEGORI', 'SESI', 'FEE / SESI', 'TOTAL GAJI', 'STATUS', 'KEGIATAN / CATATAN']],
    body:
      payrollRows.length > 0
        ? payrollRows.map((r, i) => {
            const catLabel =
              r.kategori === 'private'
                ? 'Non-Rutin (Private)'
                : r.kategori === 'event'
                  ? 'Non-Rutin (Event)'
                  : 'Latihan Rutin';
            const detailParts: string[] = [];
            if (r.judulKegiatan) detailParts.push(r.judulKegiatan);
            if (r.tanggalKegiatan) detailParts.push(formatIndonesianDate(r.tanggalKegiatan));
            if (r.catatan) detailParts.push(r.catatan);
            else if (r.tanggalBayar) detailParts.push(`Bayar: ${formatIndonesianDate(r.tanggalBayar)}`);
            return [
              String(i + 1),
              `Coach ${r.coachName}\n[${catLabel}] · ${r.barcodeCode}`,
              `${r.jumlahHadir} Sesi`,
              formatRupiah(r.feePerComing),
              formatRupiah(r.totalGaji),
              r.status === 'Lunas' ? 'LUNAS' : 'BELUM',
              detailParts.length > 0 ? detailParts.join(' · ') : '-',
            ];
          })
        : [['-', `Belum ada payroll pelatih untuk ${monthLabel} ${selectedYear}`, '-', '-', 'Rp 0', '-', '-']],
    foot: [
      [
        {
          content: `TOTAL PAYROLL (${payrollRows.length} ITEM · LUNAS: ${formatRupiah(totalPayrollPaid)})`,
          colSpan: 4,
          styles: { halign: 'left' },
        },
        { content: formatRupiah(totalPayrollAll), styles: { halign: 'right', textColor: PINK_ACCENT } },
        { content: `Pending: ${formatRupiah(totalPayrollPending)}`, colSpan: 2, styles: { halign: 'right', fontSize: 7 } },
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7.3,
      cellPadding: 2,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: { fillColor: [30, 50, 125], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
    footStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 40, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 24, halign: 'right' },
      4: { cellWidth: 27, halign: 'right', fontStyle: 'bold', textColor: RED },
      5: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 50 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const isPaid = data.cell.text[0] === 'LUNAS';
        data.cell.styles.textColor = isPaid ? [4, 120, 87] : [180, 83, 9];
        data.cell.styles.fillColor = isPaid ? [236, 253, 245] : [255, 251, 235];
      }
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 190;

  drawSignaturePair(
    doc,
    lastY + 12,
    {
      top: 'Disusun oleh,',
      role: 'Bendahara / Admin Keuangan SGBA',
      name: 'Administrator SGBA',
    },
    {
      top: `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
      role: 'Mengetahui & Menyetujui,',
      name: 'Koordinator / Pimpinan SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Laporan_Keuangan_${sanitizeSlug(monthLabel)}_${selectedYear}.pdf`;
  return triggerPdfDownload(doc, filename);
}

export interface FinancialAnnualMonthRow {
  bulan: number;
  monthName: string;
  tuitionCount: number;
  totalIncome: number;
  coachPaidCount: number;
  totalPayrollPaid: number;
  totalPayrollPending: number;
  totalPayrollAll: number;
  netCashBalance: number;
}

export async function downloadFinancialReportAnnualPdf(options: {
  selectedYear: number;
  rows: FinancialAnnualMonthRow[];
  totals: {
    tuitionCount: number;
    totalIncome: number;
    totalPayrollPaid: number;
    totalPayrollPending: number;
    totalPayrollAll: number;
    netCashBalance: number;
  };
}): Promise<string> {
  const { selectedYear, rows, totals } = options;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const marginX = 12;

  const logoDataUrl = await loadImageAsPngDataUrl(SGBA_LOGO_PATH, 240);

  let y = drawOfficialKopHeader(doc, {
    kicker: 'Rekapitulasi Laporan Keuangan Tahunan · Iuran Siswa & Payroll Pelatih',
    title: 'SGBA — Semen Gresik Basketball Academy',
    subtitle: `Periode Januari – Desember ${selectedYear} (Khusus Akses Admin)`,
    periodText: `Total Pemasukan: ${formatRupiah(totals.totalIncome)} · Total Payroll Lunas: ${formatRupiah(totals.totalPayrollPaid)} · Dicetak: ${formatIndonesianDate(new Date().toISOString())}`,
    logoDataUrl,
    rightTextTop: `SALDO KAS TAHUN ${selectedYear}`,
    rightTextBottom: `${totals.netCashBalance >= 0 ? '+' : ''}${formatRupiah(totals.netCashBalance)}`,
  });

  y += 5;

  const body = rows.map((r) => [
    String(r.bulan),
    `${r.monthName} ${selectedYear}`,
    `${r.tuitionCount} Siswa`,
    formatRupiah(r.totalIncome),
    `${r.coachPaidCount} Coach`,
    formatRupiah(r.totalPayrollPaid),
    formatRupiah(r.totalPayrollPending),
    `${r.netCashBalance >= 0 ? '+' : ''}${formatRupiah(r.netCashBalance)}`,
    r.netCashBalance > 0 ? 'SURPLUS' : r.netCashBalance < 0 ? 'DEFISIT' : 'IMBANG',
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        'NO',
        'BULAN',
        'TRANSAKSI IURAN',
        'PEMASUKAN IURAN',
        'COACH LUNAS',
        'PAYROLL LUNAS',
        'PAYROLL PENDING',
        'SALDO KAS BERSIH',
        'STATUS',
      ],
    ],
    body,
    foot: [
      [
        { content: `TOTAL KESELURUHAN TAHUN ${selectedYear}`, colSpan: 2, styles: { halign: 'left' } },
        { content: `${totals.tuitionCount} Trx`, styles: { halign: 'center' } },
        { content: formatRupiah(totals.totalIncome), styles: { halign: 'right', textColor: [110, 231, 183] } },
        { content: '-', styles: { halign: 'center' } },
        { content: formatRupiah(totals.totalPayrollPaid), styles: { halign: 'right', textColor: PINK_ACCENT } },
        { content: formatRupiah(totals.totalPayrollPending), styles: { halign: 'right', textColor: [253, 224, 71] } },
        {
          content: `${totals.netCashBalance >= 0 ? '+' : ''}${formatRupiah(totals.netCashBalance)}`,
          styles: { halign: 'right', textColor: totals.netCashBalance >= 0 ? [110, 231, 183] : PINK_ACCENT },
        },
        {
          content: totals.netCashBalance >= 0 ? 'SURPLUS' : 'DEFISIT',
          styles: { halign: 'center' },
        },
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.4,
      valign: 'middle',
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.4, halign: 'center' },
    footStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 36, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 38, halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] },
      4: { cellWidth: 24, halign: 'center' },
      5: { cellWidth: 38, halign: 'right', fontStyle: 'bold', textColor: RED },
      6: { cellWidth: 34, halign: 'right', textColor: [180, 83, 9] },
      7: { cellWidth: 42, halign: 'right', fontStyle: 'bold' },
      8: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 8) {
        const val = data.cell.text[0];
        if (val === 'SURPLUS') {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fillColor = [236, 253, 245];
        } else if (val === 'DEFISIT') {
          data.cell.styles.textColor = RED;
          data.cell.styles.fillColor = [254, 242, 242];
        }
      }
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;

  drawSignaturePair(
    doc,
    lastY + 10,
    {
      top: 'Disusun oleh,',
      role: 'Bendahara / Admin Keuangan SGBA',
      name: 'Administrator SGBA',
    },
    {
      top: `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
      role: 'Mengetahui & Menyetujui,',
      name: 'Koordinator / Pimpinan SGBA',
    }
  );

  addPageFooters(doc);

  const filename = `SGBA_Laporan_Keuangan_Tahunan_${selectedYear}.pdf`;
  return triggerPdfDownload(doc, filename);
}


