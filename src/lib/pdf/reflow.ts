import type { ProcessorFn } from './types';
import { loadMuPdf, openPdf, savePdf } from './mupdf-engine';
import { numberOption, outputName, pauseEvery, pdfBlob, textOption } from './shared';
import { writeBookmarks, type Bookmark } from './bookmarks';

// Conversions par le texte structuré de MuPDF : PDF → HTML, EPUB ou JSON
// (paragraphes reconstitués, titres devinés par la taille des caractères), et
// EPUB → PDF (mise en page par MuPDF, texte vectoriel sélectionnable).

export type BlockKind = 'h1' | 'h2' | 'h3' | 'p';
export interface TextBlock { kind: BlockKind; text: string }
export interface ReflowPage { number: number; width: number; height: number; blocks: TextBlock[] }

interface StextLine { text: string; font: { size: number; weight: string; name: string } }
interface StextBlock { type: string; lines?: StextLine[] }

/** Joint les lignes d'un bloc ; une césure en fin de ligne recolle le mot. */
function joinLines(lines: string[]): string {
  return lines.reduce((acc, line) => {
    const text = line.trim();
    if (!text) return acc;
    if (!acc) return text;
    if (/[A-Za-zÀ-ÿ]-$/.test(acc) && /^[a-zà-ÿ]/.test(text)) return acc.slice(0, -1) + text;
    return `${acc} ${text}`;
  }, '').replace(/\s+/g, ' ');
}

/** Paragraphes et titres de chaque page, la taille de référence étant la plus fréquente du document. */
export async function extractReflow(bytes: Uint8Array, onPage?: (i: number, n: number) => void | Promise<void>): Promise<{ title: string; pages: ReflowPage[] }> {
  const doc = await openPdf(bytes);
  try {
    const raw: { width: number; height: number; blocks: { text: string; size: number; bold: boolean }[] }[] = [];
    const weight = new Map<number, number>();
    const count = doc.countPages();
    for (let i = 0; i < count; i++) {
      await onPage?.(i, count);
      const page = doc.loadPage(i);
      try {
        const [x0, y0, x1, y1] = page.getBounds();
        const structured = page.toStructuredText('preserve-whitespace');
        const data = JSON.parse(structured.asJSON()) as { blocks: StextBlock[] };
        structured.destroy();
        const blocks = data.blocks.filter((b) => b.type === 'text' && b.lines?.length).map((b) => {
          const lines = b.lines!;
          const size = Math.max(...lines.map((l) => l.font.size));
          const text = joinLines(lines.map((l) => l.text));
          const rounded = Math.round(size * 2) / 2;
          weight.set(rounded, (weight.get(rounded) ?? 0) + text.length);
          return { text, size, bold: lines.every((l) => l.font.weight === 'bold' || /bold|black|heavy/i.test(l.font.name)) };
        }).filter((b) => b.text);
        raw.push({ width: Math.round(x1 - x0), height: Math.round(y1 - y0), blocks });
      } finally {
        page.destroy();
      }
    }
    const body = [...weight.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
    const kindOf = (b: { text: string; size: number; bold: boolean }): BlockKind => {
      if (b.text.length > 200) return 'p';
      if (b.size >= body * 1.6) return 'h1';
      if (b.size >= body * 1.25) return 'h2';
      if (b.bold && b.size >= body && b.text.length <= 120 && !/[.:;,]$/.test(b.text)) return 'h3';
      return 'p';
    };
    const pages = raw.map((page, i) => ({
      number: i + 1, width: page.width, height: page.height,
      blocks: page.blocks.map((b) => ({ kind: kindOf(b), text: b.text })),
    }));
    const title = (doc.getMetaData('info:Title') ?? '').trim();
    return { title, pages };
  } finally {
    doc.destroy();
  }
}

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const blockHtml = (b: TextBlock) => `<${b.kind}>${escapeXml(b.text)}</${b.kind}>`;

const STYLE = 'body{font-family:Georgia,serif;line-height:1.55;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}h1,h2,h3{font-family:system-ui,sans-serif;line-height:1.25}hr{border:0;border-top:1px solid #ccc;margin:2rem 0}.page{color:#888;font-size:.8rem}';

export function toHtml(title: string, pages: ReflowPage[]): string {
  const body = pages.map((page) =>
    `<section id="page-${page.number}" aria-label="Page ${page.number}">\n${page.blocks.map(blockHtml).join('\n')}\n</section>`,
  ).join('\n<hr>\n');
  return `<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeXml(title)}</title>\n<style>${STYLE}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
}

export function toJson(title: string, source: string, pages: ReflowPage[]): string {
  return `${JSON.stringify({ title, source, pages }, null, 2)}\n`;
}

/** Découpe en chapitres à chaque titre de premier niveau (ou toutes les 20 pages à défaut). */
function chapters(pages: ReflowPage[]): { title: string; blocks: TextBlock[] }[] {
  const blocks = pages.flatMap((p) => p.blocks);
  const hasH1 = blocks.some((b) => b.kind === 'h1');
  const out: { title: string; blocks: TextBlock[] }[] = [];
  if (hasH1) {
    for (const b of blocks) {
      if (b.kind === 'h1' || !out.length) out.push({ title: b.kind === 'h1' ? b.text : 'Début', blocks: [] });
      out[out.length - 1].blocks.push(b);
    }
  } else {
    for (let i = 0; i < pages.length; i += 20) {
      const slice = pages.slice(i, i + 20);
      out.push({ title: `Pages ${slice[0].number} à ${slice[slice.length - 1].number}`, blocks: slice.flatMap((p) => p.blocks) });
    }
  }
  return out.filter((c) => c.blocks.length);
}

export async function toEpub(title: string, pages: ReflowPage[], identifier: string): Promise<Uint8Array> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const parts = chapters(pages);
  const xhtml = (heading: string, inner: string) =>
    `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fr" lang="fr">\n<head><meta charset="utf-8"/><title>${escapeXml(heading)}</title><link rel="stylesheet" href="style.css"/></head>\n<body>\n${inner}\n</body>\n</html>\n`;
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n');
  zip.file('OEBPS/style.css', STYLE.replace('max-width:42rem;margin:2rem auto;padding:0 1rem;', ''));
  parts.forEach((part, i) => zip.file(`OEBPS/chapitre-${i + 1}.xhtml`, xhtml(part.title, part.blocks.map(blockHtml).join('\n'))));
  const nav = `<nav epub:type="toc" id="toc"><h1>Sommaire</h1><ol>\n${parts.map((p, i) => `<li><a href="chapitre-${i + 1}.xhtml">${escapeXml(p.title)}</a></li>`).join('\n')}\n</ol></nav>`;
  zip.file('OEBPS/nav.xhtml', xhtml('Sommaire', nav));
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="fr">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${escapeXml(identifier)}</dc:identifier>
<dc:title>${escapeXml(title)}</dc:title>
<dc:language>fr</dc:language>
<meta property="dcterms:modified">${modified}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
${parts.map((_, i) => `<item id="c${i + 1}" href="chapitre-${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine>
${parts.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('\n')}
</spine>
</package>
`);
  return zip.generateAsync({ type: 'uint8array', mimeType: 'application/epub+zip' });
}

const NO_TEXT = "Aucun texte trouvé : ce PDF est probablement numérisé. Passez-le d'abord par l'outil OCR.";

export const pdfToReflow: ProcessorFn = async (files, onProgress, options) => {
  const format = textOption(options, 'format', 'html');
  onProgress(5, 'Chargement du moteur…');
  const extracted = await extractReflow(new Uint8Array(await files[0].arrayBuffer()), async (i, n) => {
    onProgress(10 + (i / n) * 75, `Page ${i + 1}/${n}…`);
    await pauseEvery(i);
  });
  const blocks = extracted.pages.reduce((n, p) => n + p.blocks.length, 0);
  if (!blocks) throw new Error(NO_TEXT);
  const title = extracted.title || files[0].name.replace(/\.pdf$/i, '');
  onProgress(90, 'Écriture…');
  const note = 'Les titres sont devinés d\'après la taille des caractères ; images, tableaux et mise en page ne sont pas repris.';
  if (format === 'epub') {
    const epub = await toEpub(title, extracted.pages, `urn:docusur:${crypto.randomUUID()}`);
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: new Blob([new Uint8Array(epub)], { type: 'application/epub+zip' }), filename: outputName(files[0], '', 'epub') }],
      message: `Livre EPUB de ${extracted.pages.length} page(s) source, texte réagençable. ${note}`,
    };
  }
  if (format === 'json') {
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: new Blob([toJson(title, files[0].name, extracted.pages)], { type: 'application/json;charset=utf-8' }), filename: outputName(files[0], '', 'json') }],
      message: `${blocks} bloc(s) de texte sur ${extracted.pages.length} page(s), avec leur type (titre ou paragraphe).`,
    };
  }
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: new Blob([toHtml(title, extracted.pages)], { type: 'text/html;charset=utf-8' }), filename: outputName(files[0], '', 'html') }],
    message: `Page HTML lisible sur écran et mobile, une section par page. ${note}`,
  };
};

const PAGE_SIZES: Record<string, [number, number]> = { a4: [595, 842], a5: [420, 595], lettre: [612, 792], poche: [312, 499] };

export const epubToPdf: ProcessorFn = async (files, onProgress, options) => {
  const [width, height] = PAGE_SIZES[textOption(options, 'pageSize', 'a5')] ?? PAGE_SIZES.a5;
  const fontSize = numberOption(options, 'fontSize', 11, 7, 24);
  onProgress(5, 'Chargement du moteur…');
  const mupdf = await loadMuPdf();
  let book: InstanceType<typeof mupdf.Document>;
  try {
    book = mupdf.Document.openDocument(new Uint8Array(await files[0].arrayBuffer()), 'application/epub+zip');
  } catch (error) {
    throw new Error(`« ${files[0].name} » n'est pas un livre EPUB lisible.`, { cause: error });
  }
  try {
    if (book.needsPassword()) throw new Error('Ce livre est protégé (DRM) : il ne peut pas être converti.');
    onProgress(15, 'Mise en page du livre…');
    book.layout(width, height, fontSize);
    const count = book.countPages();
    if (!count) throw new Error('Ce livre ne contient aucune page à convertir.');
    const buffer = new mupdf.Buffer();
    const writer = new mupdf.DocumentWriter(buffer, 'pdf', '');
    for (let i = 0; i < count; i++) {
      onProgress(15 + (i / count) * 70, `Page ${i + 1}/${count}…`);
      const page = book.loadPage(i);
      try {
        const device = writer.beginPage(page.getBounds());
        page.run(device, mupdf.Matrix.identity);
        writer.endPage();
      } finally {
        page.destroy();
      }
      await pauseEvery(i);
    }
    writer.close();
    let pdf: Uint8Array = buffer.asUint8Array().slice();
    buffer.destroy();

    // Le sommaire du livre devient les signets du PDF.
    onProgress(90, 'Signets et titre…');
    const marks: Bookmark[] = [];
    const walk = (items: ReturnType<typeof book.loadOutline> | undefined, level: number) => {
      for (const item of items ?? []) {
        const target = item.uri ? book.resolveLink(item.uri) : -1;
        if (item.title && target >= 0) marks.push({ title: item.title, pageIndex: target, level });
        walk(item.down, level + 1);
      }
    };
    walk(book.loadOutline() ?? undefined, 0);
    if (marks.length) pdf = await writeBookmarks(pdf, marks);
    const title = (book.getMetaData('info:Title') ?? '').trim();
    if (title) {
      const out = await openPdf(pdf);
      try {
        out.setMetaData('info:Title', title);
        pdf = savePdf(out);
      } finally {
        out.destroy();
      }
    }
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: pdfBlob(pdf), filename: outputName(files[0], '', 'pdf') }],
      message: `${count} page(s) mises en page${marks.length ? `, ${marks.length} signet(s) repris du sommaire` : ''}. Texte sélectionnable.`,
    };
  } finally {
    book.destroy();
  }
};
