// Processeurs adossés aux moteurs WASM (MuPDF, qpdf). Séparés de processors.ts
// pour garder ce dernier lisible et permettre le découpage de bundle.
import type { ProcessorFn, ProcessedResult } from './types';
import { openPdf, savePdf, redactTerms } from './mupdf-engine';
import { runQpdf, QpdfError } from './qpdf-engine';
import { isNativeApp } from '../native';
import {
  loadPdfLib, withPdfJsDoc, isPdfFile, pdfBlob, formatBytes, outputName, baseName, textOption, flagOption,
  resolvePageSelection, renderPdfPage, canvasToBlob, releaseCanvas, yieldToEventLoop, pauseEvery,
  buildEncryptArgs, passwordStrength, looksEncrypted, xmlSafeText, ENCRYPTED_PDF_MESSAGE,
} from './shared';

// ==================== COMPRESSION ====================
// Deux familles de modes :
//  - « sans-perte » (défaut) : qpdf regroupe les objets et recompresse les flux.
//    Le texte, les liens, les formulaires et le balisage sont conservés.
//  - modes image : chaque page est rendue (pdf.js) en JPEG puis le PDF est
//    reconstruit (pdf-lib). Gain important sur les PDF numérisés, mais le texte
//    devient une image — l'utilisateur en est averti dans le libellé du mode
//    et dans le message de résultat.
// Dans tous les cas, si le résultat n'est pas plus léger, l'ORIGINAL est rendu.
const keepOriginal = (file: File, originalSize: number, hint: string): ProcessedResult => ({
  files: [{ blob: file, filename: file.name }],
  message: `Ce PDF est déjà optimisé (${formatBytes(originalSize)}) : votre fichier d'origine est rendu tel quel. ${hint}`,
});

/** Traduit un échec de qpdf selon que le fichier d'entrée est chiffré ou non. */
function qpdfFailure(error: unknown, bytes: Uint8Array, whenEncrypted: string): Error {
  if (!(error instanceof QpdfError)) return error instanceof Error ? error : new Error('Le traitement a échoué.');
  return new Error(looksEncrypted(bytes)
    ? whenEncrypted
    : "Ce fichier n'a pas pu être lu : ce n'est pas un PDF valide, ou il est endommagé. Essayez l'outil « Réparer PDF ».");
}

export const compressPdfReal: ProcessorFn = async (files, onProgress, options) => {
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  const originalSize = bytes.byteLength;
  const level = textOption(options, 'level', 'sans-perte');
  const filename = outputName(files[0], 'compressé');

  if (level === 'sans-perte') {
    onProgress(15, 'Chargement du moteur…');
    let out: Uint8Array;
    try {
      out = await runQpdf(bytes, [
        '--object-streams=generate', '--compress-streams=y', '--recompress-flate', '--compression-level=9',
        '--', 'in.pdf', 'out.pdf',
      ]);
    } catch (error) {
      throw qpdfFailure(error, bytes, ENCRYPTED_PDF_MESSAGE);
    }
    onProgress(100, 'Terminé !');
    if (out.byteLength >= originalSize) {
      return keepOriginal(files[0], originalSize, 'Pour aller plus loin, essayez un mode image (le texte devient alors une image).');
    }
    const gain = ((1 - out.byteLength / originalSize) * 100).toFixed(1);
    return {
      files: [{ blob: pdfBlob(out), filename }],
      message: `Taille réduite de ${gain}% (${formatBytes(originalSize)} → ${formatBytes(out.byteLength)}), sans perte : texte, liens et formulaires conservés.`,
    };
  }

  onProgress(5, 'Chargement du moteur de rendu…');
  const { PDFDocument } = await loadPdfLib();
  const preset = level === 'extreme' ? { scale: 1.0, q: 0.45 }
    : level === 'leger' ? { scale: 2.0, q: 0.82 }
    : { scale: 1.5, q: 0.65 };

  const out = await PDFDocument.create();
  await withPdfJsDoc(files[0], async (srcDoc) => {
    for (let i = 0; i < srcDoc.numPages; i++) {
      onProgress(10 + (i / srcDoc.numPages) * 80, `Compression page ${i + 1}/${srcDoc.numPages}…`);
      const rendered = await renderPdfPage(await srcDoc.getPage(i + 1), preset.scale);
      const jpeg = await (await canvasToBlob(rendered.canvas, 'image/jpeg', preset.q)).arrayBuffer();
      releaseCanvas(rendered.canvas);
      const img = await out.embedJpg(jpeg);
      // Page aux dimensions d'origine, en points.
      out.addPage([rendered.widthPt, rendered.heightPt]).drawImage(img, { x: 0, y: 0, width: rendered.widthPt, height: rendered.heightPt });
      await yieldToEventLoop();
    }
  });
  onProgress(92, 'Finalisation…');
  const result = await out.save();
  const newSize = result.byteLength;
  onProgress(100, 'Terminé !');
  if (newSize >= originalSize) {
    return keepOriginal(files[0], originalSize, 'Le mode image n\'apporte aucun gain sur ce document.');
  }
  const reduction = ((1 - newSize / originalSize) * 100).toFixed(1);
  return {
    files: [{ blob: pdfBlob(result), filename }],
    message: `Taille réduite de ${reduction}% (${formatBytes(originalSize)} → ${formatBytes(newSize)}). Attention : les pages sont désormais des images, le texte n'est plus sélectionnable ni recherchable, les liens et les formulaires sont perdus.`,
  };
};

// ==================== VRAIE REDACTION (CENSURER) ====================
// Supprime réellement le texte du flux de contenu — impossible de le récupérer
// par copier-coller, contrairement à un simple rectangle noir.
export const redactPdfReal: ProcessorFn = async (files, onProgress, options) => {
  const terms = [...new Set(textOption(options, 'searchText').split(',').map((t) => t.trim()).filter(Boolean))];
  if (terms.length === 0) throw new Error('Veuillez saisir le texte à censurer.');
  onProgress(5, 'Chargement du moteur…');
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer()));
  try {
    const report = await redactTerms(doc, terms, async (i, total) => {
      onProgress(10 + (i / total) * 80, `Caviardage page ${i + 1}/${total}…`);
      await pauseEvery(i);
    });
    if (report.hits === 0) {
      // Rien n'a été caviardé : on ne rend pas un fichier nommé « censuré ».
      throw new Error('Aucune occurrence trouvée : rien n\'a été censuré. Vérifiez l\'orthographe et séparez plusieurs termes par des virgules. Le texte d\'un PDF numérisé (image) ne peut pas être recherché.');
    }
    onProgress(92, 'Finalisation…');
    const result = savePdf(doc, 'garbage=compact');
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'censuré') }],
      message: report.incomplete
        ? 'Des occurrences ont été supprimées, mais certaines ont pu subsister après plusieurs passes : relancez l\'outil sur le résultat et vérifiez-le.'
        : `${report.hits} occurrence(s) supprimée(s) du texte des pages et recouverte(s) d'un bloc noir. Les métadonnées, les signets et le texte présent dans les images ne sont pas traités.`,
    };
  } finally {
    doc.destroy();
  }
};

// ==================== RÉPARATION ====================
// MuPDF reconstruit la table des références d'un fichier tronqué ou mal
// terminé, là où pdf-lib se contente de relire un fichier déjà sain.
// (qpdf, essayé d'abord, renvoie une erreur sur ces mêmes fichiers dans sa
// version WebAssembly.) Le résultat est relu pour compter les pages : on
// n'annonce pas une réparation qui aurait produit un document vide.
export const repairPdfReal: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement du moteur de réparation…');
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  let repaired: Uint8Array;
  let pageCount: number;
  let doc: Awaited<ReturnType<typeof openPdf>> | null = null;
  try {
    onProgress(40, 'Reconstruction de la structure…');
    doc = await openPdf(bytes);
    pageCount = doc.countPages();
    repaired = savePdf(doc, 'garbage=deduplicate,compress=yes');
  } catch (error) {
    // Un fichier protégé garde son message explicite.
    if (error instanceof Error && error.message.includes('protégé par mot de passe')) throw error;
    throw new Error('Ce fichier est trop endommagé pour être réparé dans le navigateur.', { cause: error });
  } finally {
    doc?.destroy();
  }
  if (pageCount === 0) throw new Error("Aucune page n'a pu être récupérée dans ce fichier.");
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(repaired), filename: outputName(files[0], 'réparé') }],
    message: `Structure reconstruite : ${pageCount} page(s) récupérée(s). Vérifiez que le document est complet.`,
  };
};

// ==================== PURGE DES MÉTADONNÉES (XMP inclus) ====================
export const purgeDnaReal: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement du moteur…');
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer()));
  try {
    onProgress(40, 'Suppression des métadonnées et du paquet XMP…');
    const keys = ['info:Title', 'info:Author', 'info:Subject', 'info:Keywords', 'info:Creator', 'info:Producer', 'info:CreationDate', 'info:ModDate'];
    for (const k of keys) {
      try { doc.setMetaData(k, ''); } catch { /* champ absent */ }
    }
    // Supprime le flux XMP au niveau du catalogue.
    let xmpRemoved = false;
    try {
      const root = doc.getTrailer().get('Root');
      if (root && root.isDictionary && root.isDictionary()) {
        xmpRemoved = !root.get('Metadata').isNull();
        root.delete('Metadata');
      }
    } catch { /* catalogue illisible : les champs ci-dessus sont tout de même vidés */ }
    onProgress(80, 'Sauvegarde…');
    const result = savePdf(doc, 'garbage=deduplicate,compress=yes');
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: pdfBlob(result), filename: outputName(files[0], 'purgé') }],
      message: `Titre, auteur, sujet, mots-clés, logiciel et dates vidés${xmpRemoved ? ', paquet XMP supprimé' : ''}. Ne sont pas traités : les données propres aux images incorporées (EXIF), les pièces jointes, les annotations et le contenu des pages.`,
    };
  } finally {
    doc.destroy();
  }
};

// ==================== CHIFFREMENT STANDARD AES-256 (PROTÉGER) ====================
export const protectPdfReal: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement du moteur de chiffrement…');
  // Le mot de passe n'est pas « nettoyé » : les espaces en font partie.
  const password = String(options?.password ?? '');
  const ownerPassword = String(options?.ownerPassword ?? '');
  const allowPrint = flagOption(options, 'allowPrint', true);
  const allowCopy = flagOption(options, 'allowCopy', true);
  const allowModify = flagOption(options, 'allowModify', true);
  // Validation testée dans shared.test.ts (mot de passe vide, tiret initial,
  // restrictions sans mot de passe propriétaire distinct).
  const args = buildEncryptArgs({ userPassword: password, ownerPassword, allowPrint, allowCopy, allowModify });
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  onProgress(50, 'Chiffrement AES-256 standard…');
  let out: Uint8Array;
  try {
    out = await runQpdf(bytes, args);
  } catch (error) {
    throw qpdfFailure(error, bytes, 'Ce PDF est déjà protégé : déverrouillez-le d\'abord avec l\'outil « Déverrouiller PDF », puis protégez-le de nouveau.');
  }
  // Jamais de fichier présenté comme protégé s'il ne l'est pas.
  if (!looksEncrypted(out)) throw new Error('Le chiffrement n\'a pas pu être appliqué à ce document.');
  onProgress(100, 'Terminé !');
  const restrictions = [!allowPrint && 'impression', !allowCopy && 'copie du texte', !allowModify && 'modification'].filter(Boolean);
  const strength = passwordStrength(password);
  return {
    files: [{ blob: pdfBlob(out), filename: outputName(files[0], 'protégé') }],
    message: 'PDF chiffré en AES-256 : il s\'ouvre dans tout lecteur PDF avec le mot de passe. Conservez-le, il ne peut pas être retrouvé.'
      + (restrictions.length ? ` Restrictions demandées : ${restrictions.join(', ')} — leur respect dépend du lecteur PDF, ce n'est pas une protection forte.` : '')
      + (strength.level === 'faible' ? ` ${strength.label}` : ''),
  };
};

// ==================== DÉVERROUILLAGE STANDARD (DÉVERROUILLER) ====================
export const unlockPdfReal: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Lecture du fichier…');
  const password = String(options?.password ?? '');
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  // Rétro-compatibilité : ancien format propriétaire .enc (déchiffrement Web Crypto)
  const magic = new TextDecoder().decode(bytes.slice(0, 14));
  if (magic === 'DOCUSUR_ENC_V1') {
    return unlockLegacyEnc(bytes, password, files[0].name, onProgress);
  }
  const wasEncrypted = looksEncrypted(bytes);
  onProgress(50, 'Retrait du chiffrement / des restrictions…');
  const args = password
    ? ['--decrypt', '--password=' + password, '--', 'in.pdf', 'out.pdf']
    : ['--decrypt', '--', 'in.pdf', 'out.pdf'];
  let out: Uint8Array;
  try {
    out = await runQpdf(bytes, args);
  } catch (error) {
    throw qpdfFailure(error, bytes, password
      ? 'Mot de passe incorrect : le PDF n\'a pas pu être déverrouillé.'
      : 'Ce PDF demande un mot de passe pour être ouvert : saisissez-le.');
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(out), filename: outputName(files[0], 'déverrouillé') }],
    message: wasEncrypted
      ? 'Chiffrement et restrictions retirés : le PDF s\'ouvre désormais sans mot de passe.'
      : 'Aucune protection détectée dans ce PDF : il est rendu réécrit, sans changement de contenu.',
  };
};

// ==================== PDF → POWERPOINT (vrai .pptx) ====================
export const pdfToPptxReal: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  const count = await withPdfJsDoc(files[0], async (doc) => {
    // La diapositive prend les proportions de la première page (une page A4
    // portrait n'est plus rétrécie dans une diapositive 4:3).
    const first = (await doc.getPage(1)).getViewport({ scale: 1 });
    const slideW = 10;
    const slideH = Math.min(20, Math.max(4, (slideW * first.height) / first.width));
    pptx.defineLayout({ name: 'PDF', width: slideW, height: slideH });
    pptx.layout = 'PDF';
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 80, `Diapositive ${i + 1}/${doc.numPages}…`);
      const rendered = await renderPdfPage(await doc.getPage(i + 1), 2);
      // pptxgenjs attend une URL de données.
      const dataUrl = rendered.canvas.toDataURL('image/jpeg', 0.9);
      const ratio = rendered.canvas.width / rendered.canvas.height;
      releaseCanvas(rendered.canvas);
      let w = slideW, h = slideW / ratio;
      if (h > slideH) { h = slideH; w = slideH * ratio; }
      pptx.addSlide().addImage({ data: dataUrl, x: (slideW - w) / 2, y: (slideH - h) / 2, w, h });
      await yieldToEventLoop();
    }
    return doc.numPages;
  });
  onProgress(92, 'Génération du fichier PowerPoint…');
  const blob = await pptx.write({ outputType: 'blob' }) as Blob;
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], '', 'pptx') }],
    message: `Fichier PowerPoint de ${count} diapositive(s). Chaque page y est une image : le texte n'est pas modifiable dans PowerPoint.`,
  };
};

// ==================== PDF → WORD (vrai .docx) ====================
export const pdfToWordReal: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Extraction du texte…');
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const paragraphs: InstanceType<typeof Paragraph>[] = [];
  let textLines = 0;
  await withPdfJsDoc(files[0], async (doc) => {
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(10 + (i / doc.numPages) * 70, `Page ${i + 1}/${doc.numPages}…`);
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      // Regroupe les items par position Y pour reconstituer les lignes
      const lines: Record<number, { x: number; str: string; h: number }[]> = {};
      for (const item of content.items as { str: string; transform: number[]; height: number }[]) {
        if (!item.str) continue;
        const y = Math.round(item.transform[5]);
        (lines[y] ||= []).push({ x: item.transform[4], str: item.str, h: item.height || 11 });
      }
      const ys = Object.keys(lines).map(Number).sort((a, b) => b - a);
      for (const y of ys) {
        const parts = lines[y].sort((a, b) => a.x - b.x);
        // Le texte vient du PDF : les caractères interdits en XML sont retirés
        // (la bibliothèque docx échappe elle-même & < >).
        const text = xmlSafeText(parts.map((p) => p.str).join('')).trim();
        if (!text) continue;
        const size = Math.min(72, Math.round(parts[0].h || 11));
        paragraphs.push(new Paragraph({
          children: [new TextRun({ text, bold: size >= 16, size: Math.max(18, size * 2) })],
        }));
        textLines++;
      }
      if (i < doc.numPages - 1) paragraphs.push(new Paragraph({ text: '', pageBreakBefore: true }));
      page.cleanup();
      await pauseEvery(i);
    }
  });
  if (textLines === 0) {
    throw new Error("Aucun texte trouvé : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.");
  }
  onProgress(85, 'Génération du document Word…');
  const document = new Document({ sections: [{ children: paragraphs }] });
  const blob = await Packer.toBlob(document);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: outputName(files[0], '', 'docx') }],
    message: `Texte du PDF placé dans un document Word modifiable (${textLines} lignes). La mise en page, les colonnes, les tableaux et les images ne sont pas reproduits.`,
  };
};

// ==================== OCR toutes pages + PDF cherchable ====================
export const ocrSearchable: ProcessorFn = async (files, onProgress, options) => {
  onProgress(3, 'Chargement du moteur OCR (auto-hébergé)…');
  const Tesseract = await import('tesseract.js');
  const { PDFDocument } = await loadPdfLib();
  const file = files[0];

  let fullText = '';
  const pagePdfs: Uint8Array[] = [];
  let recognised = 0;

  // Reconnaissance d'une image, fournie en Blob : plus d'URL d'objet à révoquer,
  // ni de page conservée en mémoire sous forme d'URL de données.
  const run = async (recognise: (image: Blob) => Promise<void>): Promise<void> => {
    if (!isPdfFile(file)) {
      onProgress(25, 'Reconnaissance de l\'image…');
      await recognise(file);
      return;
    }
    await withPdfJsDoc(file, async (doc) => {
      const selected = [...new Set(resolvePageSelection(textOption(options, 'pages'), doc.numPages, true))].sort((a, b) => a - b);
      for (let k = 0; k < selected.length; k++) {
        onProgress(25 + (k / selected.length) * 65, `Reconnaissance page ${selected[k] + 1} (${k + 1}/${selected.length})…`);
        // Les pages sont rendues une à une, au lieu d'être toutes préparées d'avance.
        const rendered = await renderPdfPage(await doc.getPage(selected[k] + 1), 2);
        const image = await canvasToBlob(rendered.canvas, 'image/png');
        releaseCanvas(rendered.canvas);
        await recognise(image);
        await yieldToEventLoop();
      }
    });
  };

  onProgress(15, 'Initialisation du moteur (langues locales)…');
  const worker = await Tesseract.createWorker('fra+eng', 1, {
    workerPath: '/tess/worker.min.js',
    corePath: '/tess',
    langPath: '/tessdata',
    // L'APK Android décompresse les .gz à la construction : les données y
    // sont servies sous « fra.traineddata ».
    gzip: !isNativeApp(),
    // Worker lancé depuis son fichier, pas depuis un blob : les extensions de
    // navigateur refusent qu'un worker « blob » charge leurs fichiers.
    workerBlobURL: false,
  });
  // Le moteur est arrêté même si une page échoue : sinon le worker (plusieurs
  // dizaines de Mo) restait en mémoire.
  try {
    await run(async (image) => {
      const { data } = await worker.recognize(image, {}, { text: true, pdf: true });
      fullText += (data.text || '') + '\n\n';
      if (data.pdf) pagePdfs.push(new Uint8Array(data.pdf));
      recognised++;
    });
  } finally {
    await worker.terminate();
  }

  onProgress(92, 'Assemblage du PDF cherchable…');
  const merged = await PDFDocument.create();
  let unreadable = 0;
  for (const p of pagePdfs) {
    try {
      const single = await PDFDocument.load(p);
      const copied = await merged.copyPages(single, single.getPageIndices());
      copied.forEach((pg) => merged.addPage(pg));
    } catch { unreadable++; }
  }
  if (merged.getPageCount() === 0) throw new Error('La reconnaissance n\'a produit aucune page exploitable.');
  const searchablePdf = await merged.save();
  const textBlob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
  const characters = fullText.replace(/\s/g, '').length;
  onProgress(100, 'Terminé !');
  return {
    files: [
      { blob: pdfBlob(searchablePdf), filename: outputName(file, 'cherchable') },
      { blob: textBlob, filename: outputName(file, 'ocr', 'txt') },
    ],
    message: `${recognised} page(s) analysée(s), ${characters.toLocaleString('fr-FR')} caractères reconnus (français et anglais). `
      + (characters === 0 ? 'Aucun texte n\'a été reconnu : vérifiez la netteté du document. ' : 'La reconnaissance peut comporter des erreurs : relisez le texte. ')
      + (unreadable ? `${unreadable} page(s) n'ont pas pu être assemblée(s).` : ''),
  };
};

async function unlockLegacyEnc(bytes: Uint8Array, password: string, sourceName: string, onProgress: (p: number, s?: string) => void): Promise<ProcessedResult> {
  if (!password) throw new Error('Veuillez saisir le mot de passe.');
  onProgress(30, 'Déchiffrement de l\'ancien format DocuSûr…');
  const salt = bytes.slice(16, 32);
  const iv = bytes.slice(32, 44);
  const encData = bytes.slice(44);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
  );
  try {
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encData);
    onProgress(100, 'Terminé !');
    // « contrat.pdf.enc » → « contrat_déchiffré.pdf »
    const original = baseName(sourceName.replace(/\.enc$/i, ''));
    return {
      files: [{ blob: pdfBlob(new Uint8Array(decrypted)), filename: `${original}_déchiffré.pdf` }],
      message: 'Ancien fichier .enc déchiffré avec succès.',
    };
  } catch {
    throw new Error('Mot de passe incorrect ou fichier corrompu.');
  }
}
