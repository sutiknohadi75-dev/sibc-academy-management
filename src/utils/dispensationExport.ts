import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { DispensationLetter } from '../types';
import { MONTH_NAMES } from '../types';

export const SGBC_KOP_LOGO_PATH = '/assets/sgbc/sgbc-kop-logo.jpg';
export const SGBC_STAMP_PATH = '/assets/sgbc/sgbc-stamp.jpg';
export const SGBC_SIGNATURE_PATH = '/assets/sgbc/sgbc-signature.png';

/**
 * Baseline penomoran surat sesuai dokumen resmi terakhir:
 * No : 151/SGBC/X/2026
 * - Nomor urut dimulai setelah 151 (152, 153, dst.)
 * - Kode angka Romawi terikat pada tahun berjalan: 2026 = X (10), 2027 = XI (11), 2028 = XII (12), dst.
 */
export const DISPENSATION_BASE_SEQ = 151;
export const DISPENSATION_BASE_YEAR = 2026;
export const DISPENSATION_BASE_ROMAN_NUM = 10;

export const DISPENSATION_OPENING_TEXT =
  'Disampaikan dengan hormat bahwa kami akan mengikuti Event Bola Basket Lionheart se Jawa Timur. Adapun pelaksanaan kegiatan tersebut adalah sebagai berikut :';

export const DISPENSATION_BRIDGE_TEXT =
  'Guna mendukung kegiatan tersebut, maka kami Mohon Bapak memberikan dispensasi kepada atlit sebagai berikut :';

export const DISPENSATION_CLOSING_TEXT =
  'Atas perhatian dan dukungannya kami ucapkan terima kasih.';

export const DISPENSATION_SIGNER_TITLE = 'Ketua SGBC';
export const DISPENSATION_SIGNER_NAME = 'Wakhid Wahyudi, ST';

export function toRomanNumeral(num: number): string {
  const safe = Math.max(1, Math.min(3999, Math.floor(num)));
  const table: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = safe;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

/**
 * Menghasilkan kode Romawi dinamis berdasarkan tahun berjalan:
 * 2026 -> X (10), 2027 -> XI (11), 2028 -> XII (12), dst.
 */
export function getDispensationRomanForYear(year: number): string {
  const offset = year - DISPENSATION_BASE_YEAR;
  const romanNumber = Math.max(1, DISPENSATION_BASE_ROMAN_NUM + offset);
  return toRomanNumeral(romanNumber);
}

export function buildDispensationNumber(seq: number, year: number): {
  nomor_urut: number;
  kode_romawi: string;
  tahun: number;
  nomor_surat: string;
} {
  const nomor_urut = Math.max(1, Math.floor(seq));
  const kode_romawi = getDispensationRomanForYear(year);
  return {
    nomor_urut,
    kode_romawi,
    tahun: year,
    nomor_surat: `${nomor_urut}/SGBC/${kode_romawi}/${year}`,
  };
}

export function formatHariTanggalLine(hari: string, tanggal: string): string {
  const h = hari.trim();
  const t = tanggal.trim();
  if (h && t) return `${h}, ${t}`;
  return h || t || '-';
}

export function formatIndonesianLetterDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!match) return isoDate || '-';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTH_NAMES[monthIdx] || '';
  if (!monthName || !day || !year) return isoDate;
  return `${day} ${monthName} ${year}`;
}

interface LoadedImageAsset {
  dataUrl: string;
  width: number;
  height: number;
}

async function loadImageDataUrl(src: string): Promise<LoadedImageAsset | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const isPng = src.toLowerCase().endsWith('.png');
        resolve({
          dataUrl: canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.96),
          width: w,
          height: h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function sanitizeFilenameSlug(text: string): string {
  return text
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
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
 * Mengekspor Surat Permohonan Dispensasi SGBC menjadi PDF A4
 * dengan kop surat, tabel atlit, stempel biru, dan tanda tangan Ketua SGBC
 * yang identik dengan format resmi terlampir.
 */
export async function downloadDispensationPdf(
  letter: DispensationLetter
): Promise<string> {
  const [kopLogo, stampImg, sigImg] = await Promise.all([
    loadImageDataUrl(SGBC_KOP_LOGO_PATH),
    loadImageDataUrl(SGBC_STAMP_PATH),
    loadImageDataUrl(SGBC_SIGNATURE_PATH),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const bodyLeft = 25;
  const bodyRight = 20;
  const bodyWidth = pageWidth - bodyLeft - bodyRight;

  // -------------------------------------------------------------------------
  // 1. KOP SURAT RESMI SGBC
  // -------------------------------------------------------------------------
  if (kopLogo) {
    const logoW = 31;
    const logoH = (kopLogo.height / kopLogo.width) * logoW;
    doc.addImage(kopLogo.dataUrl, 'JPEG', 11, 10.5, logoW, logoH);
  }

  const headerTextCenterX = 116;

  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.text('SEMEN GRESIK BASKETBALL CLUB', headerTextCenterX, 17, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('Desa Sumber Arum, Kec. Kerek – Kab. Tuban', headerTextCenterX, 25, {
    align: 'center',
  });

  // Email & Telp line with authentic underline matching the official letterhead
  const emailPrefix = 'Email : ';
  const emailValue = 'sibc1122007@gmail.com';
  const telpSep = '  ';
  const telpValue = 'Telp : 085732036842';
  const fullContactLine = `${emailPrefix}${emailValue}${telpSep}${telpValue}`;
  const fullContactW = doc.getTextWidth(fullContactLine);
  const contactStartX = headerTextCenterX - fullContactW / 2;
  const contactY = 30.2;

  doc.setTextColor(0, 0, 0);
  doc.text(emailPrefix, contactStartX, contactY);
  const emailX = contactStartX + doc.getTextWidth(emailPrefix);

  doc.setTextColor(17, 68, 170);
  doc.text(emailValue, emailX, contactY);
  const emailW = doc.getTextWidth(emailValue);
  doc.setDrawColor(17, 68, 170);
  doc.setLineWidth(0.22);
  doc.line(emailX, contactY + 0.7, emailX + emailW, contactY + 0.7);

  const telpX = emailX + emailW + doc.getTextWidth(telpSep);
  doc.setTextColor(0, 0, 0);
  doc.text(telpValue, telpX, contactY);
  const telpW = doc.getTextWidth(telpValue);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.22);
  doc.line(telpX, contactY + 0.7, telpX + telpW, contactY + 0.7);

  // Solid thick black letterhead rule spanning page width
  doc.setFillColor(0, 0, 0);
  doc.rect(0, 34.5, pageWidth, 1.5, 'F');

  // -------------------------------------------------------------------------
  // 2. NOMOR, KEPADA YTH., HAL
  // -------------------------------------------------------------------------
  let y = 44.5;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);

  const metaColonX = 50.5;
  const metaValueX = 54.5;

  doc.text('No', bodyLeft, y);
  doc.text(':', metaColonX, y);
  doc.text(letter.nomor_surat, metaValueX, y);

  y += 7.8;
  doc.text('Kepada Yth.', bodyLeft, y);
  doc.text(':', metaColonX, y);
  const kepadaLines = doc.splitTextToSize(
    letter.kepada_yth.trim() || '-',
    pageWidth - metaValueX - bodyRight
  );
  doc.text(kepadaLines, metaValueX, y);
  y += Math.max(1, kepadaLines.length) * 5.2 + 2.8;

  doc.text('Hal', bodyLeft, y);
  doc.text(':', metaColonX, y);
  doc.setFont('helvetica', 'bold');
  const halText = 'Permohonan Dispensasi';
  doc.text(halText, metaValueX, y);
  const halW = doc.getTextWidth(halText);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.line(metaValueX, y + 0.8, metaValueX + halW, y + 0.8);

  // -------------------------------------------------------------------------
  // 3. PARAGRAF PEMBUKA & DETAIL PELAKSANAAN
  // -------------------------------------------------------------------------
  y += 11.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const openingLines = doc.splitTextToSize(DISPENSATION_OPENING_TEXT, bodyWidth);
  doc.text(openingLines, bodyLeft, y, { lineHeightFactor: 1.45 });
  y += openingLines.length * 5.8 + 2.5;

  const detailLabelX = 37.5;
  const detailColonX = 76;
  const detailValX = 88;
  const detailValWidth = pageWidth - detailValX - bodyRight;

  const detailRows: [string, string][] = [
    ['Hari, Tanggal', formatHariTanggalLine(letter.hari, letter.tanggal)],
    ['Waktu', letter.waktu.trim() || '-'],
    ['Tempat', letter.tempat.trim() || '-'],
  ];

  detailRows.forEach(([label, val]) => {
    doc.text(label, detailLabelX, y);
    doc.text(':', detailColonX, y);
    const wrapped = doc.splitTextToSize(val, detailValWidth);
    doc.text(wrapped, detailValX, y, { lineHeightFactor: 1.38 });
    y += Math.max(1, wrapped.length) * 5.2 + 1.8;
  });

  y += 1.5;
  const bridgeLines = doc.splitTextToSize(DISPENSATION_BRIDGE_TEXT, bodyWidth);
  doc.text(bridgeLines, bodyLeft, y, { lineHeightFactor: 1.42 });
  y += bridgeLines.length * 5.6 + 2.5;

  // -------------------------------------------------------------------------
  // 4. TABEL LAMPIRAN ATLIT
  // -------------------------------------------------------------------------
  const tableRows =
    letter.athletes.length > 0
      ? letter.athletes.map((ath, idx) => [
          String(idx + 1),
          ath.nama.trim() || '-',
          ath.sekolah.trim() || '-',
          ath.kelas.trim() || '-',
        ])
      : [['1', '-', '-', '-']];

  autoTable(doc, {
    startY: y,
    margin: { left: 16.5, right: 9 },
    head: [['NO', 'NAMA ATLIT', 'SEKOLAH', 'KELAS']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 10,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: { top: 2.1, right: 3, bottom: 2.1, left: 3 },
      valign: 'middle',
    },
    headStyles: {
      fillColor: [32, 55, 100],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 10,
      cellPadding: { top: 2.6, right: 3, bottom: 2.6, left: 3 },
    },
    columnStyles: {
      0: { cellWidth: 11.5, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 80, halign: 'left' },
      2: { cellWidth: 62, halign: 'center' },
      3: { cellWidth: 31, halign: 'center' },
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? y + 30;

  // -------------------------------------------------------------------------
  // 5. PENUTUP & TANDA TANGAN + STEMPEL KETUA SGBC
  // -------------------------------------------------------------------------
  let sigY = finalY + 8.5;
  if (sigY + 52 > pageHeight - 12) {
    doc.addPage();
    sigY = 24;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 0, 0);
  doc.text(DISPENSATION_CLOSING_TEXT, bodyLeft, sigY);

  const dateStr = formatIndonesianLetterDate(letter.tanggal_surat_iso);
  const sigCenterX = 165;

  sigY += 8.5;
  doc.text(`Tuban, ${dateStr}`, sigCenterX, sigY, { align: 'center' });

  sigY += 9;
  doc.text(DISPENSATION_SIGNER_TITLE, sigCenterX - 11, sigY, { align: 'center' });

  const stampTopY = sigY + 2;
  if (stampImg) {
    const stampW = 35;
    const stampH = (stampImg.height / stampImg.width) * stampW;
    doc.addImage(stampImg.dataUrl, 'JPEG', sigCenterX - 31, stampTopY, stampW, stampH);
  }
  if (sigImg) {
    const sigW = 31;
    const sigH = (sigImg.height / sigImg.width) * sigW;
    doc.addImage(sigImg.dataUrl, 'PNG', sigCenterX - 13, stampTopY - 3.5, sigW, sigH);
  }

  const signerNameY = stampTopY + 25.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(DISPENSATION_SIGNER_NAME, sigCenterX, signerNameY, { align: 'center' });
  const nameW = doc.getTextWidth(DISPENSATION_SIGNER_NAME);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.line(
    sigCenterX - nameW / 2,
    signerNameY + 0.8,
    sigCenterX + nameW / 2,
    signerNameY + 0.8
  );

  const safeNomor = sanitizeFilenameSlug(letter.nomor_surat);
  const filename = `Permohonan_Dispensasi_${safeNomor}.pdf`;
  return triggerPdfDownload(doc, filename);
}
