import { describe, expect, it } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { openPdf } from './mupdf-engine';
import { redactAreas } from './area-redact';

// Page A4 600×800 : « SECRET » en haut à gauche, « PUBLIC » en bas à droite.
async function twoWords(rotate = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  page.drawText('SECRET', { x: 40, y: 740, size: 20 });
  page.drawText('PUBLIC', { x: 440, y: 40, size: 20 });
  page.drawRectangle({ x: 400, y: 400, width: 100, height: 100, opacity: 0.5 });
  if (rotate) page.setRotation(degrees(rotate));
  return doc.save();
}

async function textOf(bytes: Uint8Array): Promise<string> {
  const doc = await openPdf(bytes);
  try {
    const page = doc.loadPage(0);
    const text = page.toStructuredText('').asText();
    page.destroy();
    return text;
  } finally {
    doc.destroy();
  }
}

describe('censure par zones', () => {
  it('supprime le texte couvert par la zone et garde le reste', async () => {
    // « SECRET » occupe environ x 40–115, y 40–60 depuis le haut : fractions 0.05–0.2 / 0.04–0.08.
    const result = await redactAreas(await twoWords(), [{ page: 0, x: 0.03, y: 0.03, w: 0.25, h: 0.07 }]);
    expect(result.count).toBe(1);
    const text = await textOf(result.bytes);
    expect(text).not.toContain('SECRET');
    expect(text).toContain('PUBLIC');
  });

  it('suit la rotation de la page affichée', async () => {
    // Page tournée de 90° : affichée en 800×600, « SECRET » se retrouve en haut à droite.
    const result = await redactAreas(await twoWords(90), [{ page: 0, x: 0.88, y: 0.03, w: 0.1, h: 0.3 }]);
    const text = await textOf(result.bytes);
    expect(text).not.toContain('SECRET');
    expect(text).toContain('PUBLIC');
  });

  it('ignore les zones hors document et refuse une liste sans zone valable', async () => {
    await expect(redactAreas(await twoWords(), [{ page: 3, x: 0, y: 0, w: 1, h: 1 }])).rejects.toThrow(/au moins une zone/);
    await expect(redactAreas(await twoWords(), [])).rejects.toThrow(/au moins une zone/);
  });
});
