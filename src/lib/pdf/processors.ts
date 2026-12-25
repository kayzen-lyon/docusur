import { avecMoteurNatif } from '@/lib/moteur/registre';
import type { ProcessorFn, ProcessedResult } from './types';
import {
  pdfBlob, loadPdfLib, loadPdfDoc, withPdfJsDoc, htmlToPlainText, embedTextFonts, fitText, groupTextLines, diffLines,
  outputName, baseName, numberOption, textOption, flagOption, resolvePageSelection, splitGroups, uniqueFileName,
  addOutline, formatPageNumber, placeBox, parseHexColor, wrapText, PAGE_FORMATS, fitInside, scaleForDpi,
  renderPdfPage, canvasToBlob, releaseCanvas, drawImageToCanvas, pauseEvery, yieldToEventLoop,
  assertOfficeArchive, embedImageFile, sortSlideNames,
} from './shared';
import type { TextItemLike } from './shared';

// ==================== GESTION ====================

const mergePdfs: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement des fichiers…');
  const { PDFDocument } = await loadPdfLib();
  const withBookmarks = flagOption(options, 'bookmarks');
  const separator = textOption(options, 'separator', 'aucune');
  const merged = await PDFDocument.create();
  const outline: { title: string; pageIndex: number }[] = [];
  let blanks = 0;
  for (let i = 0; i < files.length; i++) {
    // Un fichier chiffré ou illisible est nommé dans le message d'erreur.
    const doc = await loadPdfDoc(files[i]);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    outline.push({ title: baseName(files[i].name), pageIndex: merged.getPageCount() });
    pages.forEach((p) => merged.addPage(p));
    if (i < files.length - 1) {
      const needBlank = separator === 'blanche' || (separator === 'recto-verso' && merged.getPageCount() % 2 === 1);
      if (needBlank) {
        const { width, height } = pages[pages.length - 1].getSize();
        merged.addPage([width, height]);
        blanks++;
      }
    }
    onProgress(10 + ((i + 1) / files.length) * 80, `Fusion du fichier ${i + 1}/${files.length}…`);
    await yieldToEventLoop();
  }
  if (withBookmarks) await addOutline(merged, outline);
  onProgress(95, 'Finalisation…');
  const result = await merged.save();
  onProgress(100, 'Terminé !');
  const details = [
    `${files.length} fichiers fusionnés en ${merged.getPageCount()} pages`,
    withBookmarks ? 'un signet par fichier' : '',
    blanks ? `${blanks} page(s) blanche(s) intercalée(s)` : '',
  ].filter(Boolean).join(', ');
  return { files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'fusionné') }], message: details + '.' };
};

const splitPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement du PDF…');
  const { PDFDocument } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const mode = textOption(options, 'mode', 'pages') as 'pages' | 'every' | 'ranges';
  const groups = splitGroups(doc.getPageCount(), mode, {
    every: numberOption(options, 'every', 2, 1, 9999),
    ranges: textOption(options, 'ranges'),
  });
  const used = new Set<string>();
  const results: ProcessedResult['files'] = [];
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g];
    const part = await PDFDocument.create();
    (await part.copyPages(doc, group)).forEach((page) => part.addPage(page));
    const first = group[0] + 1;
    const last = group[group.length - 1] + 1;
    const contiguous = group.every((index, i) => i === 0 || index === group[i - 1] + 1);
    const suffix = group.length === 1 ? `page_${first}` : contiguous ? `pages_${first}-${last}` : `partie_${g + 1}`;
    results.push({ blob: pdfBlob(await part.save()), filename: uniqueFileName(outputName(files[0], suffix), used) });
    onProgress(10 + ((g + 1) / groups.length) * 85, `Fichier ${g + 1}/${groups.length}…`);
    await pauseEvery(g);
  }
  onProgress(100, 'Terminé !');
  return { files: results, message: `${results.length} fichier(s) créé(s) à partir de ${doc.getPageCount()} page(s).` };
};

const rotatePdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { degrees } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const angle = numberOption(options, 'angle', 90);
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  onProgress(40, 'Rotation des pages…');
  pages.forEach((page, i) => {
    if (selected.has(i)) page.setRotation(degrees((((page.getRotation().angle + angle) % 360) + 360) % 360));
  });
  onProgress(80, 'Sauvegarde…');
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'pivoté') }],
    message: `${selected.size} page(s) sur ${pages.length} pivotée(s) de ${angle}°.`,
  };
};

const organizePdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const pageCount = doc.getPageCount();
  // Les entrées invalides ne sont plus ignorées en silence : elles sont nommées.
  const order = resolvePageSelection(textOption(options, 'order'), pageCount);
  if (order.length === 0) throw new Error('Indiquez le nouvel ordre des pages (ex. « 3, 1, 2 » ou « 5-1 »).');
  onProgress(40, 'Réorganisation…');
  const newDoc = await PDFDocument.create();
  (await newDoc.copyPages(doc, order)).forEach((p) => newDoc.addPage(p));
  onProgress(80, 'Sauvegarde…');
  const result = await newDoc.save();
  onProgress(100, 'Terminé !');
  const missing = pageCount - new Set(order).size;
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'organisé') }],
    message: missing > 0
      ? `${order.length} page(s) dans le nouvel ordre. Attention : ${missing} page(s) du document d'origine n'y figurent pas.`
      : `${order.length} page(s) dans le nouvel ordre.`,
  };
};

// ==================== ÉDITION ====================

const addPageNumbers: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { rgb, StandardFonts } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const position = textOption(options, 'position', 'bottom-center');
  const format = textOption(options, 'format', 'n-total');
  const start = numberOption(options, 'start', 1, 0, 999999);
  const size = numberOption(options, 'size', 10, 6, 36);
  const margin = numberOption(options, 'margin', 30, 5, 200);
  const pages = doc.getPages();
  const selected = resolvePageSelection(textOption(options, 'pages'), pages.length, true);
  const targets = [...new Set(selected)].sort((a, b) => a - b);
  const lastNumber = start + targets.length - 1;
  onProgress(30, 'Ajout des numéros…');
  for (let k = 0; k < targets.length; k++) {
    const page = pages[targets[k]];
    const { width, height } = page.getSize();
    const text = formatPageNumber(format, start + k, lastNumber);
    const { x, y } = placeBox(position, width, height, font.widthOfTextAtSize(text, size), size, margin);
    page.drawText(text, { x, y, size, font, color: rgb(0.4, 0.4, 0.4) });
    onProgress(30 + ((k + 1) / targets.length) * 60);
    await pauseEvery(k, 50);
  }
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'numéroté') }],
    message: `${targets.length} page(s) numérotée(s), de ${start} à ${lastNumber}.`,
  };
};

const addWatermark: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { rgb, StandardFonts, degrees } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = textOption(options, 'text', 'CONFIDENTIEL');
  const opacity = numberOption(options, 'opacity', 30, 5, 80) / 100;
  const angle = numberOption(options, 'angle', 45, -90, 90);
  const wantedSize = numberOption(options, 'size', 0, 0, 300);
  const mosaic = textOption(options, 'repeat', 'centre') === 'mosaique';
  const color = parseHexColor(options?.color, { r: 0.7, g: 0.7, b: 0.7 });
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  const theta = (angle * Math.PI) / 180;
  const unitWidth = Math.max(font.widthOfTextAtSize(text, 1), 0.01);
  onProgress(30, 'Application du filigrane…');
  for (let i = 0; i < pages.length; i++) {
    if (!selected.has(i)) continue;
    const page = pages[i];
    const { width, height } = page.getSize();
    // Taille automatique : le texte tient dans la page, quelle que soit sa longueur.
    const available = mosaic ? Math.min(width, height) * 0.4 : Math.hypot(width, height) * 0.7;
    const autoSize = Math.min(Math.min(width, height) / (mosaic ? 16 : 8), available / unitWidth);
    const size = wantedSize > 0 ? wantedSize : Math.max(6, autoSize);
    const textWidth = font.widthOfTextAtSize(text, size);
    // Point d'origine tel que le centre du texte incliné tombe sur (cx, cy).
    const drawAt = (cx: number, cy: number) => {
      const halfW = textWidth / 2;
      const halfH = size * 0.35;
      page.drawText(text, {
        x: cx - (halfW * Math.cos(theta) - halfH * Math.sin(theta)),
        y: cy - (halfW * Math.sin(theta) + halfH * Math.cos(theta)),
        size, font, opacity, rotate: degrees(angle),
        color: rgb(color.r, color.g, color.b),
      });
    };
    if (mosaic) {
      const stepX = textWidth + size * 3;
      const stepY = Math.max(size * 5, 90);
      let row = 0;
      for (let cy = stepY / 2; cy < height + stepY / 2; cy += stepY, row++) {
        for (let cx = (row % 2 ? stepX / 2 : 0); cx < width + stepX / 2; cx += stepX) drawAt(cx, cy);
      }
    } else {
      drawAt(width / 2, height / 2);
    }
    onProgress(30 + ((i + 1) / pages.length) * 60);
    await pauseEvery(i, 20);
  }
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'filigrané') }],
    message: `Filigrane « ${text} » appliqué sur ${selected.size} page(s). Il est ajouté par-dessus le contenu : un éditeur PDF peut le retirer.`,
  };
};

/** Page désignée par l'utilisateur (à partir de 1), avec un refus explicite hors document. */
function pageIndexOption(options: Parameters<typeof numberOption>[0], total: number): number {
  const wanted = Math.floor(numberOption(options, 'page', 1, 1));
  if (wanted > total) {
    throw new Error(`Ce document compte ${total} page${total > 1 ? 's' : ''} : la page ${wanted} n'existe pas.`);
  }
  return wanted - 1;
}

const editPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { rgb, StandardFonts } = await loadPdfLib();
  const text = textOption(options, 'text');
  if (!text) throw new Error('Veuillez saisir un texte à ajouter.');
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const page = pages[pageIndexOption(options, pages.length)];
  const size = numberOption(options, 'size', 14, 6, 96);
  const color = parseHexColor(options?.color, { r: 0, g: 0, b: 0 });
  const { width, height } = page.getSize();
  // Position mesurée depuis le coin haut-gauche, ramenée dans la page.
  const x = Math.min(numberOption(options, 'x', 50, 0), Math.max(0, width - 10));
  const y = Math.min(numberOption(options, 'y', 50, 0), Math.max(0, height - size));
  onProgress(50, 'Ajout du texte…');
  page.drawText(text, { x, y: height - y - size, size, font, color: rgb(color.r, color.g, color.b) });
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'modifié') }] };
};

const signPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { rgb, StandardFonts } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.CourierOblique);
  const name = textOption(options, 'name', 'Signataire');
  onProgress(50, 'Ajout de la mention…');
  const pages = doc.getPages();
  const page = pages[pageIndexOption(options, pages.length)];
  const { width } = page.getSize();
  const date = new Date().toLocaleDateString('fr-FR');
  const boxX = Math.max(10, width - 250);
  page.drawRectangle({ x: boxX, y: 60, width: 220, height: 70, borderWidth: 1, borderColor: rgb(0.6, 0.6, 0.6), opacity: 0 });
  page.drawText(fitText(`Signé par : ${name}`, font, 10, 200), { x: boxX + 10, y: 105, size: 10, font, color: rgb(0.1, 0.1, 0.5) });
  page.drawText(`Date : ${date}`, { x: boxX + 10, y: 90, size: 9, font, color: rgb(0.3, 0.3, 0.3) });
  page.drawText('Mention visuelle – DocuSûr', { x: boxX + 10, y: 70, size: 7, font, color: rgb(0.5, 0.5, 0.5) });
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'signé') }],
    message: 'Mention visuelle ajoutée. Ce n\'est pas une signature électronique au sens du règlement eIDAS.',
  };
};

const cropPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const doc = await loadPdfDoc(files[0]);
  const margin = numberOption(options, 'margin', 50, 0, 2000);
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  onProgress(40, 'Rognage des pages…');
  pages.forEach((page, i) => {
    if (!selected.has(i)) return;
    // La zone d'origine peut ne pas commencer en (0, 0) : on part de la MediaBox.
    const box = page.getMediaBox();
    if (box.width - 2 * margin < 20 || box.height - 2 * margin < 20) {
      throw new Error(`Une marge de ${margin} pt ne laisse rien de la page ${i + 1} (${Math.round(box.width)} × ${Math.round(box.height)} pt). Choisissez une marge plus petite.`);
    }
    page.setCropBox(box.x + margin, box.y + margin, box.width - 2 * margin, box.height - 2 * margin);
  });
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'rogné') }],
    message: `${selected.size} page(s) rognée(s) de ${margin} pt par bord. Le contenu rogné est masqué à l'affichage et à l'impression, mais reste présent dans le fichier.`,
  };
};

// ==================== CONVERSION ====================

/** Vignette légère (96 px) : l'aperçu ne garde plus l'image entière en mémoire. */
function thumbnailOf(canvas: HTMLCanvasElement): string {
  const fitted = fitInside(canvas.width, canvas.height, 96, 96);
  const { canvas: small } = drawImageToCanvas(canvas, canvas.width, canvas.height, {
    background: '#ffffff',
    maxWidth: Math.max(1, Math.round(fitted.width)),
  });
  const url = small.toDataURL('image/jpeg', 0.7);
  releaseCanvas(small);
  return url;
}

const pdfToJpg: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement de la bibliothèque de rendu…');
  const dpi = numberOption(options, 'dpi', 150, 36, 600);
  const png = textOption(options, 'format', 'jpg') === 'png';
  const quality = numberOption(options, 'quality', 90, 30, 100) / 100;
  return withPdfJsDoc(files[0], async (doc) => {
    const selected = [...new Set(resolvePageSelection(textOption(options, 'pages'), doc.numPages, true))].sort((a, b) => a - b);
    const results: ProcessedResult['files'] = [];
    let reduced = 0;
    for (let k = 0; k < selected.length; k++) {
      const pageNumber = selected[k] + 1;
      onProgress(10 + (k / selected.length) * 85, `Rendu page ${pageNumber} (${k + 1}/${selected.length})…`);
      const page = await doc.getPage(pageNumber);
      const wanted = scaleForDpi(dpi);
      const rendered = await renderPdfPage(page, wanted);
      if (rendered.scale < wanted - 1e-6) reduced++;
      const blob = await canvasToBlob(rendered.canvas, png ? 'image/png' : 'image/jpeg', png ? undefined : quality);
      const preview = thumbnailOf(rendered.canvas);
      releaseCanvas(rendered.canvas);
      results.push({ blob, filename: outputName(files[0], `page_${pageNumber}`, png ? 'png' : 'jpg'), preview });
      await yieldToEventLoop();
    }
    onProgress(100, 'Terminé !');
    return {
      files: results,
      message: `${results.length} page(s) convertie(s) en ${png ? 'PNG' : 'JPG'} à ${dpi} ppp.`
        + (reduced ? ` ${reduced} page(s) très grande(s) ont été rendues à une résolution inférieure pour ne pas saturer la mémoire.` : ''),
    };
  });
};

const jpgToPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Création du PDF…');
  const { PDFDocument } = await loadPdfLib();
  const format = textOption(options, 'format', 'fit');
  const orientation = textOption(options, 'orientation', 'auto');
  const margin = numberOption(options, 'margin', 0, 0, 200);
  const doc = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    onProgress(10 + (i / files.length) * 80, `Ajout image ${i + 1}/${files.length}…`);
    // Type lu dans les octets ; WebP, BMP et images démesurées passent par un canvas borné.
    const img = await embedImageFile(doc, files[i]);
    const paper = PAGE_FORMATS[format];
    if (!paper) {
      // « Ajusté à l'image » : la page épouse l'image (1 pixel = 1 point).
      const page = doc.addPage([img.width + 2 * margin, img.height + 2 * margin]);
      page.drawImage(img, { x: margin, y: margin, width: img.width, height: img.height });
    } else {
      const landscape = orientation === 'paysage' || (orientation === 'auto' && img.width > img.height);
      const [pw, ph] = landscape ? [paper.size[1], paper.size[0]] : paper.size;
      const box = fitInside(img.width, img.height, pw - 2 * margin, ph - 2 * margin, true);
      const page = doc.addPage([pw, ph]);
      page.drawImage(img, { x: (pw - box.width) / 2, y: (ph - box.height) / 2, width: box.width, height: box.height });
    }
    await yieldToEventLoop();
  }
  const result = await doc.save();
  onProgress(100, 'Terminé !');
  const suffix = files.length > 1 ? `et_${files.length - 1}_autres` : '';
  return {
    files: [{ blob: pdfBlob(result), filename: outputName(files[0], suffix) }],
    message: `${files.length} image(s) assemblée(s) en un PDF de ${doc.getPageCount()} page(s).`,
  };
};

// ==================== CONVERSIONS OFFICE ====================

const A4: [number, number] = [595, 842];

const wordToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Vérification du document…');
  await assertOfficeArchive(files[0]);
  const mammoth = await import('mammoth');
  const { PDFDocument, rgb } = await loadPdfLib();
  onProgress(15, 'Extraction du contenu Word…');
  let html: string;
  try {
    html = (await mammoth.convertToHtml({ arrayBuffer: await files[0].arrayBuffer() })).value;
  } catch {
    throw new Error(`« ${files[0].name} » n'a pas pu être lu comme un document Word (.docx).`);
  }
  onProgress(40, 'Conversion en PDF…');
  // Un paragraphe, un élément de liste ou une ligne de tableau par ligne.
  const paragraphs = htmlToPlainText(html).split('\n').filter((line) => line.trim());
  if (paragraphs.length === 0) throw new Error('Ce document Word ne contient aucun texte à convertir.');
  const doc = await PDFDocument.create();
  const { regular: font } = await embedTextFonts(doc);
  const fontSize = 11;
  const lineHeight = fontSize * 1.5;
  const margin = 50;
  let page = doc.addPage(A4);
  let y = A4[1] - margin;
  onProgress(60, 'Mise en page…');
  for (let i = 0; i < paragraphs.length; i++) {
    for (const line of wrapText(paragraphs[i], font, fontSize, A4[0] - 2 * margin)) {
      if (y < margin + lineHeight) {
        page = doc.addPage(A4);
        y = A4[1] - margin;
      }
      page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
      y -= lineHeight;
    }
    y -= lineHeight * 0.4;
    onProgress(60 + (i / paragraphs.length) * 30);
    await pauseEvery(i, 100);
  }
  const pdfBytes = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(pdfBytes), filename: outputName(files[0]) }],
    message: `Texte du document converti (${doc.getPageCount()} page(s)). Les images, les tableaux et la mise en forme d'origine ne sont pas reproduits.`,
  };
};

const excelToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  const data = await files[0].arrayBuffer();
  // .xlsx est une archive ZIP (« PK ») : on en vérifie la taille décompressée.
  const head = new Uint8Array(data.slice(0, 2));
  if (head[0] === 0x50 && head[1] === 0x4b) await assertOfficeArchive(files[0]);
  const XLSX = await import('xlsx');
  const { PDFDocument, rgb } = await loadPdfLib();
  onProgress(15, 'Lecture du classeur…');
  let workbook: ReturnType<typeof XLSX.read>;
  try {
    workbook = XLSX.read(data, { type: 'array' });
  } catch {
    throw new Error(`« ${files[0].name} » n'a pas pu être lu comme un classeur (.xlsx, .xls ou .csv).`);
  }
  const doc = await PDFDocument.create();
  const { regular: font, bold: boldFont } = await embedTextFonts(doc);
  onProgress(40, 'Conversion des feuilles…');
  const MAX_COLS = 12;
  const truncatedSheets: string[] = [];
  let converted = 0;
  for (let si = 0; si < workbook.SheetNames.length; si++) {
    const sheetName = workbook.SheetNames[si];
    const sheet = workbook.Sheets[sheetName];
    // `raw: false` : dates et nombres tels qu'ils sont affichés dans le tableur.
    const jsonData = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' }) as string[][];
    if (jsonData.length === 0) continue;
    converted++;
    const totalCols = jsonData.reduce((max, row) => Math.max(max, row.length), 0);
    const cols = Math.max(1, Math.min(totalCols, MAX_COLS));
    if (totalCols > MAX_COLS) truncatedSheets.push(sheetName);
    const size = cols > 8 ? 7 : 9;
    const cellWidth = (842 - 80) / cols;
    const cellHeight = size + 7;
    let page = doc.addPage([842, 595]); // A4 paysage
    let yPos = 595 - 40;
    page.drawText(fitText(sheetName, boldFont, 14, 842 - 80), { x: 40, y: yPos, size: 14, font: boldFont, color: rgb(0.05, 0.15, 0.4) });
    yPos -= 25;
    for (let r = 0; r < jsonData.length; r++) {
      if (yPos < 40) {
        page = doc.addPage([842, 595]);
        yPos = 595 - 40;
      }
      const row = jsonData[r];
      const usedFont = r === 0 ? boldFont : font;
      for (let c = 0; c < cols; c++) {
        const cellText = fitText(String(row[c] ?? ''), usedFont, size, cellWidth - 6);
        page.drawText(cellText, { x: 40 + c * cellWidth, y: yPos, size, font: usedFont, color: rgb(0.1, 0.1, 0.1) });
      }
      yPos -= cellHeight;
      await pauseEvery(r, 200);
    }
    onProgress(40 + ((si + 1) / workbook.SheetNames.length) * 50);
  }
  if (converted === 0) throw new Error('Ce classeur ne contient aucune donnée à convertir.');
  const pdfBytes = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(pdfBytes), filename: outputName(files[0]) }],
    message: (truncatedSheets.length
      ? `${converted} feuille(s) convertie(s). Attention : seules les ${MAX_COLS} premières colonnes tiennent sur la page pour ${truncatedSheets.join(', ')}.`
      : `${converted} feuille(s) convertie(s).`) + ' Valeurs uniquement : couleurs, bordures et graphiques ne sont pas reproduits.',
  };
};

const pptToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Vérification de la présentation…');
  await assertOfficeArchive(files[0]);
  const { PDFDocument, rgb } = await loadPdfLib();
  const doc = await PDFDocument.create();
  const { regular: font, bold: boldFont } = await embedTextFonts(doc);
  // Un .pptx est une archive : le texte de chaque diapositive est dans un XML.
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await files[0].arrayBuffer());
  // Tri numérique : « slide10 » ne passe plus avant « slide2 ».
  const slideFiles = sortSlideNames(Object.keys(zip.files));
  if (slideFiles.length === 0) throw new Error('Aucune diapositive trouvée : ce fichier n\'est pas une présentation PowerPoint (.pptx) lisible.');
  onProgress(30, `Conversion de ${slideFiles.length} diapositive(s)…`);
  const SLIDE: [number, number] = [960, 540];
  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await zip.files[slideFiles[i]].async('text');
    const xmlDoc = new DOMParser().parseFromString(xml, 'text/xml');
    // Un paragraphe (a:p) par ligne, au lieu d'un fragment (a:t) par ligne.
    const paragraphs: string[] = [];
    Array.from(xmlDoc.getElementsByTagName('a:p')).forEach((p) => {
      const text = Array.from(p.getElementsByTagName('a:t')).map((t) => t.textContent ?? '').join('');
      if (text.trim()) paragraphs.push(text.trim());
    });
    let page = doc.addPage(SLIDE);
    page.drawText(`Diapositive ${i + 1}`, { x: 40, y: 500, size: 12, font: boldFont, color: rgb(0.3, 0.3, 0.3) });
    let yPos = 460;
    for (const paragraph of paragraphs) {
      for (const line of wrapText(paragraph, font, 14, SLIDE[0] - 100)) {
        if (yPos < 40) {
          // Le texte qui ne tenait pas était abandonné : il continue sur une page.
          page = doc.addPage(SLIDE);
          page.drawText(`Diapositive ${i + 1} (suite)`, { x: 40, y: 500, size: 12, font: boldFont, color: rgb(0.3, 0.3, 0.3) });
          yPos = 460;
        }
        page.drawText(line, { x: 50, y: yPos, size: 14, font, color: rgb(0.1, 0.1, 0.1) });
        yPos -= 24;
      }
    }
    onProgress(30 + ((i + 1) / slideFiles.length) * 60);
    await pauseEvery(i, 10);
  }
  const pdfBytes = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(pdfBytes), filename: outputName(files[0]) }],
    message: `Texte de ${slideFiles.length} diapositive(s) converti. Les images, les schémas et la mise en page d'origine ne sont pas reproduits.`,
  };
};

const htmlToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Lecture du fichier HTML…');
  const { PDFDocument, rgb } = await loadPdfLib();
  // Sans le contenu des balises <script> et <style>.
  const content = htmlToPlainText(await files[0].text());
  if (!content) throw new Error('Ce fichier HTML ne contient aucun texte à convertir.');
  const paragraphs = content.split('\n');
  onProgress(40, 'Mise en page…');
  const doc = await PDFDocument.create();
  const { regular: font } = await embedTextFonts(doc);
  let page = doc.addPage(A4);
  let yPos = A4[1] - 50;
  for (let i = 0; i < paragraphs.length; i++) {
    for (const line of wrapText(paragraphs[i], font, 10, A4[0] - 100)) {
      if (yPos < 50) {
        page = doc.addPage(A4);
        yPos = A4[1] - 50;
      }
      page.drawText(line, { x: 50, y: yPos, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
      yPos -= 15;
    }
    onProgress(40 + (i / paragraphs.length) * 50);
    await pauseEvery(i, 200);
  }
  const pdfBytes = await doc.save();
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(pdfBytes), filename: outputName(files[0]) }],
    message: 'Texte de la page converti en PDF. Les styles, les images et la mise en page ne sont pas reproduits.',
  };
};

const pdfToExcel: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Extraction du texte…');
  const XLSX = await import('xlsx');
  const allRows = await withPdfJsDoc(files[0], async (doc) => {
    const rows: string[][] = [];
    for (let i = 0; i < doc.numPages; i++) {
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      // Les fragments de même hauteur forment une ligne ; chaque fragment une cellule.
      const itemsByY: Record<number, TextItemLike[]> = {};
      (content.items as TextItemLike[]).forEach((item) => {
        if (!item.str || !item.str.trim()) return;
        const y = Math.round(item.transform[5]);
        (itemsByY[y] ||= []).push(item);
      });
      for (const y of Object.keys(itemsByY).map(Number).sort((a, b) => b - a)) {
        rows.push(itemsByY[y].sort((a, b) => a.transform[4] - b.transform[4]).map((item) => item.str.trim()));
      }
      page.cleanup();
      onProgress(10 + (i / doc.numPages) * 60);
      await pauseEvery(i);
    }
    return rows;
  });
  if (allRows.length === 0) {
    throw new Error("Aucun texte trouvé : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.");
  }
  onProgress(80, 'Création du classeur…');
  // Les cellules sont écrites comme du texte : « =… » n'est jamais une formule.
  const ws = XLSX.utils.aoa_to_sheet(allRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Extraction');
  const xlsxData = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([xlsxData], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], '', 'xlsx') }],
    message: `${allRows.length} ligne(s) de texte placée(s) en cellules d'après leur position. Les tableaux ne sont pas reconnus en tant que tels : une retouche peut être nécessaire.`,
  };
};

// ==================== AVANCÉ ====================

const comparePdfs: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  // Vraies lignes de texte, page par page (voir groupTextLines).
  const extractLines = (file: File): Promise<string[]> =>
    withPdfJsDoc(file, async (doc) => {
      const lines: string[] = [];
      for (let i = 0; i < doc.numPages; i++) {
        const page = await doc.getPage(i + 1);
        const content = await page.getTextContent();
        lines.push(...groupTextLines(content.items as TextItemLike[]));
        page.cleanup();
        await pauseEvery(i);
      }
      return lines;
    });
  onProgress(20, 'Extraction du texte (fichier 1)…');
  const lines1 = await extractLines(files[0]);
  onProgress(50, 'Extraction du texte (fichier 2)…');
  const lines2 = await extractLines(files[1]);
  if (lines1.length === 0 && lines2.length === 0) {
    throw new Error("Aucun texte à comparer : ces PDF sont probablement des images. Passez-les d'abord par l'outil OCR.");
  }
  onProgress(80, 'Comparaison…');
  const ops = diffLines(lines1, lines2);
  const removed = ops.filter((op) => op.type === 'removed').length;
  const added = ops.filter((op) => op.type === 'added').length;
  const identical = removed + added === 0;

  const report: string[] = [
    '=== COMPARAISON DE DOCUMENTS ===',
    '',
    `Avant : ${files[0].name} (${lines1.length} lignes)`,
    `Après : ${files[1].name} (${lines2.length} lignes)`,
    '',
    `${removed} ligne(s) supprimée(s), ${added} ligne(s) ajoutée(s).`,
    'Légende : « - » ligne présente seulement dans le premier fichier, « + » seulement dans le second.',
    'Seul le texte est comparé : les images et la mise en page ne le sont pas.',
    '',
  ];
  if (identical) {
    report.push('Les deux documents ont le même texte.');
  } else {
    // Une ligne de contexte avant et après chaque bloc de différences.
    ops.forEach((op, index) => {
      const previous = ops[index - 1];
      const next = ops[index + 1];
      if (op.type === 'removed') report.push('- ' + op.line);
      else if (op.type === 'added') report.push('+ ' + op.line);
      else if (previous && previous.type !== 'equal') report.push('  ' + op.line, '');
      else if (next && next.type !== 'equal') report.push('  ' + op.line);
    });
  }
  const blob = new Blob([report.join('\n')], { type: 'text/plain;charset=utf-8' });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], 'comparaison', 'txt') }],
    message: identical
      ? 'Les deux documents ont le même texte.'
      : `${removed} ligne(s) supprimée(s) et ${added} ligne(s) ajoutée(s) entre les deux documents.`,
  };
};

// ==================== ANALYSE ====================

interface Section { title: string; page: number; level: number; wordCount: number; }

const analyzeStructure: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement de la bibliothèque…');
  onProgress(15, 'Extraction des métadonnées…');
  const pdfLibDoc = await loadPdfDoc(files[0], { ignoreEncryption: true });
  const metadata: Record<string, string> = {};
  const title = pdfLibDoc.getTitle();
  const author = pdfLibDoc.getAuthor();
  const subject = pdfLibDoc.getSubject();
  const creator = pdfLibDoc.getCreator();
  const producer = pdfLibDoc.getProducer();
  const keywords = pdfLibDoc.getKeywords();
  const creationDate = pdfLibDoc.getCreationDate();
  const modDate = pdfLibDoc.getModificationDate();
  if (title) metadata['Titre'] = title;
  if (author) metadata['Auteur'] = author;
  if (subject) metadata['Sujet'] = subject;
  if (creator) metadata['Créé avec'] = creator;
  if (producer) metadata['Producteur'] = producer;
  if (keywords) metadata['Mots-clés'] = keywords;
  if (creationDate) metadata['Date de création'] = creationDate.toLocaleDateString('fr-FR');
  if (modDate) metadata['Dernière modification'] = modDate.toLocaleDateString('fr-FR');
  metadata['Nombre de pages'] = String(pdfLibDoc.getPageCount());

  onProgress(30, 'Analyse de la structure…');
  const { sections, totalWords, totalChars } = await withPdfJsDoc(files[0], async (doc) => {
    const found: Section[] = [];
    let words = 0;
    let chars = 0;
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(30 + (i / doc.numPages) * 60, `Scan page ${i + 1}/${doc.numPages}…`);
      const page = await doc.getPage(i + 1);
      const textContent = await page.getTextContent();
      let pageText = '';
      let prevFontSize = 0;
      for (const item of textContent.items as TextItemLike[]) {
        if (!item.str || !item.str.trim()) continue;
        pageText += item.str + ' ';
        const fontSize = Math.abs(item.transform?.[0] || 12);
        if (fontSize > 14 && fontSize !== prevFontSize && item.str.trim().length > 2) {
          found.push({ title: item.str.trim(), page: i + 1, level: 1, wordCount: 0 });
        } else if (fontSize > 12 && fontSize !== prevFontSize && item.str.trim().length > 3) {
          found.push({ title: item.str.trim(), page: i + 1, level: 2, wordCount: 0 });
        }
        prevFontSize = fontSize;
      }
      const pageWords = pageText.trim().split(/\s+/).filter(Boolean).length;
      words += pageWords;
      chars += pageText.length;
      if (found.length > 0) found[found.length - 1].wordCount += pageWords;
      page.cleanup();
      await pauseEvery(i);
    }
    return { sections: found, totalWords: words, totalChars: chars };
  });

  if (sections.length === 0) {
    sections.push({ title: 'Document complet', page: 1, level: 1, wordCount: totalWords });
  }

  metadata['Nombre de mots'] = totalWords.toLocaleString('fr-FR');
  metadata['Nombre de caractères'] = totalChars.toLocaleString('fr-FR');
  metadata['Sections détectées'] = String(sections.length);
  const { width, height } = pdfLibDoc.getPage(0).getSize();
  metadata['Dimensions'] = `${Math.round(width)} × ${Math.round(height)} pt`;

  onProgress(95, 'Génération du rapport…');
  const analysisResult = { metadata, sections, summary: { pages: pdfLibDoc.getPageCount(), words: totalWords, characters: totalChars, sectionsCount: sections.length } };
  const jsonBlob = new Blob([JSON.stringify(analysisResult, null, 2)], { type: 'application/json' });
  onProgress(100, 'Analyse terminée !');
  return {
    files: [{ blob: jsonBlob, filename: outputName(files[0], 'analyse', 'json') }],
    message: `__ANALYSIS_JSON__${JSON.stringify(analysisResult)}`
  };
};

// ==================== REGISTRE ====================

// Processeurs adossés aux moteurs WASM (chargés paresseusement).
// Enveloppés pour ne charger le gros code qu'à l'usage de l'outil concerné.
const lazyEngine = (name: string): ProcessorFn => async (files, onProgress, options) => {
  const mod = await import('./engine-processors');
  return (mod as unknown as Record<string, ProcessorFn>)[name](files, onProgress, options);
};
const lazyNew = (name: string): ProcessorFn => async (files, onProgress, options) => {
  const mod = await import('./new-tools');
  return (mod as unknown as Record<string, ProcessorFn>)[name](files, onProgress, options);
};
const lazyNew2 = (name: string): ProcessorFn => async (files, onProgress, options) => {
  const mod = await import('./new-tools-2');
  return mod.wave2[name](files, onProgress, options);
};
const lazyNew3 = (name: string): ProcessorFn => async (files, onProgress, options) => {
  const mod = await import('./new-tools-3');
  return mod.wave3[name](files, onProgress, options);
};
const lazyNew4 = (name: string): ProcessorFn => async (files, onProgress, options) => {
  const mod = await import('./new-tools-4');
  return mod.wave4[name](files, onProgress, options);
};

export const processors = avecMoteurNatif({
  // ---- Existants ----
  fusionner: mergePdfs,
  diviser: splitPdf,
  pivoter: rotatePdf,
  organiser: organizePdf,
  reparer: lazyEngine('repairPdfReal'),
  numeros: addPageNumbers,
  filigrane: addWatermark,
  modifier: editPdf,
  signer: signPdf,
  rogner: cropPdf,
  'pdf-jpg': pdfToJpg,
  'jpg-pdf': jpgToPdf,
  'pdf-excel': pdfToExcel,
  'word-pdf': wordToPdf,
  'excel-pdf': excelToPdf,
  'ppt-pdf': pptToPdf,
  'html-pdf': htmlToPdf,
  numeriser: jpgToPdf,
  comparer: comparePdfs,
  'comparer-visuel': async (files, onProgress, options) => (await import('./visual-compare')).compareVisually(files, onProgress, options),
  'analyse-structure': analyzeStructure,

  // ---- Versions moteur (MuPDF, qpdf, Tesseract) ----
  compresser: lazyEngine('compressPdfReal'),
  censurer: lazyEngine('redactPdfReal'),
  proteger: lazyEngine('protectPdfReal'),
  deverrouiller: lazyEngine('unlockPdfReal'),
  'purge-adn': lazyEngine('purgeDnaReal'),
  'pdf-ppt': lazyEngine('pdfToPptxReal'),
  'pdf-word': lazyEngine('pdfToWordReal'),
  ocr: lazyEngine('ocrSearchable'),

  // ---- Nouveaux outils ----
  'extraire-pages': lazyNew('extractPages'),
  'supprimer-pages': lazyNew('removePages'),
  'inverser-pages': lazyNew('reversePages'),
  entrelacer: lazyNew('interleavePages'),
  'n-up': lazyNew('nUpPages'),
  redimensionner: lazyNew('resizePages'),
  'pdf-texte': lazyNew('pdfToText'),
  'texte-pdf': lazyNew('textToPdf'),
  'markdown-pdf': lazyNew('markdownToPdf'),
  'csv-pdf': lazyNew('csvToPdf'),
  'aplatir-formulaire': lazyNew('flattenForm'),
  'niveaux-gris': lazyNew('grayscalePdf'),
  'entete-pied': lazyNew('addHeaderFooter'),
  tampon: lazyNew('stampPdf'),
  'extraire-liens': lazyNew('extractLinks'),
  'infos-pdf': lazyNew('pdfInfo'),
  empreinte: lazyNew('hashFile'),
  'qr-code': lazyNew('qrGenerate'),
  'pdf-test': lazyNew('generateTestPdf'),
  'detecter-langue': lazyNew('detectLanguage'),
  'anonymiser-rgpd': lazyNew('anonymizeRgpd'),

  // ---- Vague 2 ----
  'image-compresser': lazyNew2('imageCompress'),
  'image-convertir': lazyNew2('imageConvert'),
  'heic-jpg': lazyNew2('heicToJpg'),
  livret: lazyNew2('bookletImpose'),
  bates: lazyNew2('batesNumbering'),
  'inverser-couleurs': lazyNew2('invertColors'),
  'pdf-markdown': lazyNew2('pdfToMarkdown'),
  redresser: async (files, onProgress, options) => (await import('./deskew')).deskewPdf(files, onProgress, options),
  accessibilite: async (files, onProgress, options) => (await import('./accessibility-check')).accessibilityReport(files, onProgress, options),
  'pdf-html': async (files, onProgress, options) => (await import('./reflow')).pdfToReflow(files, onProgress, options),
  'epub-pdf': async (files, onProgress, options) => (await import('./reflow')).epubToPdf(files, onProgress, options),
  'extraire-tableaux': lazyNew2('extractTables'),
  'lire-qr': lazyNew2('readQr'),
  'extraire-images': lazyNew2('extractImages'),
  'pieces-jointes': lazyNew2('extractAttachments'),
  'signature-manuscrite': lazyNew2('signHandwritten'),
  'scanner-camera': lazyNew2('imagesToPdf'),

  // ---- Vague 3 ----
  'json-pdf': lazyNew3('jsonToPdf'),
  'page-blanche': lazyNew3('addBlankPage'),
  'dupliquer-pages': lazyNew3('duplicatePages'),
  'image-pivoter': lazyNew3('rotateImage'),
  'diviser-taille': lazyNew3('splitBySize'),
  'pages-paires-impaires': lazyNew3('extractEvenOdd'),

  // ---- Vague 4 ----
  'pages-blanches': lazyNew4('removeBlankPages'),
  metadonnees: lazyNew4('editMetadata'),
  'supprimer-annotations': lazyNew4('removeAnnotations'),
  'couper-pages': lazyNew4('splitPagesInHalf'),
  'filigrane-image': lazyNew4('imageWatermark'),
  'ajouter-marges': lazyNew4('addMargins'),
  'signer-certificat': async (files, onProgress, options) =>
    (await import('./certificate-sign')).signWithCertificate(files, onProgress, options),
  publipostage: async (files, onProgress, options) =>
    (await import('./mail-merge')).mailMerge(files, onProgress, options),
  'verifier-signature': async (files, onProgress, options) =>
    (await import('./signature-verify')).verifySignatures(files, onProgress, options),
});
