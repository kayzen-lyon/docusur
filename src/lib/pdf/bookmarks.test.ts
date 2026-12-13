import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFHexString, PDFName, PDFString } from 'pdf-lib';
import { addOutline } from './shared';
import { bookmarksToText, normalizeBookmarks, parseBookmarkText, readBookmarks, writeBookmarks, type Bookmark } from './bookmarks';

async function pages(n: number): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([200, 200]);
  return doc;
}

const tree: Bookmark[] = [
  { title: 'Introduction', pageIndex: 0, level: 0 },
  { title: 'Chapitre 1 — Été', pageIndex: 1, level: 0 },
  { title: '1.1 Contexte', pageIndex: 1, level: 1 },
  { title: '1.1.1 Détail', pageIndex: 2, level: 2 },
  { title: '1.2 Suite', pageIndex: 3, level: 1 },
  { title: 'Annexes', pageIndex: 4, level: 0 },
];

describe('signets', () => {
  it('écrit puis relit un plan sur plusieurs niveaux', async () => {
    const bytes = await writeBookmarks(await (await pages(5)).save(), tree);
    expect(await readBookmarks(bytes)).toEqual({ pageCount: 5, bookmarks: tree });
    const doc = await PDFDocument.load(bytes);
    expect(doc.catalog.lookup(PDFName.of('PageMode'))).toBe(PDFName.of('UseOutlines'));
  });

  it('lit les signets d\'un seul niveau créés à la fusion', async () => {
    const doc = await pages(3);
    await addOutline(doc, [{ title: 'Contrat', pageIndex: 0 }, { title: 'Avenant', pageIndex: 2 }]);
    expect((await readBookmarks(await doc.save())).bookmarks).toEqual([
      { title: 'Contrat', pageIndex: 0, level: 0 }, { title: 'Avenant', pageIndex: 2, level: 0 },
    ]);
  });

  it('résout les destinations nommées et les actions GoTo', async () => {
    const doc = await pages(3);
    const ctx = doc.context;
    const rootRef = ctx.nextRef();
    const [a, b] = [ctx.nextRef(), ctx.nextRef()];
    ctx.assign(a, ctx.obj({ Title: PDFString.of('Nommé'), Parent: rootRef, Dest: PDFString.of('chap2'), Next: b }));
    ctx.assign(b, ctx.obj({ Title: PDFHexString.fromText('Action'), Parent: rootRef, Prev: a,
      A: ctx.obj({ S: 'GoTo', D: [doc.getPage(2).ref, PDFName.of('Fit')] }) }));
    ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: a, Last: b, Count: 2 }));
    doc.catalog.set(PDFName.of('Outlines'), rootRef);
    doc.catalog.set(PDFName.of('Names'), ctx.obj({ Dests: ctx.obj({ Names: [PDFString.of('chap2'), [doc.getPage(1).ref, PDFName.of('Fit')]] }) }));
    expect((await readBookmarks(await doc.save())).bookmarks).toEqual([
      { title: 'Nommé', pageIndex: 1, level: 0 }, { title: 'Action', pageIndex: 2, level: 0 },
    ]);
  });

  it('remplace l\'ancien plan sans laisser ses objets, et le supprime sur liste vide', async () => {
    const doc = await pages(2);
    await addOutline(doc, Array.from({ length: 50 }, (_, i) => ({ title: `Ancien ${i}`, pageIndex: 0 })));
    const before = await doc.save();
    const replaced = await writeBookmarks(before, [{ title: 'Nouveau', pageIndex: 1, level: 0 }]);
    expect((await readBookmarks(replaced)).bookmarks).toEqual([{ title: 'Nouveau', pageIndex: 1, level: 0 }]);
    expect(replaced.length).toBeLessThan(before.length);
    const cleared = await writeBookmarks(replaced, []);
    expect((await readBookmarks(cleared)).bookmarks).toEqual([]);
    expect((await PDFDocument.load(cleared)).catalog.get(PDFName.of('PageMode'))).toBeUndefined();
  });

  it('corrige les niveaux sautés, les pages hors document et les titres vides', () => {
    expect(normalizeBookmarks([
      { title: ' A ', pageIndex: -3, level: 2 }, { title: '', pageIndex: 0, level: 0 },
      { title: 'B', pageIndex: 99, level: 3 },
    ], 4)).toEqual([{ title: 'A', pageIndex: 0, level: 0 }, { title: 'B', pageIndex: 3, level: 1 }]);
  });

  it('exporte et relit le format texte', () => {
    const text = bookmarksToText(tree);
    expect(text.split('\n')[3]).toBe('    1.1.1 Détail ; 3');
    expect(parseBookmarkText(text)).toEqual(tree);
  });

  it('lit une table des matières collée : points de conduite, tabulations, numérotation', () => {
    expect(parseBookmarkText('Préface ........ 1\n\tContexte\t2\n1. Partie un – 3\n1.2 Sous-partie … 4\n2025 en chiffres ; 5\n')).toEqual([
      { title: 'Préface', pageIndex: 0, level: 0 },
      { title: 'Contexte', pageIndex: 1, level: 1 },
      { title: '1. Partie un', pageIndex: 2, level: 0 },
      { title: '1.2 Sous-partie', pageIndex: 3, level: 1 },
      { title: '2025 en chiffres', pageIndex: 4, level: 0 },
    ]);
    expect(() => parseBookmarkText('Sans page')).toThrow(/Ligne 1 : numéro de page introuvable/);
  });
});
