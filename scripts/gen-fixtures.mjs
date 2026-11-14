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
  ['Contact: jean.dupont@example.com', 'Tel: 0612345678', 'Page 2'],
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
// SheetJS 0.20 n'écrit plus de fichier lui-même hors navigateur : on écrit le tampon.
writeFileSync(join(out, 'data.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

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

// QR code PNG (pour tester la lecture de QR) — généré via la lib qrcode
let qrBuf;
try {
  const QRCode = (await import('qrcode')).default ?? (await import('qrcode'));
  qrBuf = await QRCode.toBuffer('https://docusur.kayzen-lyon.com/test-qr', { width: 300, margin: 2 });
  writeFileSync(join(out, 'qr.png'), qrBuf);
} catch (e) { console.warn('QR fixture non générée:', e.message); }

// PDF contenant une image embarquée (pour tester l'extraction d'images)
if (qrBuf) {
  const idoc = await PDFDocument.create();
  const png = await idoc.embedPng(qrBuf);
  const p = idoc.addPage([400, 500]);
  p.drawImage(png, { x: 50, y: 150, width: 300, height: 300 });
  writeFileSync(join(out, 'with-image.pdf'), await idoc.save());
}

// CSV / Markdown / TXT pour les nouveaux convertisseurs
writeFileSync(join(out, 'data.csv'), 'Nom,Ville,Score\nAlice,Lyon,12\nBob,Paris,34\n');
writeFileSync(join(out, 'doc.md'), '# Titre\n\nUn **paragraphe** de test.\n\n## Sous-titre\n\n- point 1\n- point 2\n');
writeFileSync(join(out, 'notes.txt'), 'Ligne une.\nLigne deux, un peu plus longue pour tester le retour a la ligne automatique dans le PDF genere.\n');

console.log('Fixtures generated in', out);
