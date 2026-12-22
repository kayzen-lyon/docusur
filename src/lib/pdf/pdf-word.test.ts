// Banc d'essai du PDF → Word : dix PDF fabriqués ici (pdf-lib), convertis par
// le vrai moteur (MuPDF WASM → mise en page → docx), puis le .docx produit est
// ouvert et vérifié : texte complet, ordre de lecture, tableaux, images, titres,
// styles, alignements, colonnes, sauts de page.
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import * as mupdf from 'mupdf';
import { extractPdfPages, fontFamily } from './pdf-word-extract';
import { layoutDocument, mergeSpans } from './pdf-word-layout';
import { buildDocx } from './pdf-word-docx';

const LOREM = [
  "La société dépose chaque mois ses bulletins de paie dans un dossier partagé, puis les transmet aux salariés par voie électronique après vérification.",
  "Le cabinet comptable reçoit les factures fournisseurs, les rassemble par trimestre et en extrait les montants pour préparer la déclaration de TVA.",
  "Les pièces du dossier sont numérotées dans l'ordre de leur communication, afin que chaque partie puisse s'y référer sans ambiguïté lors de l'audience.",
  "Un document médical ne doit être partagé qu'après avoir masqué les informations qui ne sont pas utiles au destinataire, en particulier l'identité du patient.",
];

interface Converted { xml: string; paragraphs: string[]; text: string; zip: JSZip }

async function convert(bytes: Uint8Array): Promise<Converted> {
  const pages = await extractPdfPages(bytes);
  const { blob } = await buildDocx(layoutDocument(pages));
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml')!.async('string');
  const paragraphs = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((m) =>
    [...m[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)].map((t) => (t[0] === '<w:tab/>' ? '\t' : t[1]!)).join('')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"),
  ).filter((p) => p.trim());
  return { xml, paragraphs, text: paragraphs.join('\n'), zip };
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Chaque texte attendu est présent, dans cet ordre. */
function expectInOrder(text: string, parts: string[]) {
  const flat = norm(text);
  let from = 0;
  for (const part of parts) {
    const idx = flat.indexOf(norm(part), from);
    expect(idx, `« ${part.slice(0, 40)}… » absent ou hors d'ordre`).toBeGreaterThanOrEqual(0);
    from = idx + norm(part).length;
  }
}

/** Texte replié sur une largeur donnée (comme le ferait un traitement de texte). */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const tryLine = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(tryLine, size) > width && line) { lines.push(line); line = word; } else line = tryLine;
  }
  if (line) lines.push(line);
  return lines;
}

/** Dessine un paragraphe ; renvoie l'ordonnée sous le paragraphe. */
function drawParagraph(page: PDFPage, text: string, font: PDFFont, x: number, y: number, width: number, size = 11, justify = false): number {
  const lines = wrap(text, font, size, width);
  lines.forEach((line, i) => {
    const yy = y - i * size * 1.3;
    if (justify && i < lines.length - 1) {
      const words = line.split(' ');
      const wordsWidth = words.reduce((w, word) => w + font.widthOfTextAtSize(word, size), 0);
      const gap = (width - wordsWidth) / (words.length - 1);
      let xx = x;
      for (const word of words) { page.drawText(word, { x: xx, y: yy, size, font }); xx += font.widthOfTextAtSize(word, size) + gap; }
    } else {
      page.drawText(line, { x, y: yy, size, font });
    }
  });
  return y - lines.length * size * 1.3;
}

async function fonts(doc: PDFDocument) {
  return {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
    times: await doc.embedFont(StandardFonts.TimesRoman),
  };
}

function pngBytes(w: number, h: number): Uint8Array {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  pix.clear(180);
  const out = new Uint8Array(pix.asPNG());
  pix.destroy();
  return out;
}

describe('noms de police', () => {
  it('ramène les polices PDF courantes à des familles installées', () => {
    expect(fontFamily('ABCDEF+Helvetica-BoldOblique')).toBe('Arial');
    expect(fontFamily('TimesNewRomanPS-BoldMT')).toBe('Times New Roman');
    expect(fontFamily('Courier')).toBe('Courier New');
    expect(fontFamily('XYZABC+OpenSans-Regular')).toBe('Open Sans');
    expect(fontFamily('RobotoBold')).toBe('Roboto');
  });
  it('fusionne les morceaux de même style', () => {
    const base = { font: 'Arial', size: 11, bold: false, italic: false };
    expect(mergeSpans([{ ...base, text: 'a' }, { ...base, text: 'b' }, { ...base, bold: true, text: 'c' }]))
      .toEqual([{ ...base, text: 'ab' }, { ...base, bold: true, text: 'c' }]);
  });
});

describe('banc PDF → Word (10 documents)', () => {
  it('1. texte simple : paragraphes reconstitués, texte complet', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    let y = 780;
    for (const p of LOREM.slice(0, 3)) y = drawParagraph(page, p, f.regular, 60, y, 470) - 14;
    const out = await convert(await doc.save());
    expectInOrder(out.text, LOREM.slice(0, 3));
    // Un paragraphe Word par paragraphe du PDF (et non une ligne par paragraphe).
    expect(out.paragraphs).toHaveLength(3);
    expect(out.paragraphs.map(norm)).toEqual(LOREM.slice(0, 3));
  });

  it('2. deux colonnes : sections à deux colonnes, colonne gauche lue avant la droite', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    page.drawText('Lettre d’information', { x: 60, y: 790, size: 20, font: f.bold });
    let yl = 740;
    yl = drawParagraph(page, LOREM[0]!, f.regular, 60, yl, 220) - 12;
    drawParagraph(page, LOREM[1]!, f.regular, 60, yl, 220);
    let yr = 740;
    yr = drawParagraph(page, LOREM[2]!, f.regular, 315, yr, 220) - 12;
    drawParagraph(page, LOREM[3]!, f.regular, 315, yr, 220);
    const out = await convert(await doc.save());
    expect(out.xml).toMatch(/<w:cols [^>]*w:num="2"/);
    expect(out.xml).toContain('<w:br w:type="column"/>');
    expectInOrder(out.text, ['Lettre d’information', LOREM[0]!, LOREM[1]!, LOREM[2]!, LOREM[3]!]);
  });

  it('3. tableau à bordures : reconnu comme vrai tableau Word', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    page.drawText('Relevé des heures', { x: 60, y: 780, size: 14, font: f.bold });
    // La dernière ligne a une cellule repliée sur deux lignes.
    const rows = [['Salarié', 'Heures', 'Taux'], ['Dupont', '151,67', '12,50 €'], ['Martin', '120,00', '13,10 €'], ['Bernard', '98,50', '11,88 €'], ['Petit', '35,00', '14,00 €'], ['Durand|(temps partiel)', '80,00', '12,00 €']];
    const xs = [60, 260, 420];
    let y = 740;
    rows.forEach((row, r) => {
      const parts = row[0]!.split('|');
      parts.forEach((part, k) => page.drawText(part, { x: xs[0]! + 6, y: y - k * 13, size: 11, font: r === 0 ? f.bold : f.regular }));
      row.slice(1).forEach((cell, c) => page.drawText(cell, { x: xs[c + 1]! + 6, y, size: 11, font: r === 0 ? f.bold : f.regular }));
      y -= (parts.length - 1) * 13;
      page.drawLine({ start: { x: 60, y: y - 7 }, end: { x: 540, y: y - 7 }, thickness: 0.5 });
      y -= 22;
    });
    page.drawText('Fin du relevé.', { x: 60, y: y - 20, size: 11, font: f.regular });
    const out = await convert(await doc.save());
    const tables = out.xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) ?? [];
    expect(tables).toHaveLength(1);
    const trs = tables[0]!.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) ?? [];
    expect(trs).toHaveLength(6);
    for (const tr of trs) expect(tr.match(/<w:tc>/g)).toHaveLength(3);
    // La cellule repliée reste une seule cellule.
    expect(norm(trs[5]!.replace(/<[^>]+>/g, ' '))).toBe('Durand (temps partiel) 80,00 12,00 €');
    expect(tables[0]).toContain('w:val="single"');
    expect(tables[0]).toContain('<w:tblHeader/>');
    expectInOrder(out.text, ['Relevé des heures', 'Salarié', 'Heures', 'Taux', 'Dupont', '151,67', '12,50 €', 'Petit', '14,00 €', 'Durand', '(temps partiel)', 'Fin du relevé.']);
  });

  it('4. image incorporée : reprise à sa place entre deux textes', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    page.drawText('Avant l’image', { x: 60, y: 780, size: 12, font: f.regular });
    const img = await doc.embedPng(pngBytes(40, 20));
    page.drawImage(img, { x: 197, y: 560, width: 200, height: 100 });
    page.drawText('Après l’image', { x: 60, y: 520, size: 12, font: f.regular });
    const out = await convert(await doc.save());
    const media = Object.keys(out.zip.files).filter((n) => n.startsWith('word/media/'));
    expect(media).toHaveLength(1);
    const before = out.xml.indexOf('Avant l’image');
    const drawing = out.xml.indexOf('<w:drawing>');
    const after = out.xml.indexOf('Après l’image');
    expect(before).toBeGreaterThan(0);
    expect(drawing).toBeGreaterThan(before);
    expect(after).toBeGreaterThan(drawing);
    // 200 × 100 pt → 2 540 000 × 1 270 000 EMU (±1 %).
    const ext = out.xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"/)!;
    expect(Number(ext[1])).toBeGreaterThan(2_500_000);
    expect(Number(ext[1])).toBeLessThan(2_580_000);
    expect(out.xml).toMatch(/<w:jc w:val="center"\/>[\s\S]*?<w:drawing>/);
  });

  it('5. titres : trois niveaux de titres Word selon le corps', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    page.drawText('Rapport annuel', { x: 60, y: 780, size: 24, font: f.bold });
    let y = drawParagraph(page, LOREM[0]!, f.regular, 60, 745, 470) - 16;
    page.drawText('Première partie', { x: 60, y, size: 17, font: f.bold });
    y = drawParagraph(page, LOREM[1]!, f.regular, 60, y - 26, 470) - 16;
    page.drawText('Détail des chiffres', { x: 60, y, size: 14, font: f.bold });
    drawParagraph(page, LOREM[2]!, f.regular, 60, y - 22, 470);
    const out = await convert(await doc.save());
    const styleOf = (text: string) => {
      const p = out.xml.match(new RegExp(`<w:p>(?:(?!</w:p>)[\\s\\S])*?${text}`))?.[0] ?? '';
      return p.match(/<w:pStyle w:val="([^"]+)"/)?.[1];
    };
    expect(styleOf('Rapport annuel')).toBe('Heading1');
    expect(styleOf('Première partie')).toBe('Heading2');
    expect(styleOf('Détail des chiffres')).toBe('Heading3');
    expect(styleOf('La société dépose')).toBeUndefined();
    expect(out.xml).toContain('<w:sz w:val="48"/>');
    expectInOrder(out.text, ['Rapport annuel', LOREM[0]!, 'Première partie', LOREM[1]!, 'Détail des chiffres', LOREM[2]!]);
  });

  it('6. polices : gras, italique, couleur et famille conservés', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    let x = 60;
    const put = (text: string, font: PDFFont, color = rgb(0, 0, 0)) => {
      page.drawText(text, { x, y: 780, size: 12, font, color });
      x += font.widthOfTextAtSize(text, 12);
    };
    put('Normal, ', f.regular); put('gras, ', f.bold); put('italique, ', f.italic); put('les deux, ', f.boldItalic); put('rouge.', f.regular, rgb(0.8, 0, 0));
    page.drawText('Une ligne en Times.', { x: 60, y: 740, size: 12, font: f.times });
    const out = await convert(await doc.save());
    const runOf = (text: string) => out.xml.match(new RegExp(`<w:r>(?:(?!</w:r>)[\\s\\S])*?${text}`))?.[0] ?? '';
    expect(runOf('gras, ')).toContain('<w:b/>');
    expect(runOf('gras, ')).not.toContain('<w:i/>');
    expect(runOf('italique, ')).toContain('<w:i/>');
    expect(runOf('les deux, ')).toMatch(/<w:b\/>[\s\S]*<w:i\/>/);
    expect(runOf('rouge.')).toContain('w:val="CC0000"');
    expect(runOf('Une ligne en Times.')).toContain('w:ascii="Times New Roman"');
    expect(runOf('Normal, ')).toContain('w:ascii="Arial"');
    expect(out.paragraphs[0]).toBe('Normal, gras, italique, les deux, rouge.');
  });

  it('7. alignements : centré, à droite, justifié', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    const left = 60;
    const right = 535;
    const title = 'Attestation de travail';
    const tw = f.bold.widthOfTextAtSize(title, 16);
    page.drawText(title, { x: (left + right) / 2 - tw / 2, y: 780, size: 16, font: f.bold });
    const date = 'Lyon, le 22 décembre 2026';
    page.drawText(date, { x: right - f.regular.widthOfTextAtSize(date, 11), y: 750, size: 11, font: f.regular });
    drawParagraph(page, LOREM[0]! + ' ' + LOREM[1]!, f.regular, left, 715, right - left, 11, true);
    page.drawText('Fait pour servir et valoir ce que de droit.', { x: left, y: 600, size: 11, font: f.regular });
    const out = await convert(await doc.save());
    const jcOf = (text: string) => {
      const p = out.xml.match(new RegExp(`<w:p>(?:(?!</w:p>)[\\s\\S])*?${text}`))?.[0] ?? '';
      return p.match(/<w:jc w:val="([^"]+)"/)?.[1];
    };
    expect(jcOf('Attestation de travail')).toBe('center');
    expect(jcOf('Lyon, le 22')).toBe('right');
    expect(jcOf('La société dépose')).toBe('both');
    expect(jcOf('Fait pour servir')).toBe('left');
    expectInOrder(out.text, [title, date, LOREM[0]!, LOREM[1]!, 'Fait pour servir']);
  });

  it('8. plusieurs pages : un saut de page par page, formats conservés', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    for (let i = 1; i <= 3; i++) {
      const page = i === 3 ? doc.addPage([842, 595]) : doc.addPage([595, 842]);
      page.drawText(`Contenu de la page ${i}`, { x: 60, y: page.getHeight() - 70, size: 12, font: f.regular });
      page.drawText('Suite du contenu.', { x: 60, y: page.getHeight() - 90, size: 12, font: f.regular });
      page.drawText(`Page ${i} sur 3`, { x: 60, y: 24, size: 9, font: f.regular });
    }
    const out = await convert(await doc.save());
    // Le numéro de page passe en pied de page Word, hors du corps du texte.
    const footers = Object.keys(out.zip.files).filter((n) => /^word\/footer\d+\.xml$/.test(n));
    expect(footers).toHaveLength(3);
    const footerText = await out.zip.file(footers[0]!)!.async('string');
    expect(footerText).toMatch(/Page \d sur 3/);
    expect(out.text).not.toContain('sur 3');
    expect(out.xml.match(/<w:type w:val="nextPage"\/>/g)).toHaveLength(2);
    expectInOrder(out.text, ['Contenu de la page 1', 'Contenu de la page 2', 'Contenu de la page 3']);
    expect(out.xml).toContain('w:orient="landscape"');
    // A4 portrait : 11 900 × 16 840 vingtièmes de point.
    expect(out.xml).toMatch(/<w:pgSz w:w="11900" w:h="16840"/);
  });

  it('9. accents, guillemets, symboles et listes à puces', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    const lines = [
      '« Œuvre » : élève, garçon, où, déjà, cœur, 1 250,00 €.',
      '• Premier élément de la liste',
      '• Deuxième élément de la liste',
      '• Troisième élément, à la ligne',
    ];
    lines.forEach((l, i) => page.drawText(l, { x: 60, y: 780 - i * 15, size: 11, font: f.regular }));
    const out = await convert(await doc.save());
    expect(out.paragraphs.map(norm)).toEqual(lines);
  });

  it('10. facture : en-tête gauche/droite, tableau sans bordure, total à droite', async () => {
    const doc = await PDFDocument.create();
    const f = await fonts(doc);
    const page = doc.addPage([595, 842]);
    // Logo à gauche du nom : image flottante, le nom reste sur sa ligne.
    page.drawImage(await doc.embedPng(pngBytes(16, 16)), { x: 30, y: 784, width: 24, height: 24 });
    page.drawText('KAYZEN', { x: 60, y: 790, size: 14, font: f.bold });
    const num = 'Facture n° 2026-001';
    page.drawText(num, { x: 535 - f.bold.widthOfTextAtSize(num, 12), y: 790, size: 12, font: f.bold });
    page.drawText('6 rue Pierre Termier, 69009 Lyon', { x: 60, y: 772, size: 10, font: f.regular });
    const rows = [['Désignation', 'Qté', 'Montant'], ['Création de site', '1', '900,00 €'], ['Hébergement annuel', '1', '120,00 €'], ['Maintenance', '3', '150,00 €']];
    rows.forEach((row, r) => {
      const y = 700 - r * 18;
      page.drawText(row[0]!, { x: 60, y, size: 10, font: r ? f.regular : f.bold });
      page.drawText(row[1]!, { x: 330, y, size: 10, font: r ? f.regular : f.bold });
      page.drawText(row[2]!, { x: 460, y, size: 10, font: r ? f.regular : f.bold });
    });
    const total = 'Total : 1 170,00 €';
    page.drawText(total, { x: 535 - f.bold.widthOfTextAtSize(total, 12), y: 600, size: 12, font: f.bold });
    const out = await convert(await doc.save());
    const tables = out.xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) ?? [];
    expect(tables).toHaveLength(1);
    expect(tables[0]!.match(/<w:tr[ >]/g)).toHaveLength(4);
    expect(tables[0]).not.toContain('w:val="single"');
    // L'en-tête reste une ligne : nom à gauche, tabulation, numéro de facture.
    expect(out.paragraphs[0]).toBe(`KAYZEN\t${num}`);
    expect(out.xml).toContain('<wp:anchor');
    expect(out.xml.indexOf('<wp:anchor')).toBeLessThan(out.xml.indexOf('KAYZEN'));
    // Le numéro, calé à droite dans le PDF, l'est aussi dans Word (taquet droit).
    expect(out.xml).toMatch(/<w:tab w:val="right" w:pos="\d+"\/>/);
    const totalP = out.xml.match(/<w:p>(?:(?!<\/w:p>)[\s\S])*?Total : /)![0];
    expect(totalP).toContain('<w:jc w:val="right"/>');
    expectInOrder(out.text, ['KAYZEN', num, '6 rue Pierre Termier', 'Désignation', 'Qté', 'Montant', 'Création de site', '900,00 €', 'Maintenance', '150,00 €', total]);
  });

  it('PDF sans texte : liste de pages vide de lignes (le processeur renvoie vers l’OCR)', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 50, y: 50, width: 100, height: 100, color: rgb(0.5, 0.5, 0.5) });
    const pages = await extractPdfPages(await doc.save());
    expect(pages).toHaveLength(1);
    expect(pages[0]!.lines).toHaveLength(0);
  });
});
