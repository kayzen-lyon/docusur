// Vague 2 de nouveaux outils : images, extraction, imposition, lecture QR.
import type { ProcessorFn, ProcessedResult } from './types';

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as unknown as ArrayBuffer], { type: 'application/pdf' });
const loadPdfLib = () => import('pdf-lib');
const loadPdfJs = async () => {
  const pdfjsLib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib;
};

function fmtBytes(b: number): string {
  if (b < 1024) return b + ' o';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' Ko';
  return (b / (1024 * 1024)).toFixed(1) + ' Mo';
}

async function loadImageEl(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Image illisible.')); img.src = url; });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

// ============ IMAGES ============

export const imageCompress: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Chargement de l\'image…');
  const q = Number(options?.quality ?? 70) / 100;
  const img = await loadImageEl(files[0]);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  onProgress(60, 'Recompression…');
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', q));
  const orig = files[0].size;
  const reduction = Math.max(0, (1 - blob.size / orig) * 100).toFixed(1);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: files[0].name.replace(/\.[^.]+$/, '') + '_compressé.jpg' }],
    message: blob.size < orig ? `Taille réduite de ${reduction}% (${fmtBytes(orig)} → ${fmtBytes(blob.size)}).` : `Image déjà optimisée (${fmtBytes(orig)}).`,
  };
};

export const imageConvert: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Chargement de l\'image…');
  const target = (options?.format as string) || 'webp';
  const mime = target === 'png' ? 'image/png' : target === 'jpg' ? 'image/jpeg' : 'image/webp';
  const img = await loadImageEl(files[0]);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(img, 0, 0);
  onProgress(60, 'Conversion…');
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), mime, 0.92));
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: files[0].name.replace(/\.[^.]+$/, '') + '.' + target }],
    message: `Image convertie en ${target.toUpperCase()}.`,
  };
};

export const heicToJpg: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Décodage HEIC…');
  const heic2any = (await import('heic2any')).default;
  const out = await heic2any({ blob: files[0], toType: 'image/jpeg', quality: 0.92 });
  const blob = Array.isArray(out) ? out[0] : out;
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: blob as Blob, filename: files[0].name.replace(/\.(heic|heif)$/i, '') + '.jpg' }],
    message: 'Photo HEIC (iPhone) convertie en JPG.',
  };
};

// ============ PDF ============

export const bookletImpose: ProcessorFn = async (files, onProgress) => {
  // Imposition livret (piqûre à cheval) : 2 pages par face, ordre de pliage.
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const n = src.getPageCount();
  const padded = Math.ceil(n / 4) * 4;
  // Ordre des pages sur les feuilles (recto/verso alternés)
  const order: number[] = [];
  let left = padded, right = 1;
  for (let i = 0; i < padded / 2; i++) {
    if (i % 2 === 0) { order.push(left, right); } else { order.push(right, left); }
    left--; right++;
  }
  const out = await PDFDocument.create();
  const A4 = [842, 595]; // paysage : 2 pages A5 côte à côte
  for (let i = 0; i < order.length; i += 2) {
    onProgress(20 + (i / order.length) * 70, `Feuille ${Math.floor(i / 2) + 1}…`);
    const sheet = out.addPage([A4[0], A4[1]]);
    for (let j = 0; j < 2; j++) {
      const pageNum = order[i + j];
      if (pageNum < 1 || pageNum > n) continue; // page blanche de bourrage
      const embedded = await out.embedPage(src.getPage(pageNum - 1));
      const cellW = A4[0] / 2;
      const scale = Math.min(cellW / embedded.width, A4[1] / embedded.height) * 0.95;
      const w = embedded.width * scale, h = embedded.height * scale;
      sheet.drawPage(embedded, { x: j * cellW + (cellW - w) / 2, y: (A4[1] - h) / 2, xScale: scale, yScale: scale });
    }
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_livret.pdf' }], message: 'Livret prêt à imprimer en recto-verso (bord court), à plier et agrafer.' };
};

export const batesNumbering: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await PDFDocument.load(await files[0].arrayBuffer());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const prefix = (options?.prefix as string) || '';
  const start = Number(options?.start || 1);
  const pad = Number(options?.pad || 6);
  onProgress(40, 'Numérotation Bates…');
  doc.getPages().forEach((page, i) => {
    const { width } = page.getSize();
    const label = `${prefix}${String(start + i).padStart(pad, '0')}`;
    const w = font.widthOfTextAtSize(label, 9);
    page.drawText(label, { x: width - w - 30, y: 20, size: 9, font, color: rgb(0.2, 0.2, 0.2) });
  });
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await doc.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_bates.pdf' }], message: `Numérotation Bates appliquée (${prefix}${String(start).padStart(pad, '0')}…).` };
};

export const invertColors: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  const pdfjsLib = await loadPdfJs();
  const { PDFDocument } = await loadPdfLib();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  const out = await PDFDocument.create();
  for (let i = 0; i < doc.numPages; i++) {
    onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
    const page = await doc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;
    const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = im.data;
    for (let p = 0; p < d.length; p += 4) { d[p] = 255 - d[p]; d[p + 1] = 255 - d[p + 1]; d[p + 2] = 255 - d[p + 2]; }
    ctx.putImageData(im, 0, 0);
    const jpg = await (await fetch(canvas.toDataURL('image/jpeg', 0.85))).arrayBuffer();
    const embedded = await out.embedJpg(jpg);
    const w = viewport.width / 2, h = viewport.height / 2;
    out.addPage([w, h]).drawImage(embedded, { x: 0, y: 0, width: w, height: h });
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_nuit.pdf' }], message: 'Couleurs inversées (mode nuit) pour une lecture reposante.' };
};

export const pdfToMarkdown: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Extraction…');
  const pdfjsLib = await loadPdfJs();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  let md = '';
  for (let i = 0; i < doc.numPages; i++) {
    onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
    const content = await (await doc.getPage(i + 1)).getTextContent();
    const rows: Record<number, { x: number; s: string; h: number }[]> = {};
    for (const it of content.items as { str: string; transform: number[]; height: number }[]) {
      if (!it.str) continue;
      const y = Math.round(it.transform[5]);
      (rows[y] ||= []).push({ x: it.transform[4], s: it.str, h: it.height || 11 });
    }
    for (const y of Object.keys(rows).map(Number).sort((a, b) => b - a)) {
      const parts = rows[y].sort((a, b) => a.x - b.x);
      const line = parts.map(p => p.s).join('').trim();
      if (!line) continue;
      const h = parts[0].h || 11;
      if (h >= 20) md += `# ${line}\n\n`;
      else if (h >= 15) md += `## ${line}\n\n`;
      else md += `${line}\n\n`;
    }
    if (i < doc.numPages - 1) md += `\n---\n\n`;
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename: files[0].name.replace(/\.pdf$/i, '') + '.md' }], message: 'PDF converti en Markdown (titres détectés).' };
};

export const extractTables: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Analyse des tableaux…');
  const pdfjsLib = await loadPdfJs();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  const rows: string[] = [];
  for (let i = 0; i < doc.numPages; i++) {
    onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
    const content = await (await doc.getPage(i + 1)).getTextContent();
    const byY: Record<number, { x: number; s: string }[]> = {};
    for (const it of content.items as { str: string; transform: number[] }[]) {
      if (!it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3; // tolérance verticale
      (byY[y] ||= []).push({ x: it.transform[4], s: it.str });
    }
    for (const y of Object.keys(byY).map(Number).sort((a, b) => b - a)) {
      const cells = byY[y].sort((a, b) => a.x - b.x).map(c => '"' + c.s.replace(/"/g, '""').trim() + '"');
      rows.push(cells.join(','));
    }
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }), filename: files[0].name.replace(/\.pdf$/i, '') + '_tableaux.csv' }], message: `${rows.length} ligne(s) exportée(s) en CSV (ouvrable dans Excel).` };
};

export const readQr: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Analyse de l\'image…');
  const jsQR = (await import('jsqr')).default;
  const file = files[0];
  let canvas: HTMLCanvasElement;
  if (file.type === 'application/pdf') {
    const pdfjsLib = await loadPdfJs();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport, intent: 'print' }).promise;
  } else {
    const img = await loadImageEl(file);
    canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
  }
  const im = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  onProgress(70, 'Décodage du QR code…');
  const code = jsQR(im.data, canvas.width, canvas.height);
  onProgress(100, 'Terminé !');
  if (!code) throw new Error('Aucun QR code détecté dans l\'image.');
  return {
    files: [{ blob: new Blob([code.data], { type: 'text/plain;charset=utf-8' }), filename: 'qr_contenu.txt' }],
    message: `Contenu du QR code : ${code.data.slice(0, 80)}${code.data.length > 80 ? '…' : ''}`,
  };
};

// ============ EXTRACTION (mupdf) ============

export const extractImages: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement du moteur…');
  const { openPdf } = await import('./mupdf-engine');
  const JSZip = (await import('jszip')).default;
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer())) as unknown as {
    countPages(): number;
    loadPage(i: number): { toStructuredText(o: string): { walk(w: { onImageBlock?: (bbox: unknown, transform: unknown, image: { toPixmap(): { asPNG(): Uint8Array } }) => void }): void } };
  };
  const zip = new JSZip();
  let count = 0;
  const pageCount = doc.countPages();
  for (let i = 0; i < pageCount; i++) {
    onProgress(10 + (i / pageCount) * 80, `Page ${i + 1}/${pageCount}…`);
    const page = doc.loadPage(i);
    const st = page.toStructuredText('preserve-images');
    st.walk({
      onImageBlock: (_bbox, _t, image) => {
        try {
          const png = image.toPixmap().asPNG();
          zip.file(`image_p${i + 1}_${++count}.png`, png);
        } catch { /* image ignorée */ }
      },
    });
  }
  if (count === 0) throw new Error('Aucune image embarquée trouvée dans ce PDF.');
  onProgress(92, 'Création de l\'archive…');
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return { files: [{ blob, filename: files[0].name.replace(/\.pdf$/i, '') + '_images.zip' }], message: `${count} image(s) extraite(s) (originaux, sans re-rendu).` };
};

export const extractAttachments: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement du moteur…');
  const { openPdf } = await import('./mupdf-engine');
  const JSZip = (await import('jszip')).default;
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer())) as unknown as {
    getEmbeddedFiles(): Record<string, unknown>;
    getEmbeddedFileContents(ref: unknown): { asUint8Array(): Uint8Array } | null;
  };
  const efs = doc.getEmbeddedFiles();
  const names = Object.keys(efs);
  if (!names.length) throw new Error('Aucune pièce jointe trouvée dans ce PDF.');
  onProgress(50, `Extraction de ${names.length} pièce(s) jointe(s)…`);
  const zip = new JSZip();
  for (const name of names) {
    const content = doc.getEmbeddedFileContents(efs[name]);
    if (content) zip.file(name, content.asUint8Array());
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return { files: [{ blob, filename: files[0].name.replace(/\.pdf$/i, '') + '_pieces_jointes.zip' }], message: `${names.length} pièce(s) jointe(s) extraite(s).` };
};

export const signHandwritten: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.load(await files[0].arrayBuffer());
  const dataUrl = (options?.signature as string) || '';
  if (!dataUrl.startsWith('data:image')) throw new Error('Veuillez dessiner votre signature.');
  const pngBytes = await (await fetch(dataUrl)).arrayBuffer();
  const png = await doc.embedPng(pngBytes);
  const pages = doc.getPages();
  const pageIdx = Math.min(Math.max(0, Number(options?.page || 1) - 1), pages.length - 1);
  const page = pages[pageIdx];
  const { width, height } = page.getSize();
  const sigW = Math.min(Number(options?.width || 180), width * 0.6);
  const sigH = (png.height / png.width) * sigW;
  const pos = (options?.position as string) || 'bottom-right';
  const margin = 40;
  let x = width - sigW - margin, y = margin;
  if (pos === 'bottom-left') { x = margin; }
  else if (pos === 'bottom-center') { x = (width - sigW) / 2; }
  else if (pos === 'top-right') { y = height - sigH - margin; }
  else if (pos === 'top-left') { x = margin; y = height - sigH - margin; }
  onProgress(60, 'Apposition de la signature…');
  page.drawImage(png, { x, y, width: sigW, height: sigH });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_signé.pdf' }],
    message: `Signature apposée page ${pageIdx + 1}.`,
  };
};

// Génère un PDF à partir d'images capturées (scanner caméra / photos), avec
// filtre document optionnel appliqué en amont côté composant.
export const imagesToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Assemblage du PDF…');
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    onProgress(10 + (i / files.length) * 80, `Page ${i + 1}/${files.length}…`);
    const bytes = await files[i].arrayBuffer();
    const img = files[i].type === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await doc.save()), filename: 'document_scanné.pdf' }], message: `${files.length} page(s) numérisée(s).` };
};

// Réexport pour le registre — voir processors.ts
export const wave2: Record<string, ProcessorFn> = {
  imageCompress, imageConvert, heicToJpg, bookletImpose, batesNumbering,
  invertColors, pdfToMarkdown, extractTables, readQr, extractImages, extractAttachments,
  signHandwritten, imagesToPdf,
};
