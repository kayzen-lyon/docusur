import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { epubToPdf, extractReflow, pdfToReflow, toHtml } from './reflow';
import { readBookmarks } from './bookmarks';
import { openPdf } from './mupdf-engine';

const noop = () => {};

async function report(): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setTitle('Rapport annuel');
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  for (const [i, chapter] of ['Introduction', 'Résultats'].entries()) {
    const page = doc.addPage([400, 500]);
    page.drawText(chapter, { x: 30, y: 450, size: 24, font: bold });
    page.drawText('Un paragraphe ordinaire dont la phrase est cou-', { x: 30, y: 400, size: 11, font: regular });
    page.drawText(`pée en fin de ligne, page ${i + 1} <ok> & co.`, { x: 30, y: 386, size: 11, font: regular });
    page.drawText('Sous-partie', { x: 30, y: 340, size: 15, font: bold });
    page.drawText('Encore du texte courant pour fixer la taille ordinaire.', { x: 30, y: 300, size: 11, font: regular });
  }
  return new File([new Uint8Array(await doc.save())], 'rapport.pdf', { type: 'application/pdf' });
}

describe('PDF réagencé', () => {
  it('reconstitue paragraphes et titres, recolle les césures', async () => {
    const { title, pages } = await extractReflow(new Uint8Array(await (await report()).arrayBuffer()));
    expect(title).toBe('Rapport annuel');
    expect(pages[0].blocks).toEqual([
      { kind: 'h1', text: 'Introduction' },
      { kind: 'p', text: 'Un paragraphe ordinaire dont la phrase est coupée en fin de ligne, page 1 <ok> & co.' },
      { kind: 'h2', text: 'Sous-partie' },
      { kind: 'p', text: 'Encore du texte courant pour fixer la taille ordinaire.' },
    ]);
  });

  it('écrit une page HTML échappée, une section par page', async () => {
    const result = await pdfToReflow([await report()], noop, { format: 'html' });
    expect(result.files[0].filename).toBe('rapport.html');
    const html = await result.files[0].blob.text();
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('<title>Rapport annuel</title>');
    expect(html).toContain('<section id="page-2" aria-label="Page 2">');
    expect(html).toContain('page 1 &lt;ok&gt; &amp; co.');
    expect(toHtml('<x>', [])).toContain('<title>&lt;x&gt;</title>');
  });

  it('exporte le JSON des blocs', async () => {
    const result = await pdfToReflow([await report()], noop, { format: 'json' });
    const data = JSON.parse(await result.files[0].blob.text());
    expect(data.source).toBe('rapport.pdf');
    expect(data.pages[1]).toMatchObject({ number: 2, width: 400, height: 500 });
    expect(data.pages[1].blocks[0]).toEqual({ kind: 'h1', text: 'Résultats' });
  });

  it('fait un EPUB valide qui repasse en PDF avec ses signets', async () => {
    const epub = await pdfToReflow([await report()], noop, { format: 'epub' });
    expect(epub.files[0].filename).toBe('rapport.epub');
    const zip = await JSZip.loadAsync(await epub.files[0].blob.arrayBuffer());
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await zip.file('mimetype')!.async('string')).toBe('application/epub+zip');
    expect(Object.keys(zip.files).filter((f) => f.includes('chapitre-'))).toEqual(['OEBPS/chapitre-1.xhtml', 'OEBPS/chapitre-2.xhtml']);
    expect(await zip.file('OEBPS/nav.xhtml')!.async('string')).toContain('<a href="chapitre-2.xhtml">Résultats</a>');

    const back = await epubToPdf([new File([await epub.files[0].blob.arrayBuffer()], 'rapport.epub')], noop, { pageSize: 'a5', fontSize: 11 });
    expect(back.files[0].filename).toBe('rapport.pdf');
    const bytes = new Uint8Array(await back.files[0].blob.arrayBuffer());
    const { bookmarks, pageCount } = await readBookmarks(bytes);
    expect(pageCount).toBeGreaterThanOrEqual(2);
    expect(bookmarks.map((b) => b.title)).toEqual(['Introduction', 'Résultats']);
    const doc = await openPdf(bytes);
    try {
      expect(doc.getMetaData('info:Title')).toBe('Rapport annuel');
      expect(doc.loadPage(0).toStructuredText('').asText()).toContain('Un paragraphe ordinaire dont la phrase est coupée');
    } finally {
      doc.destroy();
    }
  });

  it('signale un PDF sans texte et un EPUB illisible', async () => {
    const empty = await PDFDocument.create();
    empty.addPage();
    await expect(pdfToReflow([new File([new Uint8Array(await empty.save())], 'scan.pdf')], noop, {})).rejects.toThrow(/numérisé/);
    await expect(epubToPdf([new File([new Uint8Array([1, 2, 3])], 'faux.epub')], noop, {})).rejects.toThrow(/n'est pas un livre EPUB lisible/);
  });
});
