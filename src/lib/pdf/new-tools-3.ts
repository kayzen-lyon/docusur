// Vague 3 de nouveaux outils : JSON→PDF, pages blanches, duplication,
// rotation d'image, découpe par taille, pages paires/impaires.
import type { ProcessorFn } from './types';
import {
  pdfBlob, loadPdfLib, loadPdfDoc, embedTextFonts, wrapText, outputName, numberOption, textOption,
  resolvePageSelection, loadImageElement, fitCanvasSize, canvasToBlob, releaseCanvas, pauseEvery, formatBytes,
  sniffImageType, fileExtension,
} from './shared';

export const jsonToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Lecture du JSON…');
  const { PDFDocument, rgb } = await loadPdfLib();
  let text: string;
  try { text = JSON.stringify(JSON.parse(await files[0].text()), null, 2); }
  catch (error) {
    const detail = error instanceof SyntaxError ? ` (${error.message})` : '';
    throw new Error(`Ce fichier n'est pas un JSON valide${detail}.`, { cause: error });
  }
  const out = await PDFDocument.create();
  // Police Unicode : les chaînes non latines ne deviennent plus des « ? ».
  const { regular: font } = await embedTextFonts(out);
  const size = 10, margin = 40, lh = size * 1.35;
  const maxWidth = 595 - 2 * margin;
  const spaceWidth = font.widthOfTextAtSize(' ', size);
  let page = out.addPage([595, 842]);
  let y = 842 - margin;
  onProgress(40, 'Mise en page…');
  const rawLines = text.split('\n');
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    // L'indentation est conservée, et une ligne trop longue passe à la ligne
    // au lieu d'être coupée tous les 90 caractères.
    const indent = Math.min((raw.length - raw.trimStart().length) * spaceWidth, maxWidth / 2);
    for (const chunk of wrapText(raw.trimStart(), font, size, maxWidth - indent)) {
      if (y < margin) { page = out.addPage([595, 842]); y = 842 - margin; }
      page.drawText(chunk, { x: margin + indent, y, size, font, color: rgb(0.1, 0.1, 0.15) });
      y -= lh;
    }
    await pauseEvery(i, 500);
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0]) }], message: `JSON indenté et mis en page sur ${out.getPageCount()} page(s).` };
};

export const addBlankPage: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const total = src.getPageCount();
  const at = Math.floor(numberOption(options, 'position', 0, 0, total)); // 0 = début, total = fin
  const count = Math.floor(numberOption(options, 'count', 1, 1, 50));
  // La page blanche prend le format de la page qui la précède (ou de la première).
  const { width, height } = src.getPage(Math.max(0, at - 1)).getSize();
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  const insert = () => { for (let k = 0; k < count; k++) out.addPage([width, height]); };
  pages.forEach((p, i) => {
    if (i === at) insert();
    out.addPage(p);
  });
  if (at >= total) insert();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'page_blanche') }],
    message: `${count} page(s) blanche(s) insérée(s) ${at === 0 ? 'au début du document' : `après la page ${at}`}.`,
  };
};

export const duplicatePages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const total = src.getPageCount();
  const toDup = new Set(resolvePageSelection(textOption(options, 'pages'), total));
  if (!toDup.size) throw new Error('Indiquez les pages à dupliquer (ex. « 1, 3 »).');
  const copies = Math.floor(numberOption(options, 'copies', 1, 1, 20));
  const out = await PDFDocument.create();
  for (let i = 0; i < total; i++) {
    onProgress(20 + (i / total) * 70);
    const repeat = toDup.has(i) ? 1 + copies : 1;
    for (const copy of await out.copyPages(src, Array.from({ length: repeat }, () => i))) out.addPage(copy);
    await pauseEvery(i, 20);
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'dupliqué') }],
    message: `${toDup.size} page(s) dupliquée(s) ${copies} fois : le document passe de ${total} à ${out.getPageCount()} pages.`,
  };
};

export const rotateImage: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Chargement de l\'image…');
  const wanted = numberOption(options, 'angle', 90);
  const angle = [90, 180, 270].includes(wanted) ? wanted : 90;
  const img = await loadImageElement(files[0], `« ${files[0].name} »`);
  const swap = angle === 90 || angle === 270;
  // Dimensions bornées : une image démesurée est réduite plutôt que de saturer la mémoire.
  const fitted = fitCanvasSize(swap ? img.naturalHeight : img.naturalWidth, swap ? img.naturalWidth : img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = fitted.width;
  canvas.height = fitted.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Le navigateur n'a pas pu allouer la mémoire nécessaire au traitement de cette image.");
  // Le format de sortie suit le contenu réel du fichier, pas seulement son type
  // déclaré : un WebP n'est plus enregistré en JPEG sous une extension .webp.
  const kind = sniffImageType(new Uint8Array(await files[0].slice(0, 16).arrayBuffer()));
  const webp = kind === 'other' && (files[0].type === 'image/webp' || fileExtension(files[0].name) === 'webp');
  const [mime, extension] = kind === 'png' ? ['image/png', 'png'] : webp ? ['image/webp', 'webp'] : ['image/jpeg', 'jpg'];
  if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(fitted.scale, fitted.scale);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  onProgress(70, 'Enregistrement…');
  let blob = await canvasToBlob(canvas, mime, 0.92);
  let finalExtension = extension;
  if (blob.type && blob.type !== mime) {
    // Navigateur sans encodeur WebP : on rend un JPEG, nommé comme tel.
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    finalExtension = 'jpg';
  }
  releaseCanvas(canvas);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], 'pivoté', finalExtension) }],
    message: `Image pivotée de ${angle}° dans le sens horaire, enregistrée en ${finalExtension.toUpperCase()}.`
      + (fitted.scale < 1 ? ' Elle a été réduite, car ses dimensions dépassaient ce que le navigateur peut traiter.' : ''),
  };
};

export const splitBySize: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const JSZip = (await import('jszip')).default;
  const src = await loadPdfDoc(files[0]);
  const maxMb = numberOption(options, 'maxMb', 5, 0.2, 500);
  const maxBytes = maxMb * 1024 * 1024;
  const total = src.getPageCount();
  const zip = new JSZip();
  let part = 1, current = await PDFDocument.create(), pagesInCurrent = 0;
  let oversize = 0;
  let largest = 0;
  const flush = async () => {
    if (pagesInCurrent === 0) return;
    const bytes = await current.save();
    if (bytes.byteLength > maxBytes) oversize++;
    largest = Math.max(largest, bytes.byteLength);
    zip.file(outputName(files[0], `partie_${part}`), bytes);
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
    await pauseEvery(i, 2);
  }
  await flush();
  onProgress(95, 'Création de l\'archive…');
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], 'parties', 'zip') }],
    // Une page seule plus lourde que la limite ne peut pas être découpée : on le dit.
    message: oversize > 0
      ? `Découpé en ${part - 1} partie(s). Attention : ${oversize} partie(s) dépassent ${maxMb} Mo (jusqu'à ${formatBytes(largest)}), car une page seule y pèse déjà plus que la limite.`
      : `Découpé en ${part - 1} partie(s), chacune sous ${maxMb} Mo (la plus lourde : ${formatBytes(largest)}).`,
  };
};

export const extractEvenOdd: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const total = src.getPageCount();
  const which = textOption(options, 'which', 'impaires') === 'paires' ? 'paires' : 'impaires';
  const idx: number[] = [];
  for (let i = 0; i < total; i++) {
    const humanOdd = (i + 1) % 2 === 1;
    if ((which === 'impaires') === humanOdd) idx.push(i);
  }
  if (!idx.length) throw new Error(`Ce document d'une seule page n'a pas de page ${which === 'paires' ? 'paire' : 'impaire'}.`);
  const out = await PDFDocument.create();
  (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], which) }], message: `${idx.length} page(s) ${which} extraite(s) sur ${total}.` };
};

export const wave3: Record<string, ProcessorFn> = {
  jsonToPdf, addBlankPage, duplicatePages, rotateImage, splitBySize, extractEvenOdd,
};
