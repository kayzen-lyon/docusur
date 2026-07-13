// Nouveaux outils (plan D). Majoritairement pdf-lib / pdf.js / petites libs OSS.
import type { ProcessorFn, ProcessedResult } from './types';

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as unknown as ArrayBuffer], { type: 'application/pdf' });
const loadPdfLib = () => import('pdf-lib');
const loadPdfJs = async () => {
  const pdfjsLib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib;
};

function parsePageRanges(spec: string, total: number): number[] {
  // "1,3,5-9,12" → indices 0-based, bornés à [0,total)
  const out: number[] = [];
  for (const part of spec.split(',').map(s => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = parseInt(m[1]), b = parseInt(m[2]);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= total) out.push(i - 1);
    } else {
      const n = parseInt(part);
      if (!isNaN(n) && n >= 1 && n <= total) out.push(n - 1);
    }
  }
  return out;
}

// ============ ORGANISATION ============

export const extractPages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const idx = parsePageRanges((options?.pages as string) || '', src.getPageCount());
  if (!idx.length) throw new Error('Indiquez les pages à extraire (ex. « 1, 3, 5-9 »).');
  onProgress(50, 'Extraction…');
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, idx);
  pages.forEach(p => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: 'pages_extraites.pdf' }], message: `${idx.length} page(s) extraite(s).` };
};

export const removePages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const total = src.getPageCount();
  const toRemove = new Set(parsePageRanges((options?.pages as string) || '', total));
  if (!toRemove.size) throw new Error('Indiquez les pages à supprimer (ex. « 2, 5-6 »).');
  const keep = Array.from({ length: total }, (_, i) => i).filter(i => !toRemove.has(i));
  if (!keep.length) throw new Error('Impossible de supprimer toutes les pages.');
  onProgress(50, 'Suppression…');
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, keep);
  pages.forEach(p => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: 'pages_supprimées.pdf' }], message: `${toRemove.size} page(s) supprimée(s).` };
};

export const reversePages: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const total = src.getPageCount();
  const order = Array.from({ length: total }, (_, i) => total - 1 - i);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, order);
  pages.forEach(p => out.addPage(p));
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: 'ordre_inversé.pdf' }] };
};

export const interleavePages: ProcessorFn = async (files, onProgress) => {
  // Entrelace 2 PDF : recto (fichier 1) + verso (fichier 2, souvent scanné à l'envers)
  onProgress(10, 'Chargement des deux fichiers…');
  const { PDFDocument } = await loadPdfLib();
  const a = await PDFDocument.load(await files[0].arrayBuffer());
  const b = await PDFDocument.load(await files[1].arrayBuffer());
  const out = await PDFDocument.create();
  const na = a.getPageCount(), nb = b.getPageCount();
  const pagesA = await out.copyPages(a, a.getPageIndices());
  const pagesB = await out.copyPages(b, b.getPageIndices().reverse()); // verso souvent inversé
  const max = Math.max(na, nb);
  for (let i = 0; i < max; i++) {
    if (i < na) out.addPage(pagesA[i]);
    if (i < nb) out.addPage(pagesB[i]);
    onProgress(20 + (i / max) * 70);
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: 'entrelacé.pdf' }], message: 'Recto/verso fusionnés (le verso est pris dans l\'ordre inversé, cas classique du scan simple face).' };
};

export const nUpPages: ProcessorFn = async (files, onProgress, options) => {
  // Place N pages par feuille (2, 4)
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const per = Number(options?.per || 2);
  const cols = per === 4 ? 2 : 2;
  const rows = per === 4 ? 2 : 1;
  const total = src.getPageCount();
  const out = await PDFDocument.create();
  const A4 = per === 2 ? [842, 595] : [595, 842]; // 2-up paysage, 4-up portrait
  for (let i = 0; i < total; i += per) {
    onProgress(20 + (i / total) * 70, `Feuille ${Math.floor(i / per) + 1}…`);
    const sheet = out.addPage([A4[0], A4[1]]);
    const cellW = A4[0] / cols, cellH = A4[1] / rows;
    for (let j = 0; j < per && i + j < total; j++) {
      const embedded = await out.embedPage(src.getPage(i + j));
      const c = j % cols, r = Math.floor(j / cols);
      const scale = Math.min(cellW / embedded.width, cellH / embedded.height) * 0.95;
      const w = embedded.width * scale, h = embedded.height * scale;
      sheet.drawPage(embedded, {
        x: c * cellW + (cellW - w) / 2,
        y: A4[1] - (r + 1) * cellH + (cellH - h) / 2,
        xScale: scale, yScale: scale,
      });
    }
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: `${per}-up.pdf` }], message: `${per} pages par feuille — idéal pour l'impression.` };
};

export const resizePages: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const src = await PDFDocument.load(await files[0].arrayBuffer());
  const fmt = (options?.format as string) || 'a4';
  const sizes: Record<string, [number, number]> = { a4: [595, 842], letter: [612, 792], a3: [842, 1191], a5: [420, 595] };
  const [tw, th] = sizes[fmt] || sizes.a4;
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  for (let i = 0; i < total; i++) {
    onProgress(20 + (i / total) * 70);
    const embedded = await out.embedPage(src.getPage(i));
    const page = out.addPage([tw, th]);
    const scale = Math.min(tw / embedded.width, th / embedded.height);
    const w = embedded.width * scale, h = embedded.height * scale;
    page.drawPage(embedded, { x: (tw - w) / 2, y: (th - h) / 2, xScale: scale, yScale: scale });
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: `redimensionné_${fmt}.pdf` }], message: `Toutes les pages au format ${fmt.toUpperCase()}.` };
};

// ============ CONVERSION ============

export const pdfToText: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Extraction du texte…');
  const pdfjsLib = await loadPdfJs();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  let text = '';
  for (let i = 0; i < doc.numPages; i++) {
    onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}/${doc.numPages}…`);
    const content = await (await doc.getPage(i + 1)).getTextContent();
    text += (content.items as { str: string }[]).map(it => it.str).join(' ') + '\n\n';
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), filename: files[0].name.replace(/\.pdf$/i, '') + '.txt' }], message: `${text.length.toLocaleString('fr-FR')} caractères extraits.` };
};

export const textToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Lecture…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const text = await files[0].text();
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const size = 11, margin = 50, lh = size * 1.5;
  let page = out.addPage([595, 842]);
  let y = 842 - margin;
  const maxWidth = 595 - 2 * margin;
  onProgress(40, 'Mise en page…');
  for (const rawLine of text.split('\n')) {
    const words = rawLine.split(' ');
    let line = '';
    const flush = () => {
      if (y < margin) { page = out.addPage([595, 842]); y = 842 - margin; }
      page.drawText(line, { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.1) });
      y -= lh;
    };
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(test, size) > maxWidth && line) { flush(); line = word; }
      else line = test;
    }
    flush();
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.[^.]+$/, '') + '.pdf' }] };
};

export const markdownToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Conversion Markdown…');
  const { marked } = await import('marked');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const md = await files[0].text();
  const tokens = marked.lexer(md);
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const margin = 50;
  let page = out.addPage([595, 842]);
  let y = 842 - margin;
  const write = (txt: string, size: number, f: typeof font, gap = 1.4) => {
    const maxWidth = 595 - 2 * margin;
    for (const rawLine of txt.split('\n')) {
      let line = '';
      const flush = () => {
        if (y < margin) { page = out.addPage([595, 842]); y = 842 - margin; }
        page.drawText(line, { x: margin, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });
        y -= size * gap;
      };
      for (const word of rawLine.split(' ')) {
        const test = line ? line + ' ' + word : word;
        if (f.widthOfTextAtSize(test, size) > maxWidth && line) { flush(); line = word; } else line = test;
      }
      flush();
    }
  };
  onProgress(40, 'Mise en page…');
  for (const t of tokens as { type: string; text?: string; depth?: number }[]) {
    if (t.type === 'heading') { y -= 6; write(t.text || '', t.depth === 1 ? 22 : t.depth === 2 ? 17 : 14, bold); y -= 4; }
    else if (t.type === 'paragraph' || t.type === 'text') { write(t.text || '', 11, font); y -= 6; }
    else if (t.type === 'list') { write(t.text || '', 11, font); y -= 6; }
    else if (t.type === 'code') { write(t.text || '', 10, font); y -= 6; }
    else if (t.type === 'space') { y -= 8; }
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.(md|markdown|txt)$/i, '') + '.pdf' }], message: 'Markdown converti en PDF.' };
};

export const csvToPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Lecture du CSV…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const raw = await files[0].text();
  const rows = raw.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(/[,;\t]/));
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  let page = out.addPage([842, 595]);
  let y = 595 - 40;
  const cols = Math.min(rows[0]?.length || 1, 8);
  const cw = (842 - 80) / cols;
  onProgress(40, 'Génération du tableau…');
  rows.forEach((row, r) => {
    if (y < 40) { page = out.addPage([842, 595]); y = 595 - 40; }
    for (let c = 0; c < cols; c++) {
      page.drawText(String(row[c] ?? '').substring(0, 22), { x: 40 + c * cw, y, size: 9, font: r === 0 ? bold : font, color: rgb(0.1, 0.1, 0.1) });
    }
    y -= 16;
  });
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.csv$/i, '') + '.pdf' }], message: `${rows.length} lignes converties.` };
};

// ============ ÉDITION ============

export const flattenForm: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Chargement…');
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.load(await files[0].arrayBuffer());
  onProgress(60, 'Aplatissement des champs…');
  try { doc.getForm().flatten(); } catch { /* pas de formulaire */ }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await doc.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_aplati.pdf' }], message: 'Champs de formulaire verrouillés (non modifiables).' };
};

export const grayscalePdf: ProcessorFn = async (files, onProgress) => {
  // Rendu niveaux de gris via pdf.js + reconstruction pdf-lib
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
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let p = 0; p < d.length; p += 4) {
      const g = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
      d[p] = d[p + 1] = d[p + 2] = g;
    }
    ctx.putImageData(img, 0, 0);
    const jpg = await (await fetch(canvas.toDataURL('image/jpeg', 0.85))).arrayBuffer();
    const embedded = await out.embedJpg(jpg);
    const w = viewport.width / 2, h = viewport.height / 2;
    out.addPage([w, h]).drawImage(embedded, { x: 0, y: 0, width: w, height: h });
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_gris.pdf' }], message: 'Document converti en niveaux de gris (économie d\'encre).' };
};

export const addHeaderFooter: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await PDFDocument.load(await files[0].arrayBuffer());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const header = (options?.header as string) || '';
  const footer = (options?.footer as string) || '';
  onProgress(50, 'Application…');
  doc.getPages().forEach(page => {
    const { width, height } = page.getSize();
    if (header) page.drawText(header, { x: 40, y: height - 30, size: 9, font, color: rgb(0.4, 0.4, 0.4) });
    if (footer) page.drawText(footer, { x: 40, y: 20, size: 9, font, color: rgb(0.4, 0.4, 0.4) });
  });
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await doc.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_entête.pdf' }] };
};

export const stampPdf: ProcessorFn = async (files, onProgress, options) => {
  onProgress(10, 'Chargement…');
  const { PDFDocument, StandardFonts, rgb, degrees } = await loadPdfLib();
  const doc = await PDFDocument.load(await files[0].arrayBuffer());
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = (options?.text as string) || 'APPROUVÉ';
  const preset = (options?.preset as string) || 'custom';
  const label = preset !== 'custom' ? preset : text;
  const color = /REJET|REFUS|CONFIDENTIEL/i.test(label) ? rgb(0.8, 0.1, 0.1) : rgb(0.1, 0.5, 0.2);
  onProgress(50, 'Application du tampon…');
  doc.getPages().forEach(page => {
    const { width, height } = page.getSize();
    const size = 42;
    const w = font.widthOfTextAtSize(label, size);
    page.drawText(label, { x: width / 2 - w / 2, y: height / 2, size, font, color, opacity: 0.55, rotate: degrees(20) });
  });
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await doc.save()), filename: files[0].name.replace(/\.pdf$/i, '') + '_tamponné.pdf' }] };
};

// ============ EXTRACTION & INSPECTION ============

export const extractLinks: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Analyse…');
  const pdfjsLib = await loadPdfJs();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  const links: string[] = [];
  for (let i = 0; i < doc.numPages; i++) {
    onProgress(10 + (i / doc.numPages) * 80, `Page ${i + 1}…`);
    const annots = await (await doc.getPage(i + 1)).getAnnotations();
    for (const a of annots as { url?: string; unsafeUrl?: string }[]) {
      const url = a.url || a.unsafeUrl;
      if (url) links.push(`Page ${i + 1}: ${url}`);
    }
  }
  const uniq = Array.from(new Set(links));
  const report = uniq.length ? uniq.join('\n') : 'Aucun lien hypertexte trouvé.';
  onProgress(100, 'Terminé !');
  return { files: [{ blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), filename: 'liens.txt' }], message: `${uniq.length} lien(s) trouvé(s).` };
};

export const pdfInfo: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Analyse…');
  const { PDFDocument } = await loadPdfLib();
  const bytes = await files[0].arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const info: Record<string, string | number> = {
    'Fichier': files[0].name,
    'Taille': (bytes.byteLength / 1024).toFixed(1) + ' Ko',
    'Pages': doc.getPageCount(),
    'Titre': doc.getTitle() || '—',
    'Auteur': doc.getAuthor() || '—',
    'Créé avec': doc.getCreator() || '—',
    'Producteur': doc.getProducer() || '—',
  };
  const { width, height } = doc.getPage(0).getSize();
  info['Dimensions page 1'] = `${Math.round(width)} × ${Math.round(height)} pt`;
  onProgress(100, 'Terminé !');
  const report = Object.entries(info).map(([k, v]) => `${k} : ${v}`).join('\n');
  return { files: [{ blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), filename: 'informations.txt' }], message: `${info['Pages']} pages · ${info['Taille']}` };
};

export const hashFile: ProcessorFn = async (files, onProgress) => {
  onProgress(30, 'Calcul de l\'empreinte SHA-256…');
  const buf = await files[0].arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  const hex = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  onProgress(100, 'Terminé !');
  const cert = `CERTIFICAT D'INTÉGRITÉ DocuSûr\n\nFichier : ${files[0].name}\nTaille : ${files[0].size} octets\nAlgorithme : SHA-256\n\nEmpreinte :\n${hex}\n\nConservez cette empreinte : elle prouve que le fichier n'a pas été modifié.`;
  return { files: [{ blob: new Blob([cert], { type: 'text/plain;charset=utf-8' }), filename: 'empreinte_sha256.txt' }], message: hex.slice(0, 32) + '…' };
};

// ============ UTILITAIRES ============

export const qrGenerate: ProcessorFn = async (_files, onProgress, options) => {
  onProgress(30, 'Génération du QR code…');
  const QRCode = (await import('qrcode')).default;
  const text = (options?.text as string) || 'https://docusur.vercel.app';
  const dataUrl = await QRCode.toDataURL(text, { width: 800, margin: 2, errorCorrectionLevel: 'H' });
  const blob = await (await fetch(dataUrl)).blob();
  onProgress(100, 'Terminé !');
  return { files: [{ blob, filename: 'qrcode.png', preview: dataUrl }], message: 'QR code généré (PNG haute résolution).' };
};

export const generateTestPdf: ProcessorFn = async (_files, onProgress, options) => {
  onProgress(20, 'Génération…');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const n = Math.max(1, Math.min(500, Number(options?.pages || 5)));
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
  }
  onProgress(100, 'Terminé !');
  return { files: [{ blob: pdfBlob(await out.save()), filename: `test_${n}_pages.pdf` }], message: `PDF de test de ${n} page(s).` };
};

export const detectLanguage: ProcessorFn = async (files, onProgress) => {
  onProgress(20, 'Extraction du texte…');
  const pdfjsLib = await loadPdfJs();
  const { franc } = await import('franc-min');
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  let text = '';
  for (let i = 0; i < Math.min(doc.numPages, 5); i++) {
    const content = await (await doc.getPage(i + 1)).getTextContent();
    text += (content.items as { str: string }[]).map(it => it.str).join(' ') + ' ';
  }
  onProgress(80, 'Détection…');
  const code = franc(text);
  const names: Record<string, string> = { fra: 'Français', eng: 'Anglais', spa: 'Espagnol', deu: 'Allemand', ita: 'Italien', por: 'Portugais', nld: 'Néerlandais', und: 'Indéterminée' };
  onProgress(100, 'Terminé !');
  const lang = names[code] || code;
  return { files: [{ blob: new Blob([`Langue détectée : ${lang} (${code})`], { type: 'text/plain;charset=utf-8' }), filename: 'langue.txt' }], message: `Langue principale : ${lang}.` };
};

export const anonymizeRgpd: ProcessorFn = async (files, onProgress) => {
  // Redaction réelle des motifs sensibles (email, téléphone, IBAN, n° sécu FR)
  onProgress(5, 'Chargement du moteur…');
  const { openPdf, savePdf } = await import('./mupdf-engine');
  const doc = await openPdf(new Uint8Array(await files[0].arrayBuffer())) as unknown as {
    countPages(): number;
    loadPage(i: number): { search(s: string, n: number): number[][][]; createAnnotation(t: string): { setQuadPoints(q: number[][]): void }; applyRedactions(b: boolean, m: number): void; getText?(): string };
    saveToBuffer(o: string): { asUint8Array(): Uint8Array };
  };
  const patterns = [
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,          // email
    /(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}/g,                        // téléphone FR
    /[A-Z]{2}\d{2}(?:[ ]?\d{4}){2,5}(?:[ ]?\d{1,3})?/g,          // IBAN
    /\b[12]\d{2}(?:0[1-9]|1[0-2])\d{2}\d{3}\d{3}(?:\d{2})?\b/g,  // n° sécu FR
  ];
  // On extrait le texte via pdf.js pour trouver les valeurs, puis on les caviarde via mupdf.search
  const pdfjsLib = await loadPdfJs();
  const jsDoc = await pdfjsLib.getDocument({ data: new Uint8Array(await files[0].arrayBuffer()) }).promise;
  const found = new Set<string>();
  for (let i = 0; i < jsDoc.numPages; i++) {
    const content = await (await jsDoc.getPage(i + 1)).getTextContent();
    const text = (content.items as { str: string }[]).map(it => it.str).join(' ');
    for (const re of patterns) for (const m of text.match(re) || []) found.add(m.trim());
  }
  onProgress(30, `Caviardage de ${found.size} donnée(s) personnelle(s)…`);
  let hits = 0;
  const pageCount = doc.countPages();
  for (let i = 0; i < pageCount; i++) {
    onProgress(30 + (i / pageCount) * 60, `Page ${i + 1}/${pageCount}…`);
    const page = doc.loadPage(i);
    for (const term of found) {
      for (const hitQuads of page.search(term, 200)) {
        if (!hitQuads.length) continue;
        const annot = page.createAnnotation('Redact');
        annot.setQuadPoints(hitQuads);
        hits++;
      }
    }
    page.applyRedactions(true, 1);
  }
  onProgress(95, 'Sauvegarde…');
  const result = doc.saveToBuffer('garbage=compact').asUint8Array();
  void savePdf; void openPdf;
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(result), filename: files[0].name.replace(/\.pdf$/i, '') + '_anonymisé.pdf' }],
    message: hits > 0
      ? `${hits} donnée(s) personnelle(s) définitivement caviardée(s) (emails, téléphones, IBAN, n° de sécurité sociale).`
      : 'Aucune donnée personnelle reconnue automatiquement dans ce document.',
  };
};
