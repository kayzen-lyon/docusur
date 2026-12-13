import type { PDFDocument, PDFDict, PDFObject, PDFRef } from 'pdf-lib';
import { loadPdfLib } from './shared';

// Signets (plan du document) : lecture sur plusieurs niveaux, édition, écriture,
// et échange sous forme de texte « Titre ; page », indenté par niveau.

export interface Bookmark {
  title: string;
  /** Page cible, comptée à partir de 0. */
  pageIndex: number;
  /** Profondeur dans le plan, 0 pour le premier niveau. */
  level: number;
}

export interface BookmarkFile {
  pageCount: number;
  bookmarks: Bookmark[];
}

const MAX_ITEMS = 10_000;

async function open(bytes: Uint8Array): Promise<PDFDocument> {
  const { PDFDocument } = await loadPdfLib();
  try {
    return await PDFDocument.load(bytes);
  } catch (error) {
    if (error instanceof Error && /encrypt/i.test(error.message)) {
      throw new Error('Ce PDF est protégé : déverrouillez-le d\'abord avec l\'outil « Déverrouiller PDF ».', { cause: error });
    }
    throw new Error('Ce fichier n\'est pas un PDF lisible.', { cause: error });
  }
}

/** Parcourt le plan existant ; `visit` reçoit chaque entrée et sa référence. */
async function walkOutline(doc: PDFDocument, visit: (item: PDFDict, ref: PDFRef, level: number) => void): Promise<void> {
  const { PDFDict, PDFName, PDFRef } = await loadPdfLib();
  const root = doc.catalog.lookupMaybe(PDFName.of('Outlines'), PDFDict);
  if (!root) return;
  const seen = new Set<string>();
  const walk = (first: PDFObject | undefined, level: number) => {
    let current = first;
    while (current instanceof PDFRef && !seen.has(current.toString()) && seen.size < MAX_ITEMS) {
      seen.add(current.toString());
      const item = doc.context.lookup(current);
      if (!(item instanceof PDFDict)) return;
      visit(item, current, level);
      walk(item.get(PDFName.of('First')), level + 1);
      current = item.get(PDFName.of('Next'));
    }
  };
  walk(root.get(PDFName.of('First')), 0);
}

/** Signets du PDF, dans l'ordre du plan. Une entrée sans page connue vise la page 1. */
export async function readBookmarks(bytes: Uint8Array): Promise<BookmarkFile> {
  const lib = await loadPdfLib();
  const { PDFArray, PDFDict, PDFName, PDFNumber, PDFString, PDFHexString, PDFRef } = lib;
  const doc = await open(bytes);
  const pageIndexByRef = new Map(doc.getPages().map((page, i) => [page.ref.toString(), i]));
  const catalog = doc.catalog;

  const text = (obj: PDFObject | undefined) =>
    obj instanceof PDFString || obj instanceof PDFHexString ? obj.decodeText() : obj instanceof PDFName ? obj.decodeText() : undefined;

  const fromNameTree = (node: PDFDict | undefined, key: string, depth = 0): PDFObject | undefined => {
    if (!node || depth > 32) return undefined;
    const names = node.lookupMaybe(PDFName.of('Names'), PDFArray);
    if (names) {
      for (let i = 0; i + 1 < names.size(); i += 2) {
        if (text(names.lookup(i)) === key) return names.lookup(i + 1);
      }
    }
    const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
    for (let i = 0; kids && i < kids.size(); i++) {
      const found = fromNameTree(kids.lookup(i, PDFDict), key, depth + 1);
      if (found) return found;
    }
    return undefined;
  };

  const resolveDest = (dest: PDFObject | undefined, depth = 0): number | undefined => {
    if (!dest || depth > 4) return undefined;
    if (dest instanceof PDFRef) return resolveDest(doc.context.lookup(dest), depth + 1);
    if (dest instanceof PDFArray) {
      const target = dest.get(0);
      if (target instanceof PDFRef) return pageIndexByRef.get(target.toString());
      // Certains producteurs écrivent le numéro de page au lieu de sa référence.
      const n = dest.lookup(0);
      return n instanceof PDFNumber ? n.asNumber() : undefined;
    }
    if (dest instanceof PDFDict) return resolveDest(dest.get(PDFName.of('D')), depth + 1);
    const name = text(dest);
    if (name === undefined) return undefined;
    const legacy = catalog.lookupMaybe(PDFName.of('Dests'), PDFDict);
    const named = legacy?.get(PDFName.of(name))
      ?? fromNameTree(catalog.lookupMaybe(PDFName.of('Names'), PDFDict)?.lookupMaybe(PDFName.of('Dests'), PDFDict), name);
    return resolveDest(named, depth + 1);
  };

  const bookmarks: Bookmark[] = [];
  await walkOutline(doc, (item, _ref, level) => {
    let dest: PDFObject | undefined = item.get(PDFName.of('Dest'));
    if (!dest) {
      const action = item.lookupMaybe(PDFName.of('A'), PDFDict);
      if (action && action.lookup(PDFName.of('S')) === PDFName.of('GoTo')) dest = action.get(PDFName.of('D'));
    }
    const pageIndex = resolveDest(dest);
    bookmarks.push({
      title: (text(item.lookup(PDFName.of('Title'))) ?? '').replace(/[\r\n]+/g, ' ').trim() || 'Sans titre',
      pageIndex: pageIndex !== undefined && pageIndex >= 0 && pageIndex < doc.getPageCount() ? pageIndex : 0,
      level,
    });
  });
  return { pageCount: doc.getPageCount(), bookmarks };
}

/** Ramène chaque niveau à au plus un cran sous le précédent, et les pages dans le document. */
export function normalizeBookmarks(list: Bookmark[], pageCount: number): Bookmark[] {
  let previous = -1;
  return list
    .filter((b) => b.title.trim())
    .map((b) => {
      const level = Math.max(0, Math.min(Math.floor(b.level), previous + 1));
      previous = level;
      return { title: b.title.trim(), level, pageIndex: Math.max(0, Math.min(Math.floor(b.pageIndex), pageCount - 1)) };
    });
}

interface Node { ref: PDFRef; bookmark: Bookmark; children: Node[] }

/** Remplace le plan du PDF par `list` (liste vide : supprime tous les signets). */
export async function writeBookmarks(bytes: Uint8Array, list: Bookmark[]): Promise<Uint8Array> {
  const { PDFName, PDFHexString, PDFRef } = await loadPdfLib();
  const doc = await open(bytes);
  const context = doc.context;

  // Ancien plan : on retire ses objets plutôt que de les laisser orphelins.
  const old: PDFRef[] = [];
  await walkOutline(doc, (_item, ref) => old.push(ref));
  const rootRef = doc.catalog.get(PDFName.of('Outlines'));
  for (const ref of old) context.delete(ref);
  if (rootRef instanceof PDFRef) context.delete(rootRef);
  doc.catalog.delete(PDFName.of('Outlines'));

  const items = normalizeBookmarks(list, doc.getPageCount());
  if (!items.length) {
    if (doc.catalog.get(PDFName.of('PageMode')) === PDFName.of('UseOutlines')) doc.catalog.delete(PDFName.of('PageMode'));
    return doc.save();
  }

  const top: Node[] = [];
  const stack: Node[] = [];
  for (const bookmark of items) {
    const node: Node = { ref: context.nextRef(), bookmark, children: [] };
    stack.length = bookmark.level;
    (bookmark.level === 0 ? top : stack[bookmark.level - 1].children).push(node);
    stack.push(node);
  }

  const outlineRef = context.nextRef();
  // Nombre d'entrées visibles sous un nœud (tout est déplié).
  const count = (nodes: Node[]): number => nodes.reduce((n, node) => n + 1 + count(node.children), 0);
  const assign = (nodes: Node[], parent: PDFRef) => {
    nodes.forEach((node, i) => {
      const item = context.obj({
        Title: PDFHexString.fromText(node.bookmark.title),
        Parent: parent,
        Dest: [doc.getPage(node.bookmark.pageIndex).ref, PDFName.of('XYZ'), null, null, null],
      });
      if (i > 0) item.set(PDFName.of('Prev'), nodes[i - 1].ref);
      if (i < nodes.length - 1) item.set(PDFName.of('Next'), nodes[i + 1].ref);
      if (node.children.length) {
        item.set(PDFName.of('First'), node.children[0].ref);
        item.set(PDFName.of('Last'), node.children[node.children.length - 1].ref);
        item.set(PDFName.of('Count'), context.obj(count(node.children)));
        assign(node.children, node.ref);
      }
      context.assign(node.ref, item);
    });
  };
  assign(top, outlineRef);
  context.assign(outlineRef, context.obj({ Type: 'Outlines', First: top[0].ref, Last: top[top.length - 1].ref, Count: count(top) }));
  doc.catalog.set(PDFName.of('Outlines'), outlineRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  return doc.save();
}

// ───────────────────────── Texte ─────────────────────────

/** Une ligne par signet : deux espaces par niveau, puis « Titre ; page ». */
export function bookmarksToText(list: Bookmark[]): string {
  return list.map((b) => `${'  '.repeat(b.level)}${b.title} ; ${b.pageIndex + 1}`).join('\n') + (list.length ? '\n' : '');
}

/**
 * Lit une table des matières collée : niveau par l'indentation (tabulation ou
 * deux espaces) ou par une numérotation « 1.2.3 », page en fin de ligne
 * (après « ; », des points de conduite ou un simple espace).
 */
export function parseBookmarkText(text: string): Bookmark[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim());
  const indents = lines.map((line) => (/^[\t ]*/.exec(line)?.[0] ?? '').replace(/\t/g, '  ').length);
  const step = Math.min(...indents.filter((n) => n > 0), 2) || 2;
  const result: Bookmark[] = [];
  lines.forEach((line, i) => {
    const match = /^\s*(.*?)[\s.;:…·_—–-]*?(?:[\s.;:…·_—–-]|^)(\d{1,5})\s*$/.exec(line);
    if (!match || !match[1].replace(/[\s.;:…·_—–-]+$/, '').trim()) {
      throw new Error(`Ligne ${i + 1} : numéro de page introuvable (« ${line.trim()} »). Écrivez « Titre ; page ».`);
    }
    const title = match[1].replace(/[\s.;:…·_—–-]+$/, '').trim();
    const numbering = /^(\d+(?:\.\d+)*)\.?\s/.exec(title);
    const level = indents[i] > 0 ? Math.round(indents[i] / step) : numbering ? numbering[1].split('.').length - 1 : 0;
    result.push({ title, pageIndex: Number(match[2]) - 1, level });
  });
  return result;
}
