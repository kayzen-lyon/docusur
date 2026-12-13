import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as mupdf from 'mupdf';
import { colorToHex, eraseSources, extractImage, readPageContent, standardFontName, type SourceLine } from './content-edit';

// PNG 2×1 : un pixel rouge, un pixel bleu.
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAHAQH/7FYi5wAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

async function sample(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const times = await doc.embedFont(StandardFonts.TimesRomanItalic);
  page.drawText('Facture 2024-17', { x: 30, y: 250, size: 18, font: bold, color: rgb(0.8, 0.1, 0.1) });
  // Deux lignes serrées : interligne de 13 pt pour du 12 pt.
  page.drawText('Montant : 1000 EUR', { x: 30, y: 200, size: 12, font: times });
  page.drawText('Échéance : 30 jours', { x: 30, y: 187, size: 12, font: times });
  const image = await doc.embedPng(PNG);
  page.drawImage(image, { x: 250, y: 150, width: 64, height: 32 });
  return doc.save();
}

function pageText(bytes: Uint8Array): string {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
  const text = doc.loadPage(0).toStructuredText('').asText();
  doc.destroy();
  return text;
}

function imageCount(bytes: Uint8Array): number {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
  let n = 0;
  doc.loadPage(0).toStructuredText('preserve-images').walk({ onImageBlock: () => { n++; } });
  doc.destroy();
  return n;
}

const byText = (lines: SourceLine[], start: string) => lines.find((line) => line.text.startsWith(start))!;

describe('modification du contenu existant', () => {
  it('lit les lignes avec leur police, taille, couleur et position, et les images', async () => {
    const content = await readPageContent(await sample(), 0);
    expect(content.width).toBe(400);
    expect(content.lines.map((l) => l.text)).toEqual(['Facture 2024-17', 'Montant : 1000 EUR', 'Échéance : 30 jours']);
    const title = byText(content.lines, 'Facture');
    expect(title).toMatchObject({ size: 18, color: '#cc1a1a', font: { family: 'sans', bold: true, italic: false } });
    expect(title.originX).toBeCloseTo(30 / 400, 3);
    expect(title.originY).toBeCloseTo(50 / 300, 3);
    expect(byText(content.lines, 'Montant').font).toEqual({ family: 'serif', bold: false, italic: true });
    expect(content.images).toHaveLength(1);
    expect(content.images[0].x).toBeCloseTo(250 / 400, 3);
    expect(content.images[0].w).toBeCloseTo(64 / 400, 3);
  });

  it('efface une ligne sans toucher la ligne voisine ni l\'image', async () => {
    const bytes = await sample();
    const montant = byText((await readPageContent(bytes, 0)).lines, 'Montant');
    const out = await eraseSources(bytes, [{ page: 0, kind: 'text', ...montant }]);
    const text = pageText(out);
    expect(text).not.toContain('Montant');
    expect(text).toContain('Échéance : 30 jours');
    expect(text).toContain('Facture 2024-17');
    expect(imageCount(out)).toBe(1);
  });

  it('retire une image sans toucher au texte', async () => {
    const bytes = await sample();
    const [image] = (await readPageContent(bytes, 0)).images;
    const out = await eraseSources(bytes, [{ page: 0, kind: 'image', ...image }]);
    expect(imageCount(out)).toBe(0);
    expect(pageText(out)).toContain('Montant : 1000 EUR');
  });

  it('extrait une image en PNG pour la replacer', async () => {
    const png = await extractImage(await sample(), 0, 0);
    expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    const pixmap = new mupdf.Image(png).toPixmap();
    expect([pixmap.getWidth(), pixmap.getHeight()]).toEqual([2, 1]);
  });

  it('ne propose pas une image recouverte par une autre', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    const image = await doc.embedPng(PNG);
    page.drawImage(image, { x: 0, y: 0, width: 400, height: 300 });
    page.drawImage(image, { x: 150, y: 100, width: 100, height: 50 });
    page.drawImage(image, { x: 10, y: 10, width: 20, height: 20 }); // dans le fond lui aussi
    expect((await readPageContent(await doc.save(), 0)).images).toEqual([]);
  });

  it('choisit la police standard et convertit les couleurs', () => {
    expect(standardFontName({ family: 'serif', bold: true, italic: true })).toBe('Times-BoldItalic');
    expect(standardFontName({ family: 'mono', bold: false, italic: true })).toBe('Courier-Oblique');
    expect(standardFontName(undefined)).toBe('Helvetica');
    expect(colorToHex([0.5])).toBe('#808080');
    expect(colorToHex([0, 0, 0, 1])).toBe('#000000');
    expect(colorToHex([1, 0, 0])).toBe('#ff0000');
  });
});
