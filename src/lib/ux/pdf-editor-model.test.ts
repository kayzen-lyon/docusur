import { describe, expect, it } from 'vitest';
import {
  commit, createHistory, displayedSize, hexToRgb01, isPristine, itemFromImage, itemFromLine, moveItemBy, moveItemTo,
  normalizeAngle, redo, removedItem, replacePresent, sourcesToErase,
  resizeItemTo, toPdfPoint, toPdfRect, toPdfTextOrigin, undo, withTextSize,
  type EditorItem,
} from './pdf-editor-model';

const text: EditorItem = { id: 1, page: 0, tool: 'text', x: 0.5, y: 0.5, text: 'Bonjour', color: '#111111', size: 16 };
const rect: EditorItem = { id: 2, page: 0, tool: 'rect', x: 0.5, y: 0.5, w: 0.25, h: 0.1, color: '#1160d4', size: 16 };
const A4 = { x: 0, y: 0, width: 600, height: 800 };

describe('historique', () => {
  it('annule et rétablit', () => {
    let history = createHistory<number[]>([]);
    history = commit(history, [1]);
    history = commit(history, [1, 2]);
    expect(history.past).toHaveLength(2);
    history = undo(history);
    expect(history.present).toEqual([1]);
    history = redo(history);
    expect(history.present).toEqual([1, 2]);
    expect(redo(history)).toBe(history);
  });
  it('vide la pile « rétablir » après une nouvelle action', () => {
    let history = commit(commit(createHistory<number[]>([]), [1]), [1, 2]);
    history = undo(history);
    history = commit(history, [1, 3]);
    expect(history.future).toEqual([]);
    expect(undo(history).present).toEqual([1]);
  });
  it('n’enregistre un glissement qu’une fois, à partir de son point de départ', () => {
    const start = [1];
    let history = commit(createHistory<number[]>([]), start);
    history = replacePresent(history, [2]);
    history = replacePresent(history, [3]);
    expect(history.past).toHaveLength(1);
    history = commit(history, history.present, start);
    expect(history.past).toHaveLength(2);
    expect(undo(history).present).toBe(start);
  });
  it('ignore un état identique et un « annuler » sans passé', () => {
    const history = createHistory<number[]>([]);
    expect(commit(history, history.present)).toBe(history);
    expect(undo(history)).toBe(history);
  });
});

describe('éléments', () => {
  it('déplace sans muter et garde l’élément dans la page', () => {
    const moved = moveItemBy(rect, 0.1, 0.1);
    expect(moved).not.toBe(rect);
    expect(rect.x).toBe(0.5);
    expect(moved.x).toBeCloseTo(0.6);
    expect(moveItemTo(rect, 5, 5)).toMatchObject({ x: 0.75, y: 0.9 });
    expect(moveItemTo(text, -1, 2)).toMatchObject({ x: 0, y: 1 });
  });
  it('redimensionne un cadre, pas un texte', () => {
    expect(resizeItemTo(rect, 0.9, 0.9)).toMatchObject({ w: 0.5, h: 0.5 });
    expect(resizeItemTo(rect, -1, -1)).toMatchObject({ w: 0.01, h: 0.01 });
    expect(resizeItemTo(text, 0.3, 0.3)).toBe(text);
  });
  it('borne la taille du texte', () => {
    expect(withTextSize(text, 500).size).toBe(72);
    expect(withTextSize(text, 1).size).toBe(6);
  });
  it('convertit une couleur hexadécimale', () => {
    expect(hexToRgb01('#ff0000')).toEqual([1, 0, 0]);
    expect(hexToRgb01('pas-une-couleur')).toEqual([0, 0, 0]);
  });
});

describe('coordonnées PDF', () => {
  it('normalise les angles', () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(450)).toBe(90);
    expect(normalizeAngle(0)).toBe(0);
  });
  it('échange largeur et hauteur pour une page tournée', () => {
    expect(displayedSize(A4, 90)).toEqual({ width: 800, height: 600 });
    expect(displayedSize(A4, 180)).toEqual({ width: 600, height: 800 });
  });
  it('place le coin haut-gauche de l’aperçu selon la rotation', () => {
    expect(toPdfPoint(0, 0, A4, 0)).toEqual({ x: 0, y: 800 });
    expect(toPdfPoint(0, 0, A4, 90)).toEqual({ x: 0, y: 0 });
    expect(toPdfPoint(0, 0, A4, 180)).toEqual({ x: 600, y: 0 });
    expect(toPdfPoint(0, 0, A4, 270)).toEqual({ x: 600, y: 800 });
  });
  it('place le coin bas-droit de l’aperçu selon la rotation', () => {
    expect(toPdfPoint(1, 1, A4, 0)).toEqual({ x: 600, y: 0 });
    expect(toPdfPoint(1, 1, A4, 90)).toEqual({ x: 600, y: 800 });
    expect(toPdfPoint(1, 1, A4, 180)).toEqual({ x: 0, y: 800 });
    expect(toPdfPoint(1, 1, A4, 270)).toEqual({ x: 0, y: 0 });
  });
  it('tient compte du décalage de la CropBox', () => {
    expect(toPdfPoint(0, 1, { x: 20, y: 30, width: 100, height: 200 }, 0)).toEqual({ x: 20, y: 30 });
  });
  it('donne un rectangle de dimensions positives quelle que soit la rotation', () => {
    expect(toPdfRect(rect, A4, 0)).toEqual({ x: 300, y: 320, width: 150, height: 80 });
    for (const angle of [90, 180, 270]) {
      const box = toPdfRect(rect, A4, angle);
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(600 + 1e-9);
      expect(box.y + box.height).toBeLessThanOrEqual(800 + 1e-9);
    }
  });
  it('pose la ligne de base du texte sous le haut de sa boîte', () => {
    const origin = toPdfTextOrigin(text, A4, 0);
    expect(origin.x).toBe(300);
    expect(origin.y).toBeCloseTo(400 - 16 * 0.82);
    // Page tournée de 90° : « vers le bas de l'aperçu » = vers les x croissants du PDF.
    expect(toPdfTextOrigin(text, A4, 90).x).toBeCloseTo(300 + 16 * 0.82);
  });
});

describe('contenu d\'origine', () => {
  const line = {
    index: 3, text: 'Montant', x: 0.1, y: 0.2, w: 0.3, h: 0.04, originX: 0.1, originY: 0.235, size: 12, color: '#112233',
    font: { family: 'serif' as const, bold: true, italic: false },
  };

  it('reprend une ligne à sa place exacte : la ligne de base retombe sur l\'original', () => {
    const item = itemFromLine(line, 0, 7, 800);
    expect(item).toMatchObject({ tool: 'text', text: 'Montant', size: 12, color: '#112233', font: line.font, source: { kind: 'text', index: 3 } });
    const box = { x: 0, y: 0, width: 600, height: 800 };
    expect(toPdfTextOrigin(item, box, 0).y).toBeCloseTo(800 * (1 - 0.235), 6);
    expect(isPristine(item)).toBe(true);
    expect(sourcesToErase([item])).toEqual([]);
  });

  it('une ligne modifiée ou déplacée efface son original', () => {
    const item = itemFromLine(line, 2, 7, 800);
    for (const changed of [{ ...item, text: 'Total' }, moveItemBy(item, 0.01, 0), withTextSize(item, 14)]) {
      expect(isPristine(changed)).toBe(false);
      expect(sourcesToErase([changed])).toEqual([{ page: 2, kind: 'text', x: 0.1, y: 0.2, w: 0.3, h: 0.04 }]);
    }
  });

  it('supprimer un élément repris le change en effacement ; un élément ajouté disparaît simplement', () => {
    const image = itemFromImage({ index: 0, x: 0.5, y: 0.5, w: 0.2, h: 0.1 }, 1, 9, undefined);
    const erase = removedItem(image)!;
    expect(erase).toMatchObject({ id: 9, tool: 'erase', page: 1, x: 0.5, w: 0.2, source: { kind: 'image' } });
    expect(sourcesToErase([erase])).toEqual([{ page: 1, kind: 'image', x: 0.5, y: 0.5, w: 0.2, h: 0.1 }]);
    expect(removedItem(erase)).toBeNull();
    expect(removedItem({ id: 1, page: 0, tool: 'rect', x: 0, y: 0, w: 0.1, h: 0.1, color: '#000', size: 0 })).toBeNull();
  });
});
