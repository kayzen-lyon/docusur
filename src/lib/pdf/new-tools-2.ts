// Vague 2 de nouveaux outils : images, extraction, imposition, lecture QR.
import type { ProcessorFn } from './types';
import {
  pdfBlob, loadPdfLib, loadPdfDoc, withPdfJsDoc, isPdfFile, formatBytes, outputName, numberOption, textOption,
  loadImageElement, drawImageToCanvas, canvasToBlob, releaseCanvas, renderPdfPage, pauseEvery, yieldToEventLoop,
  csvLine, safeFileName, uniqueFileName, dataUrlToBytes, placeBox, embedImageFile,
} from './shared';

// ============ IMAGES ============

export const imageCompress: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Chargement de l\'image…');
  const q = numberOption(options, 'quality', 70, 10, 95) / 100;
  const maxWidth = numberOption(options, 'maxWidth', 0, 0, 20000);
  const img = await loadImageElement(files[0], `« ${files[0].name} »`);
  // Fond blanc : sans lui, les zones transparentes d'un PNG devenaient noires en JPEG.
  const { canvas, scale } = drawImageToCanvas(img, img.naturalWidth, img.naturalHeight, { background: '#ffffff', maxWidth });
  onProgress(60, 'Recompression…');
  const blob = await canvasToBlob(canvas, 'image/jpeg', q);
  const size = `${canvas.width} × ${canvas.height} px`;
  releaseCanvas(canvas);
  const orig = files[0].size;
  onProgress(100, 'Terminé !');
  if (blob.size >= orig) {
    // On ne rend pas un fichier plus lourd que l'original.
    return {
      files: [{ blob: files[0], filename: files[0].name }],
      message: `Cette image est déjà plus légère (${formatBytes(orig)}) que sa version recompressée : votre fichier d'origine est rendu tel quel.`,
    };
  }
  const reduction = ((1 - blob.size / orig) * 100).toFixed(1);
  return {
    files: [{ blob, filename: outputName(files[0], 'compressé', 'jpg') }],
    message: `Taille réduite de ${reduction}% (${formatBytes(orig)} → ${formatBytes(blob.size)}), en JPG`
      + (scale < 1 ? `, image redimensionnée à ${size}.` : '.'),
  };
};

export const imageConvert: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Chargement de l\'image…');
  const target = textOption(options, 'format', 'webp');
  const mime = target === 'png' ? 'image/png' : target === 'jpg' ? 'image/jpeg' : 'image/webp';
  const quality = numberOption(options, 'quality', 92, 10, 100) / 100;
  const img = await loadImageElement(files[0], `« ${files[0].name} »`);
  const { canvas } = drawImageToCanvas(img, img.naturalWidth, img.naturalHeight, {
    background: mime === 'image/jpeg' ? '#ffffff' : undefined,
  });
  onProgress(60, 'Conversion…');
  const blob = await canvasToBlob(canvas, mime, mime === 'image/png' ? undefined : quality);
  releaseCanvas(canvas);
  // Un navigateur qui ne sait pas écrire le format demandé rend du PNG en silence.
  if (blob.type && blob.type !== mime) {
    throw new Error(`Ce navigateur ne sait pas enregistrer au format ${target.toUpperCase()}. Choisissez JPG ou PNG.`);
  }
  onProgress(100, 'Terminé !');
  const extension = target === 'png' ? 'png' : target === 'jpg' ? 'jpg' : 'webp';
  return {
    files: [{ blob, filename: outputName(files[0], '', extension) }],
    message: `Image convertie en ${extension.toUpperCase()} (${formatBytes(files[0].size)} → ${formatBytes(blob.size)}).`,
  };
};

export const heicToJpg: ProcessorFn = async (files, onProgress, options) => {
  onProgress(20, 'Décodage HEIC…');
  // Décodage dans un cadre isolé (voir heic-frame-client.ts) : heic2any exige
  // `unsafe-eval`, que la politique de sécurité de la page n'accorde pas.
  const { heicToJpegBlobs } = await import('./heic-frame-client');
  const quality = numberOption(options, 'quality', 92, 10, 100) / 100;
  let blobs: Blob[];
  try {
    blobs = await heicToJpegBlobs(files[0], quality);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Le module de conversion')) throw err;
    throw new Error(`« ${files[0].name} » n'a pas pu être décodé : ce n'est pas une photo HEIC/HEIF lisible, ou sa variante n'est pas prise en charge.`, { cause: err });
  }
  onProgress(100, 'Terminé !');
  // Une séquence HEIC (rafale, Live Photo) contient plusieurs images : toutes sont rendues.
  return {
    files: blobs.map((blob, i) => ({ blob, filename: outputName(files[0], blobs.length > 1 ? String(i + 1) : '', 'jpg') })),
    message: blobs.length > 1 ? `${blobs.length} images HEIC converties en JPG.` : 'Photo HEIC convertie en JPG.',
  };
};

// ============ PDF ============

export const bookletImpose: ProcessorFn = async (files, onProgress) => {
  // Imposition livret (piqûre à cheval) : 2 pages par face, ordre de pliage.
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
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
    await yieldToEventLoop();
  }
  onProgress(100, 'Terminé !');
  const blanks = padded - n;
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'livret') }],
    message: `Livret de ${padded / 4} feuille(s) A4 à imprimer en recto verso (retournement sur le bord court), puis à plier et agrafer.`
      + (blanks ? ` ${blanks} page(s) blanche(s) ajoutée(s) en fin de livret pour atteindre un multiple de 4.` : ''),
  };
};

export const batesNumbering: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { StandardFonts, rgb } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const prefix = textOption(options, 'prefix');
  // 0 est un numéro de départ valide (il était remplacé par 1).
  const start = Math.floor(numberOption(options, 'start', 1, 0, 999999999));
  const pad = Math.floor(numberOption(options, 'pad', 6, 1, 10));
  const position = textOption(options, 'position', 'bottom-right');
  const labelOf = (n: number) => `${prefix}${String(n).padStart(pad, '0')}`;
  onProgress(40, 'Numérotation Bates…');
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const { width, height } = page.getSize();
    const label = labelOf(start + i);
    const { x, y } = placeBox(position, width, height, font.widthOfTextAtSize(label, 9), 9, 24);
    page.drawText(label, { x, y, size: 9, font, color: rgb(0.2, 0.2, 0.2) });
  });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'bates') }],
    message: `Numérotation Bates appliquée de ${labelOf(start)} à ${labelOf(start + pages.length - 1)}.`,
  };
};

export const invertColors: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const out = await PDFDocument.create();
  await withPdfJsDoc(files[0], async (doc) => {
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
      const rendered = await renderPdfPage(await doc.getPage(i + 1), 2);
      const { canvas, ctx } = rendered;
      const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = im.data;
      for (let p = 0; p < d.length; p += 4) { d[p] = 255 - d[p]; d[p + 1] = 255 - d[p + 1]; d[p + 2] = 255 - d[p + 2]; }
      ctx.putImageData(im, 0, 0);
      const jpg = await (await canvasToBlob(canvas, 'image/jpeg', 0.85)).arrayBuffer();
      releaseCanvas(canvas);
      const embedded = await out.embedJpg(jpg);
      out.addPage([rendered.widthPt, rendered.heightPt]).drawImage(embedded, { x: 0, y: 0, width: rendered.widthPt, height: rendered.heightPt });
      await yieldToEventLoop();
    }
  });
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'nuit') }], message: 'Couleurs inversées (mode nuit). Attention : les pages sont désormais des images, le texte n\'est plus sélectionnable.' };
};

interface PositionedText { str: string; transform: number[]; height?: number }

/** Fragments d'une page regroupés en lignes (même hauteur, à `tolerance` près). */
function rowsOf(items: PositionedText[], tolerance: number): { x: number; s: string; h: number }[][] {
  const rows: Record<number, { x: number; s: string; h: number }[]> = {};
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const y = Math.round(it.transform[5] / tolerance) * tolerance;
    (rows[y] ||= []).push({ x: it.transform[4], s: it.str, h: it.height || 11 });
  }
  return Object.keys(rows).map(Number).sort((a, b) => b - a).map((y) => rows[y].sort((a, b) => a.x - b.x));
}

export const pdfToMarkdown: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Extraction…');
  const md = await withPdfJsDoc(files[0], async (doc) => {
    let out = '';
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      for (const parts of rowsOf(content.items as PositionedText[], 1)) {
        const line = parts.map((p) => p.s).join('').trim();
        if (!line) continue;
        const h = parts[0].h || 11;
        if (h >= 20) out += `# ${line}\n\n`;
        else if (h >= 15) out += `## ${line}\n\n`;
        else out += `${line}\n\n`;
      }
      if (i < doc.numPages - 1) out += `\n---\n\n`;
      page.cleanup();
      await pauseEvery(i);
    }
    return out;
  });
  if (!md.replace(/[-\s]/g, '')) {
    throw new Error("Aucun texte trouvé : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.");
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename: outputName(files[0], '', 'md') }],
    message: 'Texte exporté en Markdown. Les titres sont devinés d\'après la taille des caractères ; listes, tableaux et images ne sont pas reconstitués.',
  };
};

export const extractTables: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Regroupement du texte en lignes et colonnes…');
  const separator = textOption(options, 'separator', ';') === ',' ? ',' : ';';
  const rows = await withPdfJsDoc(files[0], async (doc) => {
    const out: string[] = [];
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      // Chaque fragment de texte devient une cellule ; les cellules commençant
      // par = + - @ sont neutralisées (elles seraient lues comme des formules).
      for (const parts of rowsOf(content.items as PositionedText[], 3)) {
        out.push(csvLine(parts.map((p) => p.s), separator));
      }
      page.cleanup();
      await pauseEvery(i);
    }
    return out;
  });
  if (rows.length === 0) {
    throw new Error("Aucun texte trouvé : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.");
  }
  onProgress(100, 'Terminé !');
  return {
    // BOM UTF-8 : sans lui, Excel affiche mal les accents.
    files: [{ blob: new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename: outputName(files[0], 'lignes', 'csv') }],
    message: `${rows.length} ligne(s) de texte exportée(s) en CSV. Les tableaux ne sont pas détectés en tant que tels : tout le texte est découpé en colonnes d'après sa position.`,
  };
};

export const readQr: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Analyse de l\'image…');
  const jsQR = (await import('jsqr')).default;
  const file = files[0];
  const decode = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): string | null => {
    const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(im.data, canvas.width, canvas.height);
    releaseCanvas(canvas);
    return code ? code.data : null;
  };
  const found: { where: string; data: string }[] = [];
  if (isPdfFile(file)) {
    // Toutes les pages sont examinées (seule la première l'était), dans la limite de 50.
    await withPdfJsDoc(file, async (doc) => {
      const limit = Math.min(doc.numPages, 50);
      for (let i = 0; i < limit; i++) {
        onProgress(20 + (i / limit) * 70, `Page ${i + 1}/${limit}…`);
        const rendered = await renderPdfPage(await doc.getPage(i + 1), 2);
        const data = decode(rendered.canvas, rendered.ctx);
        if (data) found.push({ where: `Page ${i + 1}`, data });
        await yieldToEventLoop();
      }
    });
  } else {
    const img = await loadImageElement(file, `« ${file.name} »`);
    // Image bornée à 4000 px de large : suffisant pour un QR code, et sans risque mémoire.
    const { canvas, ctx } = drawImageToCanvas(img, img.naturalWidth, img.naturalHeight, { background: '#ffffff', maxWidth: 4000 });
    onProgress(70, 'Décodage du QR code…');
    const data = decode(canvas, ctx);
    if (data) found.push({ where: 'Image', data });
  }
  onProgress(100, 'Terminé !');
  if (found.length === 0) {
    throw new Error('Aucun QR code détecté. Un seul code par page est recherché ; vérifiez qu\'il est net, entier et assez grand.');
  }
  const report = found.length === 1 ? found[0].data : found.map((f) => `${f.where} : ${f.data}`).join('\n');
  const first = found[0].data;
  return {
    files: [{ blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), filename: outputName(file, 'qr', 'txt') }],
    message: (found.length > 1 ? `${found.length} QR codes lus. Premier contenu : ` : 'Contenu du QR code : ')
      + `${first.slice(0, 80)}${first.length > 80 ? '…' : ''}`,
  };
};

// ============ EXTRACTION (mupdf) ============

export const extractImages: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement du moteur…');
  const { openPdf } = await import('./mupdf-engine');
  const JSZip = (await import('jszip')).default;
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer()));
  const zip = new JSZip();
  let count = 0;
  let skipped = 0;
  try {
    const pageCount = doc.countPages();
    for (let i = 0; i < pageCount; i++) {
      onProgress(10 + (i / pageCount) * 80, `Page ${i + 1}/${pageCount}…`);
      const page = doc.loadPage(i);
      try {
        const structured = page.toStructuredText('preserve-images');
        structured.walk({
          onImageBlock: (_bbox, _transform, image) => {
            try {
              const pixmap = image.toPixmap();
              // Copie hors de la mémoire du moteur avant de libérer le pixmap.
              const png = pixmap.asPNG().slice();
              zip.file(`page_${i + 1}_image_${++count}.png`, png);
              pixmap.destroy();
            } catch { skipped++; }
          },
        });
        structured.destroy();
      } finally {
        page.destroy();
      }
      await pauseEvery(i);
    }
  } finally {
    doc.destroy();
  }
  if (count === 0) throw new Error('Aucune image trouvée dans ce PDF.');
  onProgress(92, 'Création de l\'archive…');
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], 'images', 'zip') }],
    message: `${count} image(s) extraite(s) à leur définition d'origine, enregistrée(s) en PNG.`
      + (skipped ? ` ${skipped} image(s) illisible(s) ignorée(s).` : ''),
  };
};

export const extractAttachments: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement du moteur…');
  const { openPdf } = await import('./mupdf-engine');
  const JSZip = (await import('jszip')).default;
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer()));
  const zip = new JSZip();
  let extracted = 0;
  try {
    const embedded = doc.getEmbeddedFiles();
    const names = Object.keys(embedded);
    if (!names.length) throw new Error('Aucune pièce jointe trouvée dans ce PDF.');
    onProgress(50, `Extraction de ${names.length} pièce(s) jointe(s)…`);
    // Le nom vient du PDF : il est nettoyé (« ../../x » ne sort pas de
    // l'archive) et rendu unique.
    const used = new Set<string>();
    for (const name of names) {
      const content = doc.getEmbeddedFileContents(embedded[name]);
      if (!content) continue;
      zip.file(uniqueFileName(safeFileName(name), used), content.asUint8Array().slice());
      extracted++;
    }
  } finally {
    doc.destroy();
  }
  if (extracted === 0) throw new Error('Les pièces jointes de ce PDF sont vides ou illisibles.');
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], 'pièces_jointes', 'zip') }],
    message: `${extracted} pièce(s) jointe(s) extraite(s). Elles ne sont pas analysées : n'ouvrez que celles dont vous connaissez la provenance.`,
  };
};

export const signHandwritten: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const dataUrl = textOption(options, 'signature');
  if (!dataUrl.startsWith('data:image')) throw new Error('Veuillez dessiner votre signature.');
  const doc = await loadPdfDoc(files[0]);
  const png = await doc.embedPng(dataUrlToBytes(dataUrl));
  const pages = doc.getPages();
  const wanted = Math.floor(numberOption(options, 'page', 1, 1));
  if (wanted > pages.length) {
    throw new Error(`Ce document compte ${pages.length} page${pages.length > 1 ? 's' : ''} : la page ${wanted} n'existe pas.`);
  }
  const page = pages[wanted - 1];
  const { width, height } = page.getSize();
  const sigW = Math.min(numberOption(options, 'width', 180, 20, 2000), width * 0.6);
  const sigH = (png.height / png.width) * sigW;
  const { x, y } = placeBox(textOption(options, 'position', 'bottom-right'), width, height, sigW, sigH, 40);
  onProgress(60, 'Apposition de la signature…');
  page.drawImage(png, { x, y, width: sigW, height: sigH });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'signé') }],
    message: `Image de votre signature apposée page ${wanted}. C'est une mention visuelle, sans valeur de signature électronique au sens du règlement eIDAS.`,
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
    // Type lu dans les octets : `file.type` est parfois vide.
    const img = await embedImageFile(doc, files[i]);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    await yieldToEventLoop();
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
