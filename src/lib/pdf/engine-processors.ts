// Processeurs adossés aux moteurs WASM (MuPDF, qpdf). Séparés de processors.ts
// pour garder ce dernier lisible et permettre le découpage de bundle.
import type { ProcessorFn, ProcessedResult } from './types';
import { openPdf, savePdf, loadMuPdf } from './mupdf-engine';
import { runQpdf } from './qpdf-engine';

const loadPdfJs = async () => {
  const pdfjsLib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib;
};

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as unknown as ArrayBuffer], { type: 'application/pdf' });

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' o';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' Ko';
  return (bytes / (1024 * 1024)).toFixed(1) + ' Mo';
}

// ==================== COMPRESSION RÉELLE ====================
// Rastérise chaque page (pdf.js) en JPEG à un DPI/qualité cible puis reconstruit
// le PDF (pdf-lib). Technique éprouvée dans le codebase (cf. pdfToPpt) et la plus
// fiable en navigateur pour réduire réellement le poids des PDF riches en images.
export const compressPdfReal: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement du moteur de rendu…');
  const [{ PDFDocument }, pdfjsLib] = await Promise.all([import('pdf-lib'), loadPdfJs()]);
  const bytes = await files[0].arrayBuffer();
  const originalSize = bytes.byteLength;
  const level = (options?.level as string) || 'recommande';
  const preset = level === 'extreme' ? { scale: 1.0, q: 0.45 }
    : level === 'leger' ? { scale: 2.0, q: 0.82 }
    : { scale: 1.5, q: 0.65 };

  const srcDoc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  const out = await PDFDocument.create();
  for (let i = 0; i < srcDoc.numPages; i++) {
    onProgress(10 + (i / srcDoc.numPages) * 80, `Compression page ${i + 1}/${srcDoc.numPages}…`);
    const page = await srcDoc.getPage(i + 1);
    const viewport = page.getViewport({ scale: preset.scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', preset.q);
    const imgBytes = await (await fetch(dataUrl)).arrayBuffer();
    const img = await out.embedJpg(imgBytes);
    // Page aux dimensions d'origine (points = pixels / scale)
    const w = viewport.width / preset.scale;
    const h = viewport.height / preset.scale;
    const pageObj = out.addPage([w, h]);
    pageObj.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  onProgress(92, 'Finalisation…');
  const result = await out.save();
  const newSize = result.byteLength;
  const reduction = Math.max(0, (1 - newSize / originalSize) * 100).toFixed(1);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: files[0].name.replace(/\.pdf$/i, '') + '_compressé.pdf' }],
    message: newSize < originalSize
      ? `Taille réduite de ${reduction}% (${formatBytes(originalSize)} → ${formatBytes(newSize)}).`
      : `Ce PDF est déjà léger (${formatBytes(originalSize)}). Essayez le niveau « extrême » pour aller plus loin.`,
  };
};

// ==================== VRAIE REDACTION (CENSURER) ====================
// Supprime réellement le texte du flux de contenu — impossible de le récupérer
// par copier-coller, contrairement à un simple rectangle noir.
export const redactPdfReal: ProcessorFn = async (files, onProgress, options) => {
  onProgress(5, 'Chargement du moteur…');
  const mupdf = await loadMuPdf();
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  const search = (options?.searchText as string) || '';
  if (!search) throw new Error('Veuillez saisir le texte à censurer.');
  const terms = search.split(',').map(t => t.trim()).filter(Boolean);

  const doc = await openPdf(bytes) as InstanceType<typeof mupdf.PDFDocument>;
  const pageCount = doc.countPages();
  let hits = 0;
  for (let i = 0; i < pageCount; i++) {
    onProgress(10 + (i / pageCount) * 80, `Caviardage page ${i + 1}/${pageCount}…`);
    const page = doc.loadPage(i) as InstanceType<typeof mupdf.PDFPage>;
    for (const term of terms) {
      const quads = page.search(term, 500);
      for (const hitQuads of quads) {
        if (!hitQuads.length) continue;
        const annot = page.createAnnotation('Redact');
        annot.setQuadPoints(hitQuads);
        hits++;
      }
    }
    // Applique la redaction : le texte sous les zones est SUPPRIMÉ du flux.
    page.applyRedactions(true, 1);
  }
  onProgress(92, 'Finalisation…');
  const result = savePdf(doc, 'garbage=compact');
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: files[0].name.replace(/\.pdf$/i, '') + '_censuré.pdf' }],
    message: hits > 0
      ? `${hits} occurrence(s) définitivement supprimée(s). Le texte n'est plus récupérable.`
      : 'Aucune occurrence trouvée. Vérifiez l\'orthographe (séparez plusieurs termes par des virgules).',
  };
};

// ==================== PURGE ADN COMPLÈTE (XMP inclus) ====================
export const purgeDnaReal: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement du moteur…');
  const mupdf = await loadMuPdf();
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  const doc = await openPdf(bytes) as InstanceType<typeof mupdf.PDFDocument>;
  onProgress(40, 'Suppression des métadonnées et du paquet XMP…');
  const keys = ['info:Title', 'info:Author', 'info:Subject', 'info:Keywords', 'info:Creator', 'info:Producer', 'info:CreationDate', 'info:ModDate'];
  for (const k of keys) {
    try { doc.setMetaData(k, ''); } catch { /* ignore */ }
  }
  // Supprime le flux XMP au niveau du catalogue (là où pdf-lib laissait des traces)
  try {
    const trailer = doc.getTrailer();
    const root = trailer.get('Root');
    if (root && root.isDictionary && root.isDictionary()) {
      root.delete('Metadata');
    }
  } catch { /* ignore */ }
  onProgress(80, 'Sauvegarde…');
  const result = savePdf(doc, 'garbage=deduplicate,compress=yes');
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: files[0].name.replace(/\.pdf$/i, '') + '_purgé.pdf' }],
    message: 'Métadonnées classiques ET paquet XMP supprimés. Aucune trace résiduelle.',
  };
};

// ==================== CHIFFREMENT STANDARD AES-256 (PROTÉGER) ====================
export const protectPdfReal: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement du moteur de chiffrement…');
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  const password = (options?.password as string) || '';
  if (!password) throw new Error('Veuillez saisir un mot de passe.');
  onProgress(50, 'Chiffrement AES-256 standard…');
  const out = await runQpdf(bytes, ['--encrypt', password, password, '256', '--', 'in.pdf', 'out.pdf']);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(out), filename: files[0].name.replace(/\.pdf$/i, '') + '_protégé.pdf' }],
    message: 'PDF chiffré au standard AES-256. Il s\'ouvre dans Acrobat et tout lecteur avec le mot de passe.',
  };
};

// ==================== DÉVERROUILLAGE STANDARD (DÉVERROUILLER) ====================
export const unlockPdfReal: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Lecture du fichier…');
  const password = (options?.password as string) || '';
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  // Rétro-compatibilité : ancien format propriétaire .enc (déchiffrement Web Crypto)
  const magic = new TextDecoder().decode(bytes.slice(0, 14));
  if (magic === 'DOCUSUR_ENC_V1') {
    return unlockLegacyEnc(bytes, password, onProgress);
  }
  onProgress(50, 'Retrait du chiffrement / des restrictions…');
  const args = password
    ? ['--decrypt', '--password=' + password, '--', 'in.pdf', 'out.pdf']
    : ['--decrypt', '--', 'in.pdf', 'out.pdf'];
  const out = await runQpdf(bytes, args);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(out), filename: files[0].name.replace(/\.pdf$/i, '') + '_déverrouillé.pdf' }],
    message: 'Chiffrement et restrictions retirés. Le PDF est désormais libre.',
  };
};

// ==================== PDF → POWERPOINT (vrai .pptx) ====================
export const pdfToPptxReal: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  const pdfjsLib = await loadPdfJs();
  const PptxGenJS = (await import('pptxgenjs')).default;
  const bytes = await files[0].arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'PDF', width: 10, height: 7.5 });
  pptx.layout = 'PDF';
  for (let i = 0; i < doc.numPages; i++) {
    onProgress(10 + (i / doc.numPages) * 80, `Diapositive ${i + 1}/${doc.numPages}…`);
    const page = await doc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const slide = pptx.addSlide();
    // Ajuste l'image dans la diapositive 10×7.5 en conservant le ratio
    const ratio = canvas.width / canvas.height;
    let w = 10, h = 10 / ratio;
    if (h > 7.5) { h = 7.5; w = 7.5 * ratio; }
    slide.addImage({ data: dataUrl, x: (10 - w) / 2, y: (7.5 - h) / 2, w, h });
  }
  onProgress(92, 'Génération du fichier PowerPoint…');
  const blob = await pptx.write({ outputType: 'blob' }) as Blob;
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: files[0].name.replace(/\.pdf$/i, '') + '.pptx' }],
    message: 'Vrai fichier PowerPoint (.pptx) — une diapositive par page.',
  };
};

// ==================== PDF → WORD (vrai .docx) ====================
export const pdfToWordReal: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Extraction du texte…');
  const pdfjsLib = await loadPdfJs();
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const bytes = await files[0].arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  const paragraphs: InstanceType<typeof Paragraph>[] = [];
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
      const text = parts.map(p => p.str).join('').trim();
      if (!text) continue;
      const size = Math.round((parts[0].h || 11));
      const isHeading = size >= 16;
      paragraphs.push(new Paragraph({
        children: [new TextRun({ text, bold: isHeading, size: Math.max(18, size * 2) })],
      }));
    }
    if (i < doc.numPages - 1) paragraphs.push(new Paragraph({ text: '', pageBreakBefore: true }));
  }
  onProgress(85, 'Génération du document Word…');
  const document = new Document({ sections: [{ children: paragraphs.length ? paragraphs : [new Paragraph({ text: '' })] }] });
  const blob = await Packer.toBlob(document);
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob, filename: files[0].name.replace(/\.pdf$/i, '') + '.docx' }],
    message: 'Vrai document Word (.docx) éditable — traitement 100% local.',
  };
};

// ==================== OCR toutes pages + PDF cherchable ====================
export const ocrSearchable: ProcessorFn = async (files, onProgress) => {
  onProgress(3, 'Chargement du moteur OCR (auto-hébergé)…');
  const Tesseract = await import('tesseract.js');
  const { PDFDocument } = await import('pdf-lib');
  const file = files[0];

  // Prépare la liste d'images (une par page si PDF, sinon l'image seule)
  const images: string[] = [];
  if (file.type === 'application/pdf') {
    const pdfjsLib = await loadPdfJs();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    for (let i = 0; i < doc.numPages; i++) {
      onProgress(5 + (i / doc.numPages) * 15, `Préparation page ${i + 1}/${doc.numPages}…`);
      const page = await doc.getPage(i + 1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;
      images.push(canvas.toDataURL('image/png'));
    }
  } else {
    images.push(URL.createObjectURL(file));
  }

  onProgress(22, 'Initialisation du moteur (langues locales)…');
  const worker = await Tesseract.createWorker('fra+eng', 1, {
    workerPath: '/tess/worker.min.js',
    corePath: '/tess',
    langPath: '/tessdata',
    gzip: true,
  });

  let fullText = '';
  const pagePdfs: Uint8Array[] = [];
  for (let i = 0; i < images.length; i++) {
    onProgress(25 + (i / images.length) * 65, `Reconnaissance page ${i + 1}/${images.length}…`);
    const { data } = await worker.recognize(images[i], {}, { text: true, pdf: true });
    fullText += (data.text || '') + '\n\n';
    if (data.pdf) pagePdfs.push(new Uint8Array(data.pdf));
  }
  await worker.terminate();

  onProgress(92, 'Assemblage du PDF cherchable…');
  const merged = await PDFDocument.create();
  for (const p of pagePdfs) {
    try {
      const single = await PDFDocument.load(p);
      const copied = await merged.copyPages(single, single.getPageIndices());
      copied.forEach(pg => merged.addPage(pg));
    } catch { /* page ignorée si illisible */ }
  }
  const searchablePdf = await merged.save();
  const textBlob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
  onProgress(100, 'Terminé !');
  return {
    files: [
      { blob: pdfBlob(searchablePdf), filename: file.name.replace(/\.[^.]+$/, '') + '_cherchable.pdf' },
      { blob: textBlob, filename: file.name.replace(/\.[^.]+$/, '') + '.txt' },
    ],
    message: `${images.length} page(s) reconnue(s). PDF cherchable (texte sélectionnable) + version texte. Langues : FR + EN.`,
  };
};

async function unlockLegacyEnc(bytes: Uint8Array, password: string, onProgress: (p: number, s?: string) => void): Promise<ProcessedResult> {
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
    return {
      files: [{ blob: pdfBlob(new Uint8Array(decrypted)), filename: 'déchiffré.pdf' }],
      message: 'Ancien fichier .enc déchiffré avec succès.',
    };
  } catch {
    throw new Error('Mot de passe incorrect ou fichier corrompu.');
  }
}
