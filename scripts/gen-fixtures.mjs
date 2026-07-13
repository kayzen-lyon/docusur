// Génère des fichiers de test dans dist/fixtures pour les tests E2E des outils.
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = join(process.cwd(), 'dist', 'fixtures');
mkdirSync(out, { recursive: true });

// PDF 3 pages avec texte
async function makePdf(name, lines) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const pageLines of lines) {
    const page = doc.addPage([595, 842]);
    let y = 780;
    for (const l of pageLines) {
      page.drawText(l, { x: 60, y, size: 16, font });
      y -= 28;
    }
  }
  writeFileSync(join(out, name), await doc.save());
}

await makePdf('a.pdf', [
  ['Document A - Page 1', 'Ligne commune', 'SECRET-CODE-42'],
  ['Document A - Page 2', 'Deuxieme page'],
  ['Document A - Page 3', 'Troisieme page'],
]);
await makePdf('b.pdf', [
  ['Document B - Page 1', 'Ligne commune', 'Autre contenu'],
]);

// PNG 60x40 rouge (généré à la main : en-tête PNG minimal via canvas indisponible en Node,
// on utilise un PNG 1x1 base64 connu, suffisant pour jpg-pdf / numeriser)
const png1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
writeFileSync(join(out, 'img.png'), png1x1);

// XLSX réel
const wb = XLSX.utils.book_new();
const ws = XLSX.utils.aoa_to_sheet([
  ['Nom', 'Ville', 'Score'],
  ['Alice', 'Lyon', 12],
  ['Bob', 'Paris', 34],
]);
XLSX.utils.book_append_sheet(wb, ws, 'Feuille1');
XLSX.writeFile(wb, join(out, 'data.xlsx'));

// DOCX minimal (mammoth lit word/document.xml)
const docx = new JSZip();
docx.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
docx.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
docx.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body><w:p><w:r><w:t>Bonjour depuis le fichier Word de test.</w:t></w:r></w:p>
<w:p><w:r><w:t>Seconde ligne du document.</w:t></w:r></w:p></w:body></w:document>`);
writeFileSync(join(out, 'doc.docx'), await docx.generateAsync({ type: 'nodebuffer' }));

// PPTX minimal (le processeur ne lit que ppt/slides/slideN.xml et les balises <t>)
const pptx = new JSZip();
pptx.file('[Content_Types].xml', `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`);
pptx.file('ppt/slides/slide1.xml', `<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Titre de la diapositive</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
writeFileSync(join(out, 'pres.pptx'), await pptx.generateAsync({ type: 'nodebuffer' }));

// HTML
writeFileSync(join(out, 'page.html'), `<!doctype html><html><head><title>Test</title></head><body><h1>Titre HTML</h1><p>Paragraphe de test pour la conversion.</p></body></html>`);

console.log('Fixtures generated in', out);
