// Vague 4 : pages vides, métadonnées, annotations, coupe de pages doubles,
// filigrane image, marges. Tout repose sur pdf-lib : testé dans processors.test.ts.
import type { PDFDocument, PDFPage } from 'pdf-lib';
import type { ProcessorFn } from './types';
import {
  pdfBlob, loadPdfLib, loadPdfDoc, isPdfFile, outputName, numberOption, textOption, resolvePageSelection,
  isBlankContent, halfBoxes, placeBox, embedImageFile, pauseEvery,
} from './shared';

type PdfLib = Awaited<ReturnType<typeof loadPdfLib>>;

/** Vrai si la page ne dessine rien et ne porte aucune annotation. */
function isBlankPage(lib: PdfLib, doc: PDFDocument, page: PDFPage): boolean {
  const annots = page.node.Annots();
  if (annots && annots.size() > 0) return false;
  const contents = page.node.Contents();
  if (!contents) return true;
  const streams = contents instanceof lib.PDFArray
    ? contents.asArray().map((entry) => doc.context.lookup(entry))
    : [contents];
  const decoder = new TextDecoder('latin1');
  for (const stream of streams) {
    if (!stream) continue;
    // Flux d'un type inattendu ou indéchiffrable : dans le doute, la page est gardée.
    if (!(stream instanceof lib.PDFRawStream)) return false;
    try {
      if (!isBlankContent(decoder.decode(lib.decodePDFRawStream(stream).decode()))) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export const removeBlankPages: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement…');
  const lib = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const pages = src.getPages();
  const blank: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    onProgress(10 + (i / pages.length) * 60, `Examen de la page ${i + 1}/${pages.length}…`);
    if (isBlankPage(lib, src, pages[i])) blank.push(i);
    await pauseEvery(i, 20);
  }
  if (blank.length === 0) {
    throw new Error('Aucune page vide trouvée. Une page numérisée blanche contient une image : elle n\'est pas reconnue comme vide.');
  }
  if (blank.length === pages.length) throw new Error('Toutes les pages de ce document sont vides : rien à conserver.');
  const blankSet = new Set(blank);
  const keep = pages.map((_, i) => i).filter((i) => !blankSet.has(i));
  const out = await lib.PDFDocument.create();
  (await out.copyPages(src, keep)).forEach((page) => out.addPage(page));
  onProgress(100, 'Terminé !');
  const list = blank.slice(0, 20).map((i) => i + 1).join(', ') + (blank.length > 20 ? '…' : '');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'sans_pages_vides') }],
    message: `${blank.length} page(s) vide(s) retirée(s) (page${blank.length > 1 ? 's' : ''} ${list}), ${keep.length} conservée(s). Les pages numérisées blanches ne sont pas détectées.`,
  };
};

export const editMetadata: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const title = textOption(options, 'title');
  const author = textOption(options, 'author');
  const subject = textOption(options, 'subject');
  const keywords = textOption(options, 'keywords');
  if (!title && !author && !subject && !keywords) {
    throw new Error('Renseignez au moins un champ : titre, auteur, sujet ou mots-clés.');
  }
  const { PDFName } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  onProgress(50, 'Écriture des métadonnées…');
  const changed: string[] = [];
  if (title) { doc.setTitle(title, { showInWindowTitleBar: true }); changed.push('titre'); }
  if (author) { doc.setAuthor(author); changed.push('auteur'); }
  if (subject) { doc.setSubject(subject); changed.push('sujet'); }
  if (keywords) {
    doc.setKeywords(keywords.split(/[,;]/).map((word) => word.trim()).filter(Boolean));
    changed.push('mots-clés');
  }
  doc.setModificationDate(new Date());
  // Un paquet XMP garderait les anciennes valeurs, que certains lecteurs
  // affichent en priorité : on le retire plutôt que de laisser une contradiction.
  const metadataKey = PDFName.of('Metadata');
  const hadXmp = doc.catalog.has(metadataKey);
  if (hadXmp) doc.catalog.delete(metadataKey);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'métadonnées') }],
    message: `Champs mis à jour : ${changed.join(', ')}. Les champs laissés vides sont inchangés.`
      + (hadXmp ? ' L\'ancien paquet XMP, qui aurait contredit ces valeurs, a été retiré.' : ''),
  };
};

export const removeAnnotations: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFName, PDFDict } = await loadPdfLib();
  const doc = await loadPdfDoc(files[0]);
  const what = textOption(options, 'what', 'commentaires');
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  const annotsKey = PDFName.of('Annots');
  const shouldRemove = (subtype: string): boolean => {
    if (what === 'tout') return true;
    if (what === 'liens') return subtype === 'Link';
    // « commentaires » : tout sauf les liens et les champs de formulaire.
    return subtype !== 'Link' && subtype !== 'Widget';
  };
  let removed = 0;
  pages.forEach((page, i) => {
    if (!selected.has(i)) return;
    const annots = page.node.Annots();
    if (!annots) return;
    const kept: ReturnType<typeof annots.get>[] = [];
    for (let k = 0; k < annots.size(); k++) {
      const dict = annots.lookupMaybe(k, PDFDict);
      const subtype = dict?.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText() ?? '';
      if (shouldRemove(subtype)) removed++;
      else kept.push(annots.get(k));
    }
    if (kept.length) page.node.set(annotsKey, doc.context.obj(kept));
    else page.node.delete(annotsKey);
  });
  if (removed === 0) {
    throw new Error(what === 'liens' ? 'Aucun lien cliquable trouvé sur les pages choisies.' : 'Aucune annotation de ce type trouvée sur les pages choisies.');
  }
  // Sans leurs zones de saisie, les champs de formulaire n'ont plus de sens.
  if (what === 'tout' && selected.size === pages.length) doc.catalog.delete(PDFName.of('AcroForm'));
  onProgress(100, 'Terminé !');
  const label = what === 'liens' ? 'lien(s) cliquable(s)' : what === 'tout' ? 'annotation(s), lien(s) et champ(s)' : 'commentaire(s) et annotation(s)';
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'sans_annotations') }],
    message: `${removed} ${label} retiré(s). Le texte et les images des pages ne sont pas modifiés.`,
  };
};

export const splitPagesInHalf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await loadPdfDoc(files[0]);
  const direction = textOption(options, 'direction', 'vertical') === 'horizontal' ? 'horizontal' : 'vertical';
  const reversed = textOption(options, 'order', 'normal') === 'inverse';
  const total = src.getPageCount();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), total, true));
  const out = await PDFDocument.create();
  for (let i = 0; i < total; i++) {
    onProgress(10 + (i / total) * 85, `Page ${i + 1}/${total}…`);
    if (!selected.has(i)) {
      const [same] = await out.copyPages(src, [i]);
      out.addPage(same);
      continue;
    }
    const copies = await out.copyPages(src, [i, i]);
    // La coupe suit ce qui est visible : zone de recadrage et rotation de la page.
    const boxes = halfBoxes(copies[0].getCropBox(), copies[0].getRotation().angle, direction);
    if (reversed) boxes.reverse();
    copies.forEach((page, k) => {
      const { x, y, width, height } = boxes[k];
      page.setMediaBox(x, y, width, height);
      page.setCropBox(x, y, width, height);
      page.setBleedBox(x, y, width, height);
      page.setTrimBox(x, y, width, height);
      page.setArtBox(x, y, width, height);
      out.addPage(page);
    });
    await pauseEvery(i, 20);
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'pages_coupées') }],
    message: `${selected.size} page(s) coupée(s) en deux : le document passe de ${total} à ${out.getPageCount()} pages. Chaque moitié garde, masqué, le contenu de l'autre.`,
  };
};

export const imageWatermark: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const pdfs = files.filter((file) => isPdfFile(file));
  const images = files.filter((file) => !isPdfFile(file));
  if (pdfs.length !== 1 || images.length !== 1) {
    throw new Error('Déposez exactement deux fichiers : le PDF à marquer et l\'image (logo) à apposer.');
  }
  const doc = await loadPdfDoc(pdfs[0]);
  const image = await embedImageFile(doc, images[0]);
  const opacity = numberOption(options, 'opacity', 25, 5, 100) / 100;
  const widthShare = numberOption(options, 'width', 40, 5, 100) / 100;
  const position = textOption(options, 'position', 'center');
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  onProgress(50, 'Application de l\'image…');
  pages.forEach((page, i) => {
    if (!selected.has(i)) return;
    const { width, height } = page.getSize();
    // Largeur demandée, réduite si l'image dépasserait la hauteur de la page.
    const scale = Math.min((width * widthShare) / image.width, (height * 0.9) / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    const { x, y } = placeBox(position, width, height, w, h, 30);
    page.drawImage(image, { x, y, width: w, height: h, opacity });
  });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(pdfs[0], 'filigrane_image') }],
    message: `Image apposée sur ${selected.size} page(s), à ${Math.round(opacity * 100)} % d'opacité. Elle est ajoutée par-dessus le contenu : un éditeur PDF peut la retirer.`,
  };
};

const MM_TO_PT = 72 / 25.4;

export const addMargins: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const doc = await loadPdfDoc(files[0]);
  const mm = numberOption(options, 'margin', 10, 1, 200);
  const margin = mm * MM_TO_PT;
  const pages = doc.getPages();
  const selected = new Set(resolvePageSelection(textOption(options, 'pages'), pages.length, true));
  onProgress(50, 'Agrandissement des pages…');
  pages.forEach((page, i) => {
    if (!selected.has(i)) return;
    // On agrandit la page autour de sa zone visible : le contenu, les liens et
    // les champs de formulaire gardent leur place.
    const box = page.getCropBox();
    const x = box.x - margin, y = box.y - margin;
    const width = box.width + 2 * margin, height = box.height + 2 * margin;
    page.setMediaBox(x, y, width, height);
    page.setCropBox(x, y, width, height);
    page.setBleedBox(x, y, width, height);
    page.setTrimBox(x, y, width, height);
    page.setArtBox(x, y, width, height);
  });
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await doc.save()), filename: outputName(files[0], 'marges') }],
    message: `Marge blanche de ${mm} mm ajoutée sur chaque bord de ${selected.size} page(s) : les pages sont plus grandes, le contenu n'est pas réduit.`,
  };
};

export const wave4: Record<string, ProcessorFn> = {
  removeBlankPages, editMetadata, removeAnnotations, splitPagesInHalf, imageWatermark, addMargins,
};
