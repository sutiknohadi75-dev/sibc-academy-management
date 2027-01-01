import { SGBA_LOGO_PATH } from '../components/AcademyLogo';
import type { Student } from '../types';
import {
  formatBirthDateDisplay,
  formatDynamicAge,
  getEffectiveKuInfo,
  getStudentInitials,
} from './calculations';

function escapeHtml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeSvgElement(
  svg: SVGSVGElement | null,
  fallbackWidth: number,
  fallbackHeight: number
): string {
  if (!svg) return '';
  const clone = svg.cloneNode(true) as SVGSVGElement;
  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const rect = svg.getBoundingClientRect();
  const width = Math.round(rect.width) || fallbackWidth;
  const height = Math.round(rect.height) || fallbackHeight;
  if (!clone.getAttribute('width')) {
    clone.setAttribute('width', String(width));
  }
  if (!clone.getAttribute('height')) {
    clone.setAttribute('height', String(height));
  }
  return new XMLSerializer().serializeToString(clone);
}

function extractCardAssets(cardEl: HTMLElement): {
  logoUrl: string;
  barcodeSvg: string;
} {
  const barcodeEl = cardEl.querySelector<SVGSVGElement>(
    'svg[aria-label^="Barcode ID"]'
  );
  const resolvedLogoUrl =
    typeof window !== 'undefined'
      ? new URL(SGBA_LOGO_PATH, window.location.origin).href
      : SGBA_LOGO_PATH;

  return {
    logoUrl: resolvedLogoUrl,
    barcodeSvg: serializeSvgElement(barcodeEl, 260, 58),
  };
}

function buildStudentIdCardPrintHtml(
  student: Student,
  assets: { logoUrl: string; barcodeSvg: string; photoUrl?: string }
): string {
  const safeName = escapeHtml(student.nama);
  const safeId = escapeHtml(student.nomor_id);
  const safeJersey = escapeHtml(student.nomor_punggung);
  const kuInfo = getEffectiveKuInfo(student);
  const safeKu = escapeHtml(
    `${student.kelompok}${kuInfo.effectiveKu !== '-' ? ` · ${kuInfo.effectiveKu}` : ''}`
  );
  const safeGender = escapeHtml(student.gender);
  const safeKelas = escapeHtml(student.kelas || '-');
  const safeJerseyInfo = escapeHtml(
    [
      student.nama_jersey || '',
      student.size_jersey ? `Size ${student.size_jersey}` : '',
    ]
      .filter(Boolean)
      .join(' · ') || student.posisi || 'Belum diatur'
  );
  const birthDisplay = student.tanggal_lahir
    ? formatBirthDateDisplay(student.tanggal_lahir)
    : student.tahun_kelahiran > 1920
      ? `Th. ${student.tahun_kelahiran}`
      : 'Belum diatur';
  const safeBirthAge = `${escapeHtml(birthDisplay)} · ${escapeHtml(
    formatDynamicAge(student.tanggal_lahir, new Date(), '-', student.tahun_kelahiran)
  )}`;
  const safeLogoUrl = escapeHtml(assets.logoUrl);
  const safeInitials = escapeHtml(getStudentInitials(student.nama));

  const photoMarkup = assets.photoUrl
    ? `<img src="${escapeHtml(assets.photoUrl)}" alt="${safeName}" />`
    : `<div class="photo-fallback"><div class="photo-initials">${safeInitials}</div><div class="photo-tag">SGBA</div></div>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kartu Anggota SGBA - ${safeName} (${safeId})</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }

    @page {
      size: auto;
      margin: 10mm;
    }

    body {
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F5F7FC;
      color: #142157;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .card-shell {
      width: 96mm;
      max-width: 100%;
      background: #FFFFFF;
      border-radius: 14px;
      border: 1px solid #CBD5E1;
      overflow: hidden;
      box-shadow: 0 10px 25px rgba(20, 33, 87, 0.14);
    }

    .card-header {
      background: #142157;
      color: #FFFFFF;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .brand-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .logo-box {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #FFFFFF;
      border: 2px solid #C8232C;
      padding: 2px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .logo-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }

    .brand-title {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #FFFFFF;
      line-height: 1.15;
    }

    .brand-sub {
      font-size: 9.5px;
      color: #BFDBFE;
      margin-top: 2px;
    }

    .jersey-num {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 800;
      color: #FCA5A5;
      white-space: nowrap;
    }

    .accent-stripe {
      height: 4px;
      background: #C8232C;
    }

    .card-body {
      padding: 16px 18px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      background: #FFFFFF;
    }

    .athlete-info {
      flex: 1;
      min-width: 0;
    }

    .label {
      font-size: 9px;
      font-weight: 600;
      color: #94A3B8;
      margin-bottom: 1px;
    }

    .athlete-name {
      font-size: 15px;
      font-weight: 800;
      color: #142157;
      line-height: 1.25;
      margin-bottom: 9px;
      word-break: break-word;
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px 10px;
    }

    .meta-full {
      grid-column: span 2;
    }

    .meta-value {
      font-size: 10.5px;
      font-weight: 600;
      color: #334155;
      line-height: 1.3;
    }

    .meta-value.mono {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #142157;
    }

    .meta-value.ku {
      color: #C8232C;
      font-weight: 700;
    }

    .meta-value.pos {
      color: #142157;
      font-weight: 700;
    }

    .photo-box {
      flex-shrink: 0;
      width: 82px;
      height: 104px;
      border-radius: 10px;
      border: 2px solid #E2E8F0;
      overflow: hidden;
      background: #F1F5F9;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .photo-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .photo-fallback {
      width: 100%;
      height: 100%;
      background: linear-gradient(135deg, #142157 0%, #C8232C 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: #FFFFFF;
    }

    .photo-initials {
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .photo-tag {
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #DBEAFE;
      margin-top: 4px;
    }

    .card-footer {
      padding: 12px 18px 14px;
      background: #F8FAFC;
      border-top: 1px solid #E2E8F0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .card-footer svg {
      max-width: 100%;
      height: auto;
      display: block;
    }

    @media print {
      body {
        background: #FFFFFF !important;
        padding: 0 !important;
        min-height: auto !important;
        display: block !important;
      }

      .card-shell {
        margin: 0 auto !important;
        box-shadow: none !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
    }
  </style>
</head>
<body>
  <div class="card-shell">
    <div class="card-header">
      <div class="brand-group">
        <div class="logo-box"><img src="${safeLogoUrl}" alt="SGBA" /></div>
        <div>
          <div class="brand-title">SGBA</div>
          <div class="brand-sub">Semen Gresik Basketball Academy</div>
        </div>
      </div>
      <div class="jersey-num">#${safeJersey}</div>
    </div>
    <div class="accent-stripe"></div>
    <div class="card-body">
      <div class="athlete-info">
        <div class="label">Nama Atlet</div>
        <div class="athlete-name">${safeName}</div>
        <div class="meta-grid">
          <div>
            <div class="label">No Induk</div>
            <div class="meta-value mono">${safeId}</div>
          </div>
          <div>
            <div class="label">Kelompok Umur</div>
            <div class="meta-value ku">${safeKu}</div>
          </div>
          <div>
            <div class="label">Kelas / L/P</div>
            <div class="meta-value">${safeKelas} · ${safeGender}</div>
          </div>
          <div>
            <div class="label">Lahir / Usia</div>
            <div class="meta-value">${safeBirthAge}</div>
          </div>
          <div class="meta-full">
            <div class="label">Nama & Size Jersey</div>
            <div class="meta-value pos">${safeJerseyInfo}</div>
          </div>
        </div>
      </div>
      <div class="photo-box">${photoMarkup}</div>
    </div>
    <div class="card-footer">${assets.barcodeSvg}</div>
  </div>
</body>
</html>`;
}

export function printStudentIdCard(
  student: Student,
  cardEl: HTMLElement | null,
  photoUrl?: string
): { ok: true } | { ok: false; reason: 'popup_blocked' | 'missing_card' } {
  if (!cardEl) {
    return { ok: false, reason: 'missing_card' };
  }

  const assets = extractCardAssets(cardEl);
  const html = buildStudentIdCardPrintHtml(student, { ...assets, photoUrl });

  let printWindow: Window | null = null;
  try {
    printWindow = window.open(
      '',
      '_blank',
      'width=540,height=660,menubar=no,toolbar=no,location=no,status=no'
    );
  } catch {
    printWindow = null;
  }

  if (!printWindow || printWindow.closed || typeof printWindow.document === 'undefined') {
    return { ok: false, reason: 'popup_blocked' };
  }

  try {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      try {
        printWindow?.focus();
        printWindow?.print();
      } catch {
        // Ignore if user already closed window
      }
    };

    printWindow.onafterprint = () => {
      try {
        printWindow?.close();
      } catch {
        // Ignore close errors
      }
    };

    if (printWindow.document.readyState === 'complete') {
      window.setTimeout(triggerPrint, 300);
    } else {
      printWindow.onload = () => {
        window.setTimeout(triggerPrint, 220);
      };
      window.setTimeout(triggerPrint, 650);
    }

    return { ok: true };
  } catch {
    try {
      printWindow.close();
    } catch {
      // ignore
    }
    return { ok: false, reason: 'popup_blocked' };
  }
}

export function downloadStudentBarcodeSvg(
  student: Student,
  cardEl: HTMLElement | null
): boolean {
  if (!cardEl) return false;
  const svg = cardEl.querySelector<SVGSVGElement>('svg[aria-label^="Barcode ID"]');
  if (!svg) return false;

  const source = serializeSvgElement(svg, 260, 58);
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `barcode-sgba-${student.nomor_id}-${student.nama.replace(/\s+/g, '_')}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function loadSvgAsImage(svgMarkup: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!svgMarkup) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  });
}

function loadImageUrl(url?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [text];
}

export async function downloadStudentIdCardPng(
  student: Student,
  cardEl: HTMLElement | null,
  photoUrl?: string
): Promise<boolean> {
  if (!cardEl) return false;

  const { logoUrl, barcodeSvg } = extractCardAssets(cardEl);
  const [logoImg, photoImg, barcodeImg] = await Promise.all([
    loadImageUrl(logoUrl),
    loadImageUrl(photoUrl),
    loadSvgAsImage(barcodeSvg),
  ]);

  // High-resolution crisp ID card (1000 x 680 px)
  const W = 1000;
  const H = 680;
  const pad = 24;
  const cardX = pad;
  const cardY = pad;
  const cardW = W - pad * 2;
  const cardH = H - pad * 2;
  const radius = 32;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Header (#142157 Royal Navy)
  const headerH = 144;
  ctx.fillStyle = '#142157';
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Logo shield white badge
  const logoBoxX = cardX + 42;
  const logoBoxY = cardY + 32;
  const logoBoxSize = 80;
  drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#C8232C';
  ctx.stroke();

  if (logoImg) {
    ctx.drawImage(
      logoImg,
      logoBoxX + 6,
      logoBoxY + 6,
      logoBoxSize - 12,
      logoBoxSize - 12
    );
  }

  // Brand title & subtitle
  ctx.fillStyle = '#FFFFFF';
  ctx.font =
    '800 34px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SGBA', logoBoxX + logoBoxSize + 24, cardY + 70);

  ctx.fillStyle = '#BFDBFE';
  ctx.font =
    '500 20px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    'Semen Gresik Basketball Academy',
    logoBoxX + logoBoxSize + 24,
    cardY + 102
  );

  // Jersey number on right
  ctx.fillStyle = '#FCA5A5';
  ctx.font =
    '800 34px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const jerseyText = `#${student.nomor_punggung}`;
  const jerseyWidth = ctx.measureText(jerseyText).width;
  ctx.fillText(jerseyText, cardX + cardW - 42 - jerseyWidth, cardY + 84);

  // Crimson accent stripe
  const stripeY = cardY + headerH;
  const stripeH = 10;
  ctx.fillStyle = '#C8232C';
  ctx.fillRect(cardX, stripeY, cardW, stripeH);

  // Body area
  const bodyTop = stripeY + stripeH;
  const footerH = 148;
  const footerTop = cardY + cardH - footerH;

  // Student Photo Portrait Box on right (replaces square QR code)
  const photoW = 198;
  const photoH = 248;
  const photoX = cardX + cardW - 42 - photoW;
  const photoY = bodyTop + 34;

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 22);
  ctx.clip();
  if (photoImg) {
    drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH);
  } else {
    const grad = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
    grad.addColorStop(0, '#142157');
    grad.addColorStop(1, '#C8232C');
    ctx.fillStyle = grad;
    ctx.fillRect(photoX, photoY, photoW, photoH);

    const initials = getStudentInitials(student.nama);
    ctx.fillStyle = '#FFFFFF';
    ctx.font =
      '800 64px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(initials, photoX + photoW / 2, photoY + photoH / 2 + 12);

    ctx.fillStyle = '#DBEAFE';
    ctx.font =
      '700 20px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('SGBA', photoX + photoW / 2, photoY + photoH / 2 + 52);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 22);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  // Left athlete text column
  const leftX = cardX + 42;
  const maxTextW = photoX - leftX - 32;

  ctx.fillStyle = '#94A3B8';
  ctx.font =
    '600 18px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Nama Atlet', leftX, bodyTop + 50);

  ctx.fillStyle = '#142157';
  ctx.font =
    '800 32px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const nameLines = wrapTextLines(ctx, student.nama, maxTextW, 2);
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, leftX, bodyTop + 90 + idx * 38);
  });

  // Metadata grid (Nomor ID, KU, Kategori, Lahir/Usia, Posisi)
  const gridStartY = bodyTop + (nameLines.length > 1 ? 168 : 144);
  const col2X = leftX + Math.min(285, Math.floor(maxTextW * 0.52));

  const drawMeta = (
    x: number,
    y: number,
    label: string,
    val: string,
    color: string,
    mono = false
  ) => {
    ctx.fillStyle = '#94A3B8';
    ctx.font =
      '600 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = color;
    ctx.font = mono
      ? '700 22px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
      : '700 22px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(val, x, y + 28);
  };

  const pngKuInfo = getEffectiveKuInfo(student);
  drawMeta(leftX, gridStartY, 'No Induk', student.nomor_id, '#142157', true);
  drawMeta(
    col2X,
    gridStartY,
    'Kelompok Umur',
    `${student.kelompok}${pngKuInfo.effectiveKu !== '-' ? ` · ${pngKuInfo.effectiveKu}` : ''}`,
    '#C8232C'
  );
  drawMeta(
    leftX,
    gridStartY + 62,
    'Kelas / L/P',
    `${student.kelas || '-'} · ${student.gender}`,
    '#334155'
  );
  const pngBirthDisplay = student.tanggal_lahir
    ? formatBirthDateDisplay(student.tanggal_lahir)
    : student.tahun_kelahiran > 1920
      ? `Th. ${student.tahun_kelahiran}`
      : 'Belum diatur';
  drawMeta(
    col2X,
    gridStartY + 62,
    'Lahir / Usia',
    `${pngBirthDisplay} · ${formatDynamicAge(
      student.tanggal_lahir,
      new Date(),
      '-',
      student.tahun_kelahiran
    )}`,
    '#334155'
  );
  drawMeta(
    leftX,
    gridStartY + 124,
    'Nama & Size Jersey',
    [
      student.nama_jersey || '',
      student.size_jersey ? `Size ${student.size_jersey}` : '',
    ]
      .filter(Boolean)
      .join(' · ') || student.posisi || 'Belum diatur',
    '#142157'
  );

  // Footer area
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(cardX, footerTop, cardW, footerH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX, footerTop);
  ctx.lineTo(cardX + cardW, footerTop);
  ctx.stroke();

  if (barcodeImg) {
    const maxBarcodeW = cardW - 140;
    const maxBarcodeH = footerH - 34;
    const aspect =
      barcodeImg.naturalWidth > 0 && barcodeImg.naturalHeight > 0
        ? barcodeImg.naturalWidth / barcodeImg.naturalHeight
        : 4.2;
    let drawW = Math.min(maxBarcodeW, maxBarcodeH * aspect);
    let drawH = drawW / aspect;
    if (drawH > maxBarcodeH) {
      drawH = maxBarcodeH;
      drawW = drawH * aspect;
    }
    const bx = cardX + (cardW - drawW) / 2;
    const by = footerTop + (footerH - drawH) / 2;
    ctx.drawImage(barcodeImg, bx, by, drawW, drawH);
  }

  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  const safeFileName = student.nama.replace(/[^a-zA-Z0-9_-]+/g, '_');

  return new Promise<boolean>((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kartu-anggota-sgba-${student.nomor_id}-${safeFileName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      resolve(true);
    }, 'image/png');
  });
}
