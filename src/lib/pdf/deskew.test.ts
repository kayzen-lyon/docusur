import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { estimateSkew, rotatePageContent, rotationAbout } from './deskew';

/** Page blanche avec des « lignes de texte » (traits pointillés) inclinées de `angle` degrés, sens horaire. */
function tiltedLines(angle: number, width = 800, height = 1000): Uint8Array {
  const gray = new Uint8Array(width * height).fill(255);
  const slope = Math.tan((angle * Math.PI) / 180);
  for (let line = 0; line < 25; line++) {
    const y0 = 120 + line * 30;
    for (let x = 100; x < 700; x++) {
      if (x % 9 === 0) continue; // espaces entre les « mots »
      for (let t = 0; t < 4; t++) {
        const y = Math.round(y0 + t + (x - 100) * slope);
        if (y >= 0 && y < height) gray[y * width + x] = 20;
      }
    }
  }
  return gray;
}

describe('redressement', () => {
  it.each([3, -2.5, 0.8, -7])('mesure une inclinaison de %s°', (angle) => {
    const result = estimateSkew(tiltedLines(angle), 800, 1000);
    expect(result.reliable).toBe(true);
    expect(Math.abs(result.angle - angle)).toBeLessThan(0.15);
  });

  it('trouve droite une page droite', () => {
    const result = estimateSkew(tiltedLines(0), 800, 1000);
    expect(Math.abs(result.angle)).toBeLessThan(0.1);
  });

  it('ne se prononce pas sur une page blanche ou un aplat', () => {
    expect(estimateSkew(new Uint8Array(400 * 400).fill(255), 400, 400).reliable).toBe(false);
    expect(estimateSkew(new Uint8Array(400 * 400).fill(0), 400, 400).reliable).toBe(false);
    // Bruit uniforme : pas de lignes, pas de pic.
    const noise = Uint8Array.from({ length: 400 * 400 }, (_, i) => ((i * 2654435761) >>> 24) % 255 < 30 ? 0 : 255);
    expect(estimateSkew(noise, 400, 400).reliable).toBe(false);
  });

  it('tourne autour du centre : le centre reste fixe, un coin tourne dans le sens trigonométrique', () => {
    const [a, b, c, d, e, f] = rotationAbout(90, 100, 50);
    const apply = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f].map((v) => Math.round(v * 1e6) / 1e6);
    expect(apply(100, 50)).toEqual([100, 50]);
    expect(apply(110, 50)).toEqual([100, 60]);
  });

  it('enveloppe le contenu de la page sans toucher à ses annotations', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 100]);
    page.drawText('Texte', { x: 10, y: 50 });
    await rotatePageContent(page, 2);
    const reloaded = await PDFDocument.load(await doc.save());
    expect(reloaded.getPageCount()).toBe(1);
    const contents = reloaded.getPage(0).node.Contents();
    expect(contents && 'size' in contents ? contents.size() : 0).toBeGreaterThanOrEqual(3);
  });
});
