// Nouveaux outils (plan D). Majoritairement pdf-lib / pdf.js / petites libs OSS.
import type { ProcessorFn } from './types';
import {
  pdfBlob, loadPdfLib, loadPdfDoc, withPdfJsDoc, parseCsv, findPersonalData, embedTextFonts, fitText, groupTextLines,
  outputName, numberOption, textOption, flagOption, resolvePageSelection, gridFor, PAGE_FORMATS, pageFormatName,
  wrapText, expandTemplate, placeBox, parseHexColor, renderPdfPage, canvasToBlob, releaseCanvas, pauseEvery,
  yieldToEventLoop, dataUrlToBytes, formatBytes, looksEncrypted,
} from './shared';
import type { TextItemLike } from './shared';

// ============ ORGANISATION ============

export const extractPages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const idx = resolvePageSelection(textOption(options, 'pages'), src.getPageCount());
  if (!idx.length) throw new Error('Indiquez les pages à extraire (ex. « 1, 3, 5-9 »).');
  onProgress(50, 'Extraction…');
  const out = await PDFDocument.create();
  (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'extrait') }], message: `${idx.length} page(s) extraite(s) sur ${src.getPageCount()}.` };
};

export const removePages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const total = src.getPageCount();
  const toRemove = new Set(resolvePageSelection(textOption(options, 'pages'), total));
  if (!toRemove.size) throw new Error('Indiquez les pages à supprimer (ex. « 2, 5-6 »).');
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) => !toRemove.has(i));
  if (!keep.length) throw new Error('Impossible de supprimer toutes les pages.');
  onProgress(50, 'Suppression…');
  const out = await PDFDocument.create();
  (await out.copyPages(src, keep)).forEach((p) => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'allégé') }], message: `${toRemove.size} page(s) supprimée(s), ${keep.length} conservée(s).` };
};

export const reversePages: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const total = src.getPageCount();
  const order = Array.from({ length: total }, (_, i) => total - 1 - i);
  const out = await PDFDocument.create();
  (await out.copyPages(src, order)).forEach((p) => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'inversé') }], message: `Ordre des ${total} pages inversé.` };
};

export const interleavePages: ProcessorFn = async (files, onProgress, options) => {
  // Entrelace 2 PDF : rectos (fichier 1) et versos (fichier 2).
  onProgress(10, 'Chargement des deux fichiers…');
  const { PDFDocument } = await loadPdfLib();
  const a = await loadPdfDoc(files[0]);
  const b = await loadPdfDoc(files[1]);
  // Un chargeur simple face rend les versos de la dernière page à la première.
  const reversed = textOption(options, 'verso', 'inverse') !== 'normal';
  const out = await PDFDocument.create();
  const na = a.getPageCount(), nb = b.getPageCount();
  const pagesA = await out.copyPages(a, a.getPageIndices());
  const pagesB = await out.copyPages(b, reversed ? b.getPageIndices().reverse() : b.getPageIndices());
  const max = Math.max(na, nb);
  for (let i = 0; i < max; i++) {
    if (i < na) out.addPage(pagesA[i]);
    if (i < nb) out.addPage(pagesB[i]);
    onProgress(20 + (i / max) * 70);
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'entrelacé') }],
    message: `${na} recto(s) et ${nb} verso(s) alternés`
      + (reversed ? ', versos pris de la dernière page à la première.' : ', versos pris dans l\'ordre du fichier.')
      + (na !== nb ? ' Attention : les deux fichiers n\'ont pas le même nombre de pages.' : ''),
  };
};

export const nUpPages: ProcessorFn = async (files, onProgress, options) => {
  // Place N pages par feuille A4 (2, 4, 6, 8, 9 ou 16).
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const wanted = numberOption(options, 'per', 2);
  const per = [2, 4, 6, 8, 9, 16].includes(wanted) ? wanted : 2;
  const { cols, rows, sheet: size } = gridFor(per);
  const total = src.getPageCount();
  const out = await PDFDocument.create();
  for (let i = 0; i < total; i += per) {
    onProgress(20 + (i / total) * 70, `Feuille ${Math.floor(i / per) + 1}…`);
    const sheet = out.addPage(size);
    const cellW = size[0] / cols, cellH = size[1] / rows;
    for (let j = 0; j < per && i + j < total; j++) {
      const embedded = await out.embedPage(src.getPage(i + j));
      const c = j % cols, r = Math.floor(j / cols);
      const scale = Math.min(cellW / embedded.width, cellH / embedded.height) * 0.95;
      const w = embedded.width * scale, h = embedded.height * scale;
      sheet.drawPage(embedded, {
        x: c * cellW + (cellW - w) / 2,
        y: size[1] - (r + 1) * cellH + (cellH - h) / 2,
        xScale: scale, yScale: scale,
      });
    }
    await yieldToEventLoop();
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], `${per}_par_feuille`) }],
    message: `${total} page(s) réparties sur ${out.getPageCount()} feuille(s) A4, ${per} par feuille.`,
  };
};

export const resizePages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const key = textOption(options, 'format', 'a4');
  const format = PAGE_FORMATS[key] ?? PAGE_FORMATS.a4;
  const orientation = textOption(options, 'orientation', 'auto');
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  for (let i = 0; i < total; i++) {
    onProgress(20 + (i / total) * 70);
    const embedded = await out.embedPage(src.getPage(i));
    // « Automatique » : une page paysage reste paysage au lieu d'être rétrécie.
    const landscape = orientation === 'paysage' || (orientation === 'auto' && embedded.width > embedded.height);
    const [tw, th] = landscape ? [format.size[1], format.size[0]] : format.size;
    const page = out.addPage([tw, th]);
    const scale = Math.min(tw / embedded.width, th / embedded.height);
    const w = embedded.width * scale, h = embedded.height * scale;
    page.drawPage(embedded, { x: (tw - w) / 2, y: (th - h) / 2, xScale: scale, yScale: scale });
    await pauseEvery(i, 10);
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], key) }],
    message: `${total} page(s) mise(s) au format ${format.label}, proportions conservées.`,
  };
};

// ============ CONVERSION ============

export const pdfToText: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Extraction du texte…');
  const marks = flagOption(options, 'pageMarks');
  const pages = await withPdfJsDoc(files[0], async (doc) => {
    const out: string[] = [];
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      // De vraies lignes, de haut en bas, au lieu de tous les fragments bout à bout.
      const lines = groupTextLines(content.items as TextItemLike[]).join('\n');
      out.push(marks ? `— Page ${i + 1} —\n${lines}` : lines);
      page.cleanup();
      await pauseEvery(i);
    }
    return out;
  });
  const text = pages.join('\n\n');
  if (!pages.some((page) => page.replace(/— Page \d+ —/, '').trim())) {
    throw new Error("Aucun texte trouvé : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.");
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], '', 'txt') }],
    message: `${text.length.toLocaleString('fr-FR')} caractères extraits de ${pages.length} page(s).`,
  };
};

export const textToPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Lecture…');
  const { PDFDocument, rgb } = await loadPdfLib();
  const text = await files[0].text();
  if (!text.trim()) throw new Error('Ce fichier texte est vide.');
  const out = await PDFDocument.create();
  const { regular: font } = await embedTextFonts(out);
  const size = numberOption(options, 'size', 11, 6, 36);
  const format = (PAGE_FORMATS[textOption(options, 'format', 'a4')] ?? PAGE_FORMATS.a4).size;
  const margin = 50, lh = size * 1.5;
  let page = out.addPage(format);
  let y = format[1] - margin;
  onProgress(40, 'Mise en page…');
  const lines = wrapText(text, font, size, format[0] - 2 * margin);
  for (let i = 0; i < lines.length; i++) {
    if (y < margin) { page = out.addPage(format); y = format[1] - margin; }
    page.drawText(lines[i], { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.1) });
    y -= lh;
    await pauseEvery(i, 500);
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0]) }], message: `Texte mis en page sur ${out.getPageCount()} page(s).` };
};

export const markdownToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Conversion Markdown…');
  const { marked } = await import('marked');
  const { PDFDocument, rgb } = await loadPdfLib();
  const md = await files[0].text();
  if (!md.trim()) throw new Error('Ce fichier Markdown est vide.');
  const tokens = marked.lexer(md);
  const out = await PDFDocument.create();
  const { regular: font, bold } = await embedTextFonts(out);
  const margin = 50;
  let page = out.addPage([595, 842]);
  let y = 842 - margin;
  const write = (txt: string, size: number, f: typeof font, gap = 1.4) => {
    for (const line of wrapText(txt, f, size, 595 - 2 * margin)) {
      if (y < margin) { page = out.addPage([595, 842]); y = 842 - margin; }
      page.drawText(line, { x: margin, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });
      y -= size * gap;
    }
  };
  onProgress(40, 'Mise en page…');
  for (const t of tokens as { type: string; text?: string; raw?: string; depth?: number }[]) {
    if (t.type === 'heading') { y -= 6; write(t.text || '', t.depth === 1 ? 22 : t.depth === 2 ? 17 : 14, bold); y -= 4; }
    else if (t.type === 'paragraph' || t.type === 'text') { write(t.text || '', 11, font); y -= 6; }
    else if (t.type === 'list') { write((t.raw || '').trimEnd(), 11, font); y -= 6; }
    else if (t.type === 'code') { write(t.text || '', 10, font); y -= 6; }
    else if (t.type === 'space') { y -= 8; }
    else if (t.type === 'hr') { y -= 12; }
    // Tableaux, citations, HTML… : auparavant perdus, désormais repris tels qu'écrits.
    else if (t.raw && t.raw.trim()) { write(t.raw.trimEnd(), 10, font); y -= 6; }
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0]) }],
    message: 'Titres, paragraphes, listes et blocs de code mis en page. Le gras, les liens, les images et les tableaux restent en texte brut.',
  };
};

export const csvToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Lecture du CSV…');
  const { PDFDocument, rgb } = await loadPdfLib();
  // Analyse respectant les guillemets : « Dupont, Jean » reste une seule cellule.
  const rows = parseCsv(await files[0].text());
  if (rows.length === 0) throw new Error('Ce fichier CSV ne contient aucune ligne.');
  const out = await PDFDocument.create();
  const { regular: font, bold } = await embedTextFonts(out);
  const MAX_COLS = 12;
  const totalCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const cols = Math.min(totalCols, MAX_COLS);
  const size = cols > 8 ? 7 : 9;
  const cw = (842 - 80) / cols;
  let page = out.addPage([842, 595]);
  let y = 595 - 40;
  onProgress(40, 'Génération du tableau…');
  rows.forEach((row, r) => {
    if (y < 40) { page = out.addPage([842, 595]); y = 595 - 40; }
    const f = r === 0 ? bold : font;
    for (let c = 0; c < cols; c++) {
      page.drawText(fitText(String(row[c] ?? ''), f, size, cw - 6), { x: 40 + c * cw, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });
    }
    y -= size + 7;
  });
  onProgress(100, 'Terminé !');
  const dropped = totalCols > MAX_COLS ? ` Attention : seules les ${MAX_COLS} premières colonnes sur ${totalCols} tiennent sur la page.` : '';
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0]) }], message: `${rows.length} lignes converties.${dropped}` };
};

// ============ ÉDITION ============

export const flattenForm: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Chargement…');
  const doc = await loadPdfDoc(files[0]);
  onProgress(60, 'Aplatissement des champs…');
  let fieldCount: number;
  try {
    const form = doc.getForm();
    fieldCount = form.getFields().length;
    if (fieldCount > 0) form.flatten();
  } catch {
    throw new Error("Les champs de ce formulaire n'ont pas pu être aplatis (formulaire dynamique XFA ou structure non standard).");
  }
  // On n'annonce plus un verrouillage quand il n'y avait aucun champ.
  if (fieldCount === 0) {
    throw new Error('Ce PDF ne contient aucun champ de formulaire à aplatir.');
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'aplati') }],
    message: `${fieldCount} champ(s) de formulaire intégré(s) à la page : leur contenu n'est plus modifiable.`,
  };
};

export const grayscalePdf: ProcessorFn = async (files, onProgress) => {
  // Rendu de chaque page (pdf.js), passage en gris, reconstruction (pdf-lib).
  onProgress(5, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const out = await PDFDocument.create();
  await withPdfJsDoc(files[0], async (doc) => {
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
      const rendered = await renderPdfPage(await doc.getPage(i + 1), 2);
      const { canvas, ctx } = rendered;
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = img.data;
      for (let p = 0; p < d.length; p += 4) {
        const g = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        d[p] = d[p + 1] = d[p + 2] = g;
      }
      ctx.putImageData(img, 0, 0);
      const jpg = await (await canvasToBlob(canvas, 'image/jpeg', 0.85)).arrayBuffer();
      releaseCanvas(canvas);
      const embedded = await out.embedJpg(jpg);
      out.addPage([rendered.widthPt, rendered.heightPt]).drawImage(embedded, { x: 0, y: 0, width: rendered.widthPt, height: rendered.heightPt });
      await yieldToEventLoop();
    }
  });
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'gris') }], message: 'Document converti en niveaux de gris. Attention : les pages sont désormais des images, le texte n\'est plus sélectionnable.' };
};

export const addHeaderFooter: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const header = textOption(options, 'header');
  const footer = textOption(options, 'footer');
  if (!header && !footer) throw new Error('Saisissez un en-tête, un pied de page, ou les deux.');
  const { StandardFonts, rgb } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = numberOption(options, 'size', 9, 6, 24);
  const align = textOption(options, 'align', 'left');
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  const date = new Date().toLocaleDateString('fr-FR');
  onProgress(50, 'Application…');
  pages.forEach((page, i) => {
    if (!selected.has(i)) return;
    const { width, height } = page.getSize();
    const values = { page: i + 1, total: pages.length, date, fichier: files[0].name };
    const draw = (template: string, where: 'top' | 'bottom') => {
      // Le texte est raccourci s'il dépasse la largeur utile de la page.
      const text = fitText(expandTemplate(template, values), font, size, width - 80);
      const textWidth = font.widthOfTextAtSize(text, size);
      const { y } = placeBox(`${where}-center`, width, height, textWidth, size, where === 'top' ? 24 : 20);
      const x = align === 'left' ? 40 : align === 'right' ? width - textWidth - 40 : (width - textWidth) / 2;
      page.drawText(text, { x, y, size, font, color: rgb(0.4, 0.4, 0.4) });
    };
    if (header) draw(header, 'top');
    if (footer) draw(footer, 'bottom');
  });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'en-tête') }],
    message: `${[header && 'En-tête', footer && 'Pied de page'].filter(Boolean).join(' et ')} ajouté(s) sur ${selected.size} page(s).`,
  };
};

export const stampPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const preset = textOption(options, 'preset', 'APPROUVÉ');
  const label = preset !== 'custom' ? preset : textOption(options, 'text');
  if (!label) throw new Error('Saisissez le texte du tampon personnalisé.');
  const { StandardFonts, rgb, degrees } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = /REJET|REFUS|CONFIDENTIEL|ANNUL/i.test(label) ? rgb(0.8, 0.1, 0.1) : rgb(0.1, 0.5, 0.2);
  const position = textOption(options, 'position', 'center');
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  onProgress(50, 'Application du tampon…');
  pages.forEach((page, i) => {
    if (!selected.has(i)) return;
    const { width, height } = page.getSize();
    const centered = position === 'center';
    // Réduit pour ne jamais dépasser la largeur de la page.
    const maxWidth = (centered ? 0.8 : 0.4) * width;
    const size = Math.min(centered ? 42 : 22, maxWidth / Math.max(font.widthOfTextAtSize(label, 1), 0.01));
    const w = font.widthOfTextAtSize(label, size);
    const { x, y } = placeBox(position, width, height, w, size, 36);
    page.drawText(label, { x, y, size, font, color, opacity: 0.55, rotate: degrees(centered ? 20 : 0) });
    if (!centered) {
      page.drawRectangle({ x: x - 6, y: y - 6, width: w + 12, height: size + 8, borderColor: color, borderWidth: 1.5, borderOpacity: 0.55 });
    }
  });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'tamponné') }],
    message: `Tampon « ${label} » apposé sur ${selected.size} page(s).`,
  };
};

// ============ EXTRACTION & INSPECTION ============

export const extractLinks: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Analyse…');
  const links = await withPdfJsDoc(files[0], async (doc) => {
    const found: string[] = [];
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}…`);
      const page = await doc.getPage(i + 1);
      for (const a of (await page.getAnnotations()) as { url?: string; unsafeUrl?: string }[]) {
        const url = a.url || a.unsafeUrl;
        if (url) found.push(`Page ${i + 1} : ${url}`);
      }
      page.cleanup();
      await pauseEvery(i);
    }
    return found;
  });
  const uniq = Array.from(new Set(links));
  const report = uniq.length ? uniq.join('\n') : 'Aucun lien cliquable trouvé.';
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], 'liens', 'txt') }],
    message: `${uniq.length} lien(s) cliquable(s) trouvé(s). Les adresses simplement écrites dans le texte, sans lien, ne sont pas relevées.`,
  };
};

export const pdfInfo: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Analyse…');
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  const doc = await loadPdfDoc(files[0], { ignoreEncryption: true });
  const pages = doc.getPages();
  // Formats de page rencontrés, avec leur nombre (ex. « A4 portrait × 12 »).
  const formats = new Map<string, number>();
  for (const page of pages) {
    const { width, height } = page.getSize();
    const name = pageFormatName(width, height) ?? `${Math.round(width)} × ${Math.round(height)} pt`;
    const label = `${name} ${width > height ? 'paysage' : 'portrait'}`;
    formats.set(label, (formats.get(label) ?? 0) + 1);
  }
  const dateOf = (read: () => Date | undefined): string => {
    try { return read()?.toLocaleDateString('fr-FR') ?? '—'; } catch { return '—'; }
  };
  const encrypted = looksEncrypted(bytes);
  const info: Record<string, string | number> = {
    'Fichier': files[0].name,
    'Taille': formatBytes(bytes.byteLength),
    'Pages': pages.length,
    'Formats de page': [...formats].map(([label, count]) => `${label} × ${count}`).join(', '),
    'Protégé par mot de passe ou restrictions': encrypted ? 'oui' : 'non',
    'Titre': doc.getTitle() || '—',
    'Auteur': doc.getAuthor() || '—',
    'Sujet': doc.getSubject() || '—',
    'Mots-clés': doc.getKeywords() || '—',
    'Créé avec': doc.getCreator() || '—',
    'Producteur': doc.getProducer() || '—',
    'Date de création': dateOf(() => doc.getCreationDate()),
    'Dernière modification': dateOf(() => doc.getModificationDate()),
  };
  if (encrypted) info['Remarque'] = 'Document chiffré : titre, auteur et autres champs ne sont pas lisibles sans le déverrouiller.';
  onProgress(100, 'Terminé !');
  const report = Object.entries(info).map(([k, v]) => `${k} : ${v}`).join('\n');
  return {
    files: [{ blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], 'informations', 'txt') }],
    message: `${pages.length} page(s) · ${info['Taille']} · ${info['Formats de page']}`,
  };
};

export const hashFile: ProcessorFn = async (files, onProgress, options) => {
  onProgress(30, 'Calcul de l\'empreinte SHA-256…');
  const buf = await files[0].arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  // Comparaison facultative avec une empreinte fournie (espaces et casse ignorés).
  const expected = textOption(options, 'expected').replace(/[\s:]/g, '').toLowerCase();
  const verdict = !expected ? ''
    : expected === hex ? 'IDENTIQUE à l\'empreinte attendue : le fichier n\'a pas été modifié.'
    : 'DIFFÉRENTE de l\'empreinte attendue : le fichier n\'est pas celui de référence, ou l\'empreinte saisie est erronée.';
  onProgress(100, 'Terminé !');
  const report = [
    'EMPREINTE NUMÉRIQUE — DocuSûr',
    '',
    `Fichier : ${files[0].name}`,
    `Taille : ${files[0].size} octets`,
    `Calculée le : ${new Date().toLocaleString('fr-FR')}`,
    'Algorithme : SHA-256',
    '',
    'Empreinte :',
    hex,
    ...(verdict ? ['', `Comparaison : ${verdict}`] : []),
    '',
    'Recalculez l\'empreinte plus tard : si elle est identique, le fichier n\'a pas changé d\'un seul octet.',
    'Cette empreinte n\'est ni une signature ni un horodatage certifié.',
  ].join('\n');
  return {
    files: [{ blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], 'sha256', 'txt') }],
    message: verdict ? `Empreinte ${verdict}` : `SHA-256 : ${hex}`,
  };
};

// ============ UTILITAIRES ============

const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export const qrGenerate: ProcessorFn = async (_files, onProgress, options) => {
  onProgress(30, 'Génération du QR code…');
  const QRCode = (await import('qrcode')).default;
  const text = textOption(options, 'text');
  if (!text) throw new Error('Saisissez le texte ou l\'adresse à encoder.');
  const width = numberOption(options, 'size', 800, 128, 2048);
  const level = textOption(options, 'level', 'M');
  const dark = textOption(options, 'dark', '#000000');
  const light = textOption(options, 'light', '#ffffff');
  const svg = textOption(options, 'format', 'png') === 'svg';
  const settings = {
    width, margin: 2,
    errorCorrectionLevel: ['L', 'M', 'Q', 'H'].includes(level) ? level : 'M',
    color: { dark, light },
  };
  let blob: Blob;
  let preview: string;
  try {
    if (svg) {
      const markup: string = await QRCode.toString(text, { ...settings, type: 'svg' });
      blob = new Blob([markup], { type: 'image/svg+xml' });
      preview = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
    } else {
      preview = await QRCode.toDataURL(text, settings);
      blob = new Blob([dataUrlToBytes(preview) as unknown as ArrayBuffer], { type: 'image/png' });
    }
  } catch {
    throw new Error('Ce texte est trop long pour un QR code à ce niveau de correction : raccourcissez-le ou choisissez un niveau plus faible.');
  }
  const black = { r: 0, g: 0, b: 0 };
  const contrast = luminance(parseHexColor(light, { r: 1, g: 1, b: 1 })) - luminance(parseHexColor(dark, black));
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: svg ? 'qrcode.svg' : 'qrcode.png', preview }],
    message: `QR code ${svg ? 'vectoriel (SVG)' : `PNG de ${width} px`}, correction d'erreur ${settings.errorCorrectionLevel}.`
      + (contrast < 0.4 ? ' Attention : le contraste entre les deux couleurs est faible (ou inversé), certains lecteurs ne le décoderont pas.' : ''),
  };
};

export const generateTestPdf: ProcessorFn = async (_files, onProgress, options) => {
  onProgress(20, 'Génération…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const n = Math.floor(numberOption(options, 'pages', 5, 1, 500));
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  for (let i = 0; i < n; i++) {
    onProgress(20 + (i / n) * 70);
    const page = out.addPage([595, 842]);
    page.drawText(`Page ${i + 1} sur ${n}`, { x: 50, y: 780, size: 24, font: bold, color: rgb(0.1, 0.2, 0.5) });
    page.drawText('Document de test généré par DocuSûr.', { x: 50, y: 740, size: 12, font, color: rgb(0.2, 0.2, 0.2) });
    for (let l = 0; l < 30; l++) {
      page.drawText(`Ligne ${l + 1} — Lorem ipsum dolor sit amet, consectetur adipiscing elit.`, { x: 50, y: 700 - l * 22, size: 10, font, color: rgb(0.3, 0.3, 0.3) });
    }
    await pauseEvery(i, 25);
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: `test_${n}_pages.pdf` }], message: `PDF de test de ${n} page(s).` };
};

export const detectLanguage: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Extraction du texte…');
  const { franc } = await import('franc-min');
  const text = await withPdfJsDoc(files[0], async (doc) => {
    let sample = '';
    for (let i = 0; i < Math.min(doc.numPages, 5); i++) {
      const content = await (await doc.getPage(i + 1)).getTextContent();
      sample += (content.items as { str: string }[]).map((it) => it.str).join(' ') + ' ';
    }
    return sample;
  });
  if (text.trim().length < 20) {
    throw new Error("Pas assez de texte pour reconnaître la langue : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.");
  }
  onProgress(80, 'Détection…');
  const code = franc(text);
  const names: Record<string, string> = { fra: 'Français', eng: 'Anglais', spa: 'Espagnol', deu: 'Allemand', ita: 'Italien', por: 'Portugais', nld: 'Néerlandais', und: 'Indéterminée' };
  onProgress(100, 'Terminé !');
  const lang = names[code] || code;
  return {
    files: [{ blob: new Blob([`Langue détectée : ${lang} (${code})\nEstimation statistique sur les cinq premières pages.`], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], 'langue', 'txt') }],
    message: code === 'und' ? 'Langue indéterminée : le texte est trop court ou mélange plusieurs langues.' : `Langue principale estimée : ${lang}.`,
  };
};

export const anonymizeRgpd: ProcessorFn = async (files, onProgress) => {
  // Caviardage réel des motifs reconnus (courriel, téléphone, IBAN, n° de sécurité sociale).
  onProgress(5, 'Recherche des données personnelles…');
  // Le texte est lu par pdf.js pour repérer les valeurs, puis MuPDF les supprime.
  const found = await withPdfJsDoc(files[0], async (jsDoc) => {
    const values = new Set<string>();
    for (let i = 0; i < jsDoc.numPages; i++) {
      const page = await jsDoc.getPage(i + 1);
      const content = await page.getTextContent();
      const text = (content.items as { str: string }[]).map((it) => it.str).join(' ');
      for (const value of findPersonalData(text)) values.add(value);
      page.cleanup();
      await pauseEvery(i);
    }
    return values;
  });
  if (found.size === 0) {
    // Rien à caviarder : on ne rend pas une copie présentée comme « anonymisée ».
    throw new Error('Aucune adresse électronique, aucun téléphone, IBAN ou numéro de sécurité sociale reconnu dans le texte de ce document. Les noms, adresses postales et PDF numérisés ne sont pas analysés.');
  }
  onProgress(25, 'Chargement du moteur…');
  const { openPdf, savePdf, redactTerms } = await import('./mupdf-engine');
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer()));
  try {
    const report = await redactTerms(doc, [...found], async (i, total) => {
      onProgress(30 + (i / total) * 60, `Caviardage page ${i + 1}/${total}…`);
      await pauseEvery(i);
    });
    onProgress(95, 'Sauvegarde…');
    const result = savePdf(doc, 'garbage=compact');
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'anonymisé') }],
      message: (report.hits > 0
        ? `${found.size} donnée(s) distincte(s) caviardée(s) dans le texte (courriels, téléphones, IBAN, numéros de sécurité sociale).`
        : `${found.size} donnée(s) repérée(s), mais aucune n'a pu être localisée pour être caviardée : vérifiez le document.`)
        + (report.incomplete ? ' Certaines occurrences ont pu subsister : relancez l\'outil sur le résultat.' : '')
        + ' Les noms, les adresses postales et le texte présent dans les images ne sont pas détectés : relisez le document.',
    };
  } finally {
    doc.destroy();
  }
};
