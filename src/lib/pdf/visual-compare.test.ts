import { describe, expect, it } from 'vitest';
import { diffPixels } from './visual-compare';

const rgba = (...pixels: number[][]) => Uint8ClampedArray.from(pixels.flatMap((p) => [...p, 255]));
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

describe('comparaison visuelle', () => {
  it('colore en rouge ce qui disparaît, en vert ce qui apparaît, estompe le reste', () => {
    const { out, changed } = diffPixels(rgba(BLACK, WHITE, BLACK, WHITE), rgba(WHITE, BLACK, BLACK, WHITE), 48);
    expect(changed).toBe(2);
    expect([...out.slice(0, 4)]).toEqual([220, 38, 38, 255]);
    expect([...out.slice(4, 8)]).toEqual([22, 163, 74, 255]);
    // Noir commun : gris estompé ; blanc commun : blanc.
    expect([...out.slice(8, 12)]).toEqual([178, 178, 178, 255]);
    expect([...out.slice(12, 16)]).toEqual([255, 255, 255, 255]);
  });

  it('ignore les écarts sous le seuil de sensibilité', () => {
    const a = rgba([100, 100, 100]);
    const b = rgba([130, 130, 130]);
    expect(diffPixels(a, b, 48).changed).toBe(0);
    expect(diffPixels(a, b, 24).changed).toBe(1);
  });
});
