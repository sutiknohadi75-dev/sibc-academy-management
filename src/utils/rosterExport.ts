import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { SGBA_LOGO_PATH } from '../components/AcademyLogo';
import type { Evaluation, Quarter, SkillParamKey, Student } from '../types';
import {
  formatIndonesianDate,
  getCategoryAverage,
  SKILL_CATEGORIES,
} from './calculations';

export type RosterCategoryId =
  | 'PASS'
  | 'DRIBBLE'
  | 'SHOOT'
  | 'ABILITY'
  | 'MENTALITY';

export type RosterColumnView = 'categories' | 'detailed';

export interface RosterExportRow {
  rank: number;
  student: Student;
  evaluation?: Evaluation;
  metricScore: number;
  selectedAvgScore: number;
  totalPoints: number;
  attendance: number;
  level: string;
}

export interface RosterExportConfig {
  kelompok: string;
  tahunAjaran: string;
  quarter: Quarter;
  positionFilter: string;
  sortLabel: string;
  sortMaxLabel: string;
  selectedParams: SkillParamKey[];
  columnView: RosterColumnView;
  rows: RosterExportRow[];
}

function escapeHtml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileSlug(text: string): string {
  return text
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const resolvedUrl =
      typeof window !== 'undefined' ? new URL(url, window.location.origin).href : url;
    const response = await fetch(resolvedUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getActiveCategories(selectedParams: SkillParamKey[]) {
  const paramSet = new Set(selectedParams);
  return SKILL_CATEGORIES.map((cat) => ({
    ...cat,
    activeParams: cat.params.filter((p) => paramSet.has(p.key)),
  })).filter((cat) => cat.activeParams.length > 0);
}

function getSelectedParamMetaList(selectedParams: SkillParamKey[]) {
  const paramSet = new Set(selectedParams);
  const result: { key: SkillParamKey; label: string; shortLabel: string; category: string }[] = [];
  SKILL_CATEGORIES.forEach((cat) => {
    cat.params.forEach((p) => {
      if (paramSet.has(p.key)) {
        result.push({
          key: p.key,
          label: p.label,
          shortLabel: p.shortLabel,
          category: cat.label,
        });
      }
    });
  });
  return result;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates and downloads an official SGBA A4 PDF roster document
 * using jsPDF + autoTable (works reliably inside iframes, desktop, and mobile).
 */
export async function downloadRosterPdf(config: RosterExportConfig): Promise<string> {
  const activeCategories = getActiveCategories(config.selectedParams);
  const activeParamList = getSelectedParamMetaList(config.selectedParams);
  const useDetailedCols =
    config.columnView === 'detailed' && activeParamList.length > 0 && activeParamList.length <= 10;
  const orientation: 'landscape' | 'portrait' =
    useDetailedCols || activeCategories.length >= 4 ? 'landscape' : 'portrait';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  // Official SGBA Kop Header (Royal Navy #142157 + Crimson Red #C8232C)
  doc.setFillColor(20, 33, 87);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(200, 35, 44);
  doc.rect(0, 30, pageWidth, 2.2, 'F');

  const logoDataUrl = await loadImageAsDataUrl(SGBA_LOGO_PATH);
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', marginX, 4.5, 21, 21);
    } catch {
      // Fallback if logo cannot be embedded
    }
  }

  const textStartX = logoDataUrl ? marginX + 25 : marginX;
  doc.setTextColor(252, 165, 165);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('OFFICIAL SQUAD ROASTER REPORT · SEMEN GRESIK BASKETBALL ACADEMY', textStartX, 9.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(`SGBA — ROASTER ${config.kelompok}`, textStartX, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const posText =
    config.positionFilter === 'ALL' ? 'Semua Posisi' : `Posisi: ${config.positionFilter}`;
  doc.text(
    `Tahun Ajaran ${config.tahunAjaran} · Quarter ${config.quarter} · ${posText} · Jumlah Atlet: ${config.rows.length}`,
    textStartX,
    22.5
  );
  doc.text(
    `Urutan Tertinggi: ${config.sortLabel} · Parameter Raport Aktif: ${config.selectedParams.length}/15`,
    textStartX,
    27.2
  );

  // Right date badge inside header
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  doc.text(
    `Dicetak: ${formatIndonesianDate(new Date().toISOString())}`,
    pageWidth - marginX,
    12,
    { align: 'right' }
  );

  // Active Parameter summary box
  const paramSummaryNames =
    activeParamList.length === 15
      ? 'Seluruh 15 Parameter Raport (PASS, DRIBBLE, SHOOT, ABILITY, MENTALITY)'
      : activeParamList.map((p) => `${p.category}: ${p.shortLabel}`).join(' · ');

  doc.setFillColor(245, 247, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, 36, pageWidth - marginX * 2, 11, 2, 2, 'FD');
  doc.setTextColor(20, 33, 87);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('PARAMETER RAPORT:', marginX + 3, 40.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  const wrappedParams = doc.splitTextToSize(paramSummaryNames, pageWidth - marginX * 2 - 36);
  doc.text(wrappedParams.slice(0, 2), marginX + 34, 40.5);

  // Build table headers & rows dynamically based on selected Report Card parameters
  const dynamicHeaders = useDetailedCols
    ? activeParamList.map((p) => `${p.shortLabel}\n(${p.category.slice(0, 4)})`)
    : activeCategories.map((c) => c.label);

  const head = [
    [
      'RANK',
      'NAMA ATLET',
      'NO.',
      'POSISI',
      'TB / BB',
      ...dynamicHeaders,
      config.sortLabel.toUpperCase(),
      'TOTAL',
      'HADIR',
      'LEVEL',
    ],
  ];

  const body = config.rows.map((row) => {
    const dynamicValues = useDetailedCols
      ? activeParamList.map((p) => (row.evaluation ? String(row.evaluation[p.key] ?? 0) : '-'))
      : activeCategories.map((cat) => {
          if (!row.evaluation) return '-';
          const sum = cat.activeParams.reduce(
            (acc, p) => acc + (Number(row.evaluation?.[p.key]) || 0),
            0
          );
          const avg = sum / cat.activeParams.length;
          return avg.toFixed(1);
        });

    const tbBb = `${row.student.tinggi_cm ? `${row.student.tinggi_cm}` : '-'}/${
      row.student.berat_kg ? `${row.student.berat_kg}` : '-'
    }`;

    return [
      `#${row.rank}`,
      `${row.student.nama}\nID: ${row.student.nomor_id}`,
      `#${row.student.nomor_punggung}`,
      row.student.posisi || '-',
      tbBb,
      ...dynamicValues,
      row.evaluation ? `${row.metricScore}${config.sortMaxLabel ? ` ${config.sortMaxLabel}` : ''}` : '-',
      row.evaluation ? `${row.totalPoints}/150` : '-',
      row.evaluation ? `${row.attendance}%` : '-',
      row.level,
    ];
  });

  const metricColIndex = 5 + dynamicHeaders.length;

  autoTable(doc, {
    startY: 51,
    head,
    body,
    margin: { left: marginX, right: marginX, bottom: 26 },
    styles: {
      fontSize: useDetailedCols ? 7 : 7.8,
      cellPadding: 2.2,
      valign: 'middle',
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [20, 33, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: useDetailedCols ? 6.5 : 7.3,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold', cellWidth: 11 },
      1: { halign: 'left', fontStyle: 'bold', cellWidth: useDetailedCols ? 36 : 44 },
      2: { halign: 'center', cellWidth: 13 },
      3: { halign: 'left', cellWidth: useDetailedCols ? 22 : 28 },
      4: { halign: 'center', cellWidth: 15 },
      [metricColIndex]: {
        halign: 'center',
        fontStyle: 'bold',
        fillColor: [254, 242, 242],
        textColor: [200, 35, 44],
      },
      [metricColIndex + 1]: { halign: 'center', fontStyle: 'bold' },
      [metricColIndex + 2]: { halign: 'center' },
      [metricColIndex + 3]: { halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index >= 5 && data.column.index < metricColIndex) {
        data.cell.styles.halign = 'center';
      }
      if (data.section === 'head' && data.column.index === metricColIndex) {
        data.cell.styles.fillColor = [200, 35, 44];
      }
    },
  });

  // Signature block on final page
  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  let sigY = lastY + 12;
  if (sigY + 26 > pageHeight) {
    doc.addPage();
    sigY = 24;
  }

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.text('Disusun oleh,', marginX + 26, sigY, { align: 'center' });
  doc.text(
    `Gresik, ${formatIndonesianDate(new Date().toISOString())}`,
    pageWidth - marginX - 30,
    sigY,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 33, 87);
  doc.text('Head Coach SGBA', marginX + 26, sigY + 4.5, { align: 'center' });
  doc.text('Manajemen SGBA', pageWidth - marginX - 30, sigY + 4.5, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.line(marginX + 4, sigY + 20, marginX + 48, sigY + 20);
  doc.line(pageWidth - marginX - 52, sigY + 20, pageWidth - marginX - 8, sigY + 20);

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.text(
      `SGBA — Semen Gresik Basketball Academy · Halaman ${i} dari ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: 'center' }
    );
  }

  const filename = `SGBA_Roaster_${sanitizeFileSlug(config.kelompok)}_${sanitizeFileSlug(
    config.tahunAjaran
  )}_${config.quarter}.pdf`;

  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}

/**
 * Exports the ranked roster with all selected Report Card parameters to Excel (.xlsx).
 */
export function downloadRosterExcel(config: RosterExportConfig): string {
  const activeParamList = getSelectedParamMetaList(config.selectedParams);

  const sheetRows = config.rows.map((row) => {
    const base: Record<string, string | number> = {
      Rank: row.rank,
      'No Induk': row.student.nomor_id,
      'No Jersey': row.student.nomor_punggung ? `#${row.student.nomor_punggung}` : '-',
      'Nama Lengkap': row.student.nama,
      Kelas: row.student.kelas || '-',
      'Nama Jersey': row.student.nama_jersey || '-',
      'Size Jersey': row.student.size_jersey || '-',
      'Kelompok Umur': row.student.kelompok,
      Posisi: row.student.posisi || '-',
      'Tinggi (cm)': row.student.tinggi_cm ?? '-',
      'Berat (kg)': row.student.berat_kg ?? '-',
      [`Skor Utama (${config.sortLabel})`]: row.evaluation ? row.metricScore : '-',
      'Rata-rata Parameter Terpilih': row.evaluation ? row.selectedAvgScore : '-',
      'Total Poin (/150)': row.evaluation ? row.totalPoints : '-',
      'Kehadiran (%)': row.evaluation ? `${row.attendance}%` : '-',
      Level: row.level,
    };

    // Category averages
    SKILL_CATEGORIES.forEach((cat) => {
      base[`Avg ${cat.label}`] = row.evaluation
        ? Number(getCategoryAverage(row.evaluation, cat.id).toFixed(2))
        : '-';
    });

    // Selected individual report parameters
    activeParamList.forEach((p) => {
      base[`${p.category} - ${p.label}`] = row.evaluation
        ? Number(row.evaluation[p.key] ?? 0)
        : '-';
    });

    return base;
  });

  const ws = XLSX.utils.json_to_sheet(sheetRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Roaster_${sanitizeFileSlug(config.kelompok).slice(0, 20)}`);
  const filename = `SGBA_Roaster_${sanitizeFileSlug(config.kelompok)}_${sanitizeFileSlug(
    config.tahunAjaran
  )}_${config.quarter}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function buildRosterPrintHtml(config: RosterExportConfig): string {
  const activeCategories = getActiveCategories(config.selectedParams);
  const activeParamList = getSelectedParamMetaList(config.selectedParams);
  const useDetailedCols =
    config.columnView === 'detailed' && activeParamList.length > 0 && activeParamList.length <= 12;
  const logoUrl =
    typeof window !== 'undefined'
      ? new URL(SGBA_LOGO_PATH, window.location.origin).href
      : SGBA_LOGO_PATH;

  const dynamicHeaders = useDetailedCols
    ? activeParamList.map((p) => `<th>${escapeHtml(p.shortLabel)}<br/><small>${escapeHtml(p.category)}</small></th>`)
    : activeCategories.map((c) => `<th>${escapeHtml(c.label)}</th>`);

  const rowsHtml = config.rows
    .map((row) => {
      const dynamicCells = useDetailedCols
        ? activeParamList.map(
            (p) =>
              `<td class="num">${row.evaluation ? escapeHtml(row.evaluation[p.key] ?? 0) : '-'}</td>`
          )
        : activeCategories.map((cat) => {
            if (!row.evaluation) return '<td class="num">-</td>';
            const sum = cat.activeParams.reduce(
              (acc, p) => acc + (Number(row.evaluation?.[p.key]) || 0),
              0
            );
            return `<td class="num">${(sum / cat.activeParams.length).toFixed(1)}</td>`;
          });

      return `
        <tr>
          <td class="num rank">#${row.rank}</td>
          <td>
            <div class="name">${escapeHtml(row.student.nama)}</div>
            <div class="sub">ID: ${escapeHtml(row.student.nomor_id)} · #${escapeHtml(row.student.nomor_punggung)}</div>
          </td>
          <td>${escapeHtml(row.student.posisi || '-')}</td>
          <td class="num">${row.student.tinggi_cm || '-'} / ${row.student.berat_kg || '-'}</td>
          ${dynamicCells.join('')}
          <td class="num highlight">${row.evaluation ? `${escapeHtml(row.metricScore)} ${escapeHtml(config.sortMaxLabel)}` : '-'}</td>
          <td class="num bold">${row.evaluation ? `${row.totalPoints}/150` : '-'}</td>
          <td class="num">${row.evaluation ? `${row.attendance}%` : '-'}</td>
          <td class="num">${escapeHtml(row.level)}</td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Roaster SGBA - ${escapeHtml(config.kelompok)} (${escapeHtml(config.tahunAjaran)} ${escapeHtml(config.quarter)})</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @page { size: A4 ${useDetailedCols ? 'landscape' : 'portrait'}; margin: 10mm; }
    body { font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0F172A; margin: 0; padding: 0; background: #fff; }
    .kop { background: #142157; color: #fff; padding: 14px 18px; display: flex; align-items: center; justify-content: space-between; border-bottom: 4px solid #C8232C; }
    .kop-left { display: flex; align-items: center; gap: 12px; }
    .kop img { width: 48px; height: 48px; object-fit: contain; background: #fff; border-radius: 10px; padding: 3px; }
    .kicker { font-size: 9px; font-weight: 800; letter-spacing: 0.14em; color: #FCA5A5; text-transform: uppercase; }
    .title { font-size: 16px; font-weight: 800; margin: 2px 0; }
    .meta { font-size: 10px; color: #CBD5E1; }
    .summary { background: #F5F7FC; border: 1px solid #CBD5E1; padding: 8px 12px; font-size: 10px; margin: 10px 0; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th { background: #142157; color: #fff; padding: 6px 5px; border: 1px solid #CBD5E1; text-align: center; font-size: 9px; }
    th small { font-weight: 500; color: #FCA5A5; font-size: 8px; }
    td { padding: 5px 6px; border: 1px solid #E2E8F0; vertical-align: middle; }
    tr:nth-child(even) { background: #F8FAFC; }
    .num { text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .rank { font-weight: 800; color: #142157; }
    .name { font-weight: 700; color: #0F172A; }
    .sub { font-size: 8.5px; color: #64748B; font-family: monospace; }
    .highlight { background: #FEF2F2 !important; color: #C8232C; font-weight: 800; }
    .bold { font-weight: 700; color: #142157; }
    .sigs { display: flex; justify-content: space-between; margin-top: 24px; padding: 0 32px; font-size: 10px; text-align: center; page-break-inside: avoid; }
    .sig-line { margin-top: 42px; border-top: 1px solid #475569; padding-top: 4px; min-width: 140px; font-weight: 700; color: #142157; }
  </style>
</head>
<body>
  <div class="kop">
    <div class="kop-left">
      <img src="${escapeHtml(logoUrl)}" alt="SGBA" />
      <div>
        <div class="kicker">Official Squad Roaster · Semen Gresik Basketball Academy</div>
        <div class="title">ROASTER ${escapeHtml(config.kelompok)} (Top ${config.rows.length})</div>
        <div class="meta">Tahun Ajaran ${escapeHtml(config.tahunAjaran)} · Quarter ${escapeHtml(config.quarter)} · Urutan: ${escapeHtml(config.sortLabel)}</div>
      </div>
    </div>
    <div class="meta" style="text-align:right;">Dicetak: ${escapeHtml(formatIndonesianDate(new Date().toISOString()))}</div>
  </div>
  <div class="summary">
    <strong>Parameter Raport Aktif (${config.selectedParams.length}/15):</strong>
    ${escapeHtml(activeParamList.map((p) => `${p.category}: ${p.label}`).join(' · '))}
  </div>
  <table>
    <thead>
      <tr>
        <th>RANK</th>
        <th style="text-align:left;">ATLET</th>
        <th style="text-align:left;">POSISI</th>
        <th>TB/BB</th>
        ${dynamicHeaders.join('')}
        <th style="background:#C8232C;">${escapeHtml(config.sortLabel.toUpperCase())}</th>
        <th>TOTAL</th>
        <th>HADIR</th>
        <th>LEVEL</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
  <div class="sigs">
    <div>
      <div>Disusun oleh,</div>
      <div class="sig-line">Head Coach SGBA</div>
    </div>
    <div>
      <div>Gresik, ${escapeHtml(formatIndonesianDate(new Date().toISOString()))}</div>
      <div class="sig-line">Manajemen SGBA</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Prints the official SGBA Roster sheet cleanly via a hidden iframe (no popup blockers),
 * falling back to a printable HTML file download if printing is blocked by a sandboxed iframe.
 */
export function printRosterSheet(config: RosterExportConfig): {
  ok: boolean;
  usedFallbackDownload: boolean;
} {
  const html = buildRosterPrintHtml(config);

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (frameDoc && iframe.contentWindow) {
      frameDoc.open();
      frameDoc.write(html);
      frameDoc.close();

      window.setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // ignore
        } finally {
          window.setTimeout(() => {
            if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          }, 1500);
        }
      }, 300);

      return { ok: true, usedFallbackDownload: false };
    }
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  } catch {
    // Fallback below
  }

  // Fallback: download printable HTML document
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const filename = `SGBA_Roaster_${sanitizeFileSlug(config.kelompok)}_${sanitizeFileSlug(
    config.tahunAjaran
  )}_${config.quarter}.html`;
  triggerBlobDownload(blob, filename);
  return { ok: false, usedFallbackDownload: true };
}
