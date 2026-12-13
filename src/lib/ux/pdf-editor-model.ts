// Modèle de l'éditeur PDF visuel : éléments posés sur la page, historique
// annuler/rétablir, et passage des coordonnées de l'aperçu à celles du PDF.
// Fonctions pures, testées dans pdf-editor-model.test.ts.

import type { SourceArea, SourceImage, SourceLine, TextFont } from '@/lib/pdf/content-edit';

/**
 * `image` : image ajoutée ou image d'origine déplacée ; `erase` : contenu
 * d'origine supprimé (invisible, il efface seulement sa source à l'export).
 */
export type EditorTool = 'text' | 'highlight' | 'rect' | 'image' | 'erase';

/** Contenu d'origine qu'un élément remplace : il sera effacé à l'export. */
export interface ItemSource extends Omit<SourceArea, 'page'> {
  /** Rang de la ligne ou de l'image dans la page, pour ne pas la proposer deux fois. */
  index: number;
}

export interface EditorItem {
  id: number;
  /** Index de page, à partir de 0. */
  page: number;
  tool: EditorTool;
  /** Coin haut-gauche, en fraction de la page affichée (0..1). */
  x: number;
  y: number;
  /** Dimensions des surlignages et cadres, en fraction de la page. */
  w?: number;
  h?: number;
  text?: string;
  color: string;
  /** Taille du texte en points PDF. */
  size: number;
  /** Police d'un texte repris du PDF ; absente : Helvetica. */
  font?: TextFont;
  source?: ItemSource;
  /** État de départ d'un élément repris du PDF : tant qu'il n'a pas changé, l'original est gardé tel quel. */
  initial?: string;
  /** Image (PNG ou JPEG) et son adresse d'aperçu. */
  image?: { data: Uint8Array; url: string };
}

export const MIN_TEXT_SIZE = 6;
export const MAX_TEXT_SIZE = 72;
export const MIN_SHAPE = 0.01;
/** Position de la ligne de base sous le haut de la boîte de texte, en fraction de la taille. */
export const TEXT_BASELINE = 0.82;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// ───────────────────────── Historique ─────────────────────────

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

const HISTORY_LIMIT = 100;

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}

/** Enregistre un nouvel état ; l'ancien devient annulable, la pile « rétablir » est vidée. */
export function commit<T>(history: History<T>, next: T, from: T = history.present): History<T> {
  if (next === from) return history;
  return { past: [...history.past, from].slice(-HISTORY_LIMIT), present: next, future: [] };
}

/** Remplace l'état courant sans toucher à l'historique (pendant un glissement). */
export function replacePresent<T>(history: History<T>, present: T): History<T> {
  return { ...history, present };
}

export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redo<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history;
  const [next, ...rest] = history.future;
  return { past: [...history.past, history.present], present: next, future: rest };
}

// ───────────────────────── Éléments ─────────────────────────

/** Déplace un élément en le gardant dans la page. Renvoie un nouvel objet. */
export function moveItemTo(item: EditorItem, x: number, y: number): EditorItem {
  const maxX = 1 - (item.tool === 'text' ? 0 : item.w ?? 0);
  const maxY = 1 - (item.tool === 'text' ? 0 : item.h ?? 0);
  return { ...item, x: clamp(x, 0, Math.max(0, maxX)), y: clamp(y, 0, Math.max(0, maxY)) };
}

export function moveItemBy(item: EditorItem, dx: number, dy: number): EditorItem {
  return moveItemTo(item, item.x + dx, item.y + dy);
}

/** Redimensionne un surlignage ou un cadre, sans sortir de la page. Sans effet sur un texte. */
export function resizeItemTo(item: EditorItem, w: number, h: number): EditorItem {
  if (item.tool === 'text') return item;
  return {
    ...item,
    w: clamp(w, MIN_SHAPE, Math.max(MIN_SHAPE, 1 - item.x)),
    h: clamp(h, MIN_SHAPE, Math.max(MIN_SHAPE, 1 - item.y)),
  };
}

export function withTextSize(item: EditorItem, size: number): EditorItem {
  return { ...item, size: clamp(Math.round(size), MIN_TEXT_SIZE, MAX_TEXT_SIZE) };
}

// ───────────────────────── Coordonnées PDF ─────────────────────────

/** Zone visible de la page (CropBox), en points, dans le repère non tourné du PDF. */
export interface PageBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ramène un angle quelconque à 0, 90, 180 ou 270. */
export function normalizeAngle(angle: number): 0 | 90 | 180 | 270 {
  const value = (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
  return value as 0 | 90 | 180 | 270;
}

/** Dimensions de la page telle qu'elle s'affiche, rotation comprise. */
export function displayedSize(box: PageBox, angle: number): { width: number; height: number } {
  const a = normalizeAngle(angle);
  return a === 90 || a === 270 ? { width: box.height, height: box.width } : { width: box.width, height: box.height };
}

/**
 * Convertit un point de l'aperçu (fractions u, v depuis le coin haut-gauche
 * de la page affichée) en coordonnées PDF (origine en bas à gauche de la
 * page non tournée). Tient compte de la rotation de page et de la CropBox :
 * sans cela, un élément posé sur une page tournée atterrit ailleurs.
 */
export function toPdfPoint(u: number, v: number, box: PageBox, angle: number): { x: number; y: number } {
  const shown = displayedSize(box, angle);
  const dx = u * shown.width;
  const dy = v * shown.height;
  switch (normalizeAngle(angle)) {
    case 90:
      return { x: box.x + dy, y: box.y + dx };
    case 180:
      return { x: box.x + box.width - dx, y: box.y + dy };
    case 270:
      return { x: box.x + box.width - dy, y: box.y + box.height - dx };
    default:
      return { x: box.x + dx, y: box.y + box.height - dy };
  }
}

/** Rectangle PDF (coin bas-gauche, largeur, hauteur) d'un surlignage ou d'un cadre. */
export function toPdfRect(
  item: Pick<EditorItem, 'x' | 'y' | 'w' | 'h'>,
  box: PageBox,
  angle: number,
): { x: number; y: number; width: number; height: number } {
  const a = toPdfPoint(item.x, item.y, box, angle);
  const b = toPdfPoint(item.x + (item.w ?? 0), item.y + (item.h ?? 0), box, angle);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

/**
 * Point de départ de la ligne de base d'un texte. `size` est en points PDF ;
 * la ligne de base est décalée vers le bas de l'aperçu, quelle que soit la rotation.
 */
export function toPdfTextOrigin(
  item: Pick<EditorItem, 'x' | 'y' | 'size'>,
  box: PageBox,
  angle: number,
): { x: number; y: number } {
  const shown = displayedSize(box, angle);
  return toPdfPoint(item.x, item.y + (item.size * TEXT_BASELINE) / shown.height, box, angle);
}

/** « #1160d4 » → composantes rouge, vert, bleu entre 0 et 1. */
export function hexToRgb01(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const part = (start: number) => {
    const parsed = parseInt(value.slice(start, start + 2), 16);
    return Number.isFinite(parsed) ? parsed / 255 : 0;
  };
  return [part(0), part(2), part(4)];
}

// ───────────────────────── Contenu d'origine ─────────────────────────

const signature = (item: EditorItem) =>
  JSON.stringify([item.text, item.x, item.y, item.w, item.h, item.size, item.color]);

/** Élément repris du PDF et pas encore modifié : l'original reste en place. */
export function isPristine(item: EditorItem): boolean {
  return item.initial !== undefined && item.initial === signature(item);
}

/** Ligne de texte d'origine transformée en texte modifiable, à la même place. */
export function itemFromLine(line: SourceLine, page: number, id: number, pageHeightPt: number): EditorItem {
  const item: EditorItem = {
    id, page, tool: 'text',
    x: line.originX,
    y: line.originY - (line.size * TEXT_BASELINE) / pageHeightPt,
    text: line.text, color: line.color, size: line.size, font: line.font,
    source: { kind: 'text', index: line.index, x: line.x, y: line.y, w: line.w, h: line.h },
  };
  return { ...item, initial: signature(item) };
}

/** Image d'origine transformée en image déplaçable, à la même place. */
export function itemFromImage(source: SourceImage, page: number, id: number, image: EditorItem['image']): EditorItem {
  const item: EditorItem = {
    id, page, tool: 'image', x: source.x, y: source.y, w: source.w, h: source.h, color: '#000000', size: 0, image,
    source: { kind: 'image', index: source.index, x: source.x, y: source.y, w: source.w, h: source.h },
  };
  return { ...item, initial: signature(item) };
}

/** Suppression d'un élément : celui qui remplaçait un original devient un effacement de cet original. */
export function removedItem(item: EditorItem): EditorItem | null {
  if (!item.source || item.tool === 'erase') return null;
  const { source } = item;
  return { id: item.id, page: item.page, tool: 'erase', x: source.x, y: source.y, w: source.w, h: source.h, color: '#000000', size: 0, source };
}

/** Contenus d'origine à effacer avant d'écrire les éléments. */
export function sourcesToErase(items: EditorItem[]): SourceArea[] {
  return items
    .filter((item) => item.source && !isPristine(item))
    .map((item) => {
      const { kind, x, y, w, h } = item.source!;
      return { page: item.page, kind, x, y, w, h };
    });
}
