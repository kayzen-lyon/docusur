// Vague 3 de nouveaux outils : JSON→PDF, pages blanches, duplication,
// rotation d'image, découpe par taille, pages paires/impaires.
import type { ProcessorFn } from './types';

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as unknown as ArrayBuffer], { type: 'application/pdf' });
const loadPdfLib = () => import('pdf-lib');

function parseList(spec: string, total: number): number[] {
  const out: number[] = [];
  for (const part of spec.split(',').map(s => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) { const a = +m[1], b = +m[2]; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= total) out.push(i - 1); }
    else { const n = +part; if (!isNaN(n) && n >= 1 && n <= total) out.push(n - 1); }
  }
  return out;
}

export const jsonToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Lecture du JSON…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  let text: string;
  try { text = JSON.stringify(JSON.parse(await files[0].text()), null, 2); }
  catch { throw new Error('Fichier JSON invalide.'); }
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Courier);
  const size = 10, margin = 40, lh = size * 1.35;
  let page = out.addPage([595, 842]);
  let y = 842 - margin;
  onProgress(40, 'Mise en page…');
  for (const raw of text.split('\n')) {
    // Tronque les lignes trop longues pour la largeur de page
    for (let i = 0; i < Math.max(raw.length, 1); i += 90) {
      const chunk = raw.substring(i, i + 90);
      if (y < margin) { page = out.addPage([595, 842]); y = 842 - margin; }
      page.drawText(chunk, { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.15) });
      y -= lh;
    }
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.json$/i, '') + '.pdf' }], message: 'JSON converti en PDF (formaté).' };
};

export const addBlankPage: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const total = src.getPageCount();
  const at = Math.min(Math.max(0, Number(options?.position ?? total)), total); // 0 = début, total = fin
  const { width, height } = src.getPage(0).getSize();
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p, i) => {
    if (i === at) out.addPage([width, height]); // page blanche
    out.addPage(p);
  });
  if (at >= total) out.addPage([width, height]);
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_+page.pdf' }], message: 'Page blanche insérée.' };
};

export const duplicatePages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const total = src.getPageCount();
  const toDup = new Set(parseList((options?.pages as string) || '', total));
  if (!toDup.size) throw new Error('Indiquez les pages à dupliquer (ex. « 1, 3 »).');
  const out = await PDFDocument.create();
  for (let i = 0; i < total; i++) {
    onProgress(20 + (i / total) * 70);
    const [copy] = await out.copyPages(src, [i]);
    out.addPage(copy);
    if (toDup.has(i)) { const [dup] = await out.copyPages(src, [i]); out.addPage(dup); }
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_dupliqué.pdf' }], message: `${toDup.size} page(s) dupliquée(s).` };
};

export const rotateImage: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Chargement de l\'image…');
  const angle = Number(options?.angle || 90);
  const url = URL.createObjectURL(files[0]);
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Image illisible.')); img.src = url; });
  const rad = (angle * Math.PI) / 180;
  const swap = angle === 90 || angle === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? img.naturalHeight : img.naturalWidth;
  canvas.height = swap ? img.naturalWidth : img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  URL.revokeObjectURL(url);
  onProgress(70, 'Enregistrement…');
  const isPng = files[0].type === 'image/png';
  const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), isPng ? 'image/png' : 'image/jpeg', 0.92));
  onProgress(100, 'Terminé !');
  return { files: [{ blob, filename: files[0].name.replace(/\.([^.]+)$/, '_pivoté.$1') }], message: `Image pivotée de ${angle}°.` };
};

export const splitBySize: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const JSZip = (await import('jszip')).default;
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const maxMb = Math.max(0.2, Number(options?.maxMb || 5));
  const maxBytes = maxMb * 1024 * 1024;
  const total = src.getPageCount();
  const zip = new JSZip();
  let part = 1, current = await PDFDocument.create(), pagesInCurrent = 0;
  const flush = async () => {
    if (pagesInCurrent === 0) return;
    const bytes = await current.save();
    zip.file(`partie_${part}.pdf`, bytes);
    part++; current = await PDFDocument.create(); pagesInCurrent = 0;
  };
  for (let i = 0; i < total; i++) {
    onProgress(10 + (i / total) * 80, `Page ${i + 1}/${total}…`);
    const [copy] = await current.copyPages(src, [i]);
    current.addPage(copy); pagesInCurrent++;
    const size = (await current.save()).byteLength;
    if (size > maxBytes && pagesInCurrent > 1) {
      // retire la dernière page, flush, puis recommence avec cette page
      current.removePage(pagesInCurrent - 1); pagesInCurrent--;
      await flush();
      const [again] = await current.copyPages(src, [i]);
      current.addPage(again); pagesInCurrent++;
    }
  }
  await flush();
  onProgress(95, 'Création de l\'archive…');
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return { files: [{ blob, filename: files[0].name.replace(/\.pdf$/i, '') + '_parties.zip' }], message: `Découpé en ${part - 1} partie(s) de moins de ${maxMb} Mo.` };
};

export const extractEvenOdd: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const total = src.getPageCount();
  const which = (options?.which as string) || 'impaires';
  const idx: number[] = [];
  for (let i = 0; i < total; i++) {
    const humanOdd = (i + 1) % 2 === 1;
    if ((which === 'impaires' && humanOdd) || (which === 'paires' && !humanOdd)) idx.push(i);
  }
  if (!idx.length) throw new Error('Aucune page correspondante.');
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, idx);
  pages.forEach(p => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.pdf$/i, '') + `_${which}.pdf` }], message: `${idx.length} page(s) ${which} extraite(s).` };
};

export const wave3: Record<string, ProcessorFn> = {
  jsonToPdf, addBlankPage, duplicatePages, rotateImage, splitBySize, extractEvenOdd,
};
