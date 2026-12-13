import { describe, expect, it } from 'vitest';
import { PDFBool, PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { accessibilityReport, checkAccessibility, type Check } from './accessibility-check';
import { embedTextFonts } from './shared';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, vi } from 'vitest';

beforeAll(() => {
  vi.stubGlobal('fetch', async (input: unknown) => {
    const match = /\/fonts\/(DejaVuSans(?:-Bold)?\.ttf)$/.exec(String(input));
    if (match) return new Response(readFileSync(resolve(process.cwd(), 'public/fonts', match[1])));
    throw new Error('Requête réseau inattendue pendant un test : ' + String(input));
  });
});

const byLabel = (checks: Check[]) => Object.fromEntries(checks.map((c) => [c.label, c.status]));

async function bare(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([300, 300]).drawText('Bonjour', { x: 20, y: 200, font });
  doc.addPage([300, 300]); // page sans texte
  const form = doc.getForm();
  form.createTextField('nom').addToPage(doc.getPage(0), { x: 20, y: 100, width: 100, height: 20 });
  return doc.save();
}

async function tagged(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const { regular } = await embedTextFonts(doc);
  const page = doc.addPage([300, 300]);
  page.drawText('Rapport accessible', { x: 20, y: 200, font: regular });
  doc.setTitle('Rapport');
  const ctx = doc.context;
  const root = ctx.nextRef();
  const h1 = ctx.obj({ Type: 'StructElem', S: 'H1', P: root });
  const fig1 = ctx.obj({ Type: 'StructElem', S: 'Figure', Alt: PDFString.of('Logo de la société'), P: root });
  const fig2 = ctx.obj({ Type: 'StructElem', S: 'Image', P: root }); // « Image » → Figure par la RoleMap
  const docElem = ctx.obj({ Type: 'StructElem', S: 'Document', P: root, K: [h1, fig1, fig2] });
  ctx.assign(root, ctx.obj({ Type: 'StructTreeRoot', K: docElem, RoleMap: { Image: 'Figure' } }));
  doc.catalog.set(PDFName.of('StructTreeRoot'), root);
  doc.catalog.set(PDFName.of('MarkInfo'), ctx.obj({ Marked: true }));
  doc.catalog.set(PDFName.of('Lang'), PDFString.of('fr-FR'));
  doc.catalog.set(PDFName.of('ViewerPreferences'), ctx.obj({ DisplayDocTitle: PDFBool.True }));
  const link = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 10, 10], Contents: PDFHexString.fromText('Site') }));
  page.node.set(PDFName.of('Annots'), ctx.obj([link]));
  page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
  return doc.save();
}

describe('contrôle d\'accessibilité', () => {
  it('relève les défauts d\'un PDF non préparé', async () => {
    const { checks, pageCount } = await checkAccessibility(await bare());
    expect(pageCount).toBe(2);
    expect(byLabel(checks)).toMatchObject({
      'PDF balisé': 'à corriger',
      'Langue du document': 'à corriger',
      'Titre du document': 'à corriger',
      'Texte réel': 'à vérifier',
      'Polices incorporées': 'à corriger',
      Signets: 'info',
      'Ordre de tabulation': 'à corriger',
      'Champs de formulaire nommés': 'à corriger',
    });
    expect(checks.find((c) => c.label === 'Texte réel')?.detail).toContain('Page(s) sans texte : 2');
    expect(checks.find((c) => c.label === 'Polices incorporées')?.detail).toContain('Helvetica');
  });

  it('reconnaît un PDF balisé et compte les figures sans texte alternatif', async () => {
    const { checks } = await checkAccessibility(await tagged());
    expect(byLabel(checks)).toMatchObject({
      'PDF balisé': 'conforme',
      'Langue du document': 'conforme',
      'Titre du document': 'conforme',
      'Texte réel': 'conforme',
      'Polices incorporées': 'conforme',
      'Textes alternatifs des images': 'à corriger',
      'Titres de section': 'conforme',
      'Ordre de tabulation': 'conforme',
      'Liens décrits': 'conforme',
    });
    expect(checks.find((c) => c.label === 'Textes alternatifs des images')?.detail).toBe('1 figure(s) sur 2 sans texte alternatif.');
  });

  it('écrit un rapport texte et résume les points à corriger', async () => {
    const result = await accessibilityReport([new File([new Uint8Array(await bare())], 'notice.pdf')], () => {}, {});
    expect(result.files[0].filename).toBe('notice_accessibilite.txt');
    const text = await result.files[0].blob.text();
    expect(text).toMatch(/^CONTRÔLE D'ACCESSIBILITÉ — DocuSûr\nFichier : notice\.pdf \(2 page\(s\)\)\nRésultat : 0 conforme\(s\), 6 à corriger, 1 à vérifier\./);
    expect(text).toContain('[À CORRIGER] Langue du document');
    expect(result.message).toBe('6 point(s) à corriger : pdf balisé, langue du document, titre du document, polices incorporées, ordre de tabulation, champs de formulaire nommés. 1 à vérifier.');
  });

  it('refuse un fichier qui n\'est pas un PDF', async () => {
    await expect(checkAccessibility(new Uint8Array([1, 2, 3]))).rejects.toThrow(/pas un PDF lisible/);
  });
});
