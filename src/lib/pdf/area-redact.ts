import { openPdf, savePdf } from './mupdf-engine';

// Censure par zones : des rectangles tracés sur l'aperçu, exprimés en fractions
// de la page telle qu'elle s'affiche (rotation comprise). MuPDF supprime le
// texte, les tracés et les pixels d'image qu'ils couvrent, puis noircit la zone.

export interface RedactionArea {
  /** Page, comptée à partir de 0. */
  page: number;
  /** Coin haut gauche et taille, en fractions de la page affichée (0 à 1). */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Les pixels d'image couverts sont noircis ; l'image entière n'est pas retirée. */
const REDACT_IMAGE_PIXELS = 2;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export async function redactAreas(bytes: Uint8Array, areas: RedactionArea[]): Promise<{ bytes: Uint8Array; count: number }> {
  const doc = await openPdf(bytes);
  try {
    const pageCount = doc.countPages();
    const byPage = new Map<number, RedactionArea[]>();
    for (const area of areas) {
      if (area.page < 0 || area.page >= pageCount || area.w <= 0 || area.h <= 0) continue;
      byPage.set(area.page, [...(byPage.get(area.page) ?? []), area]);
    }
    let count = 0;
    for (const [index, list] of byPage) {
      const page = doc.loadPage(index);
      try {
        // Espace de page MuPDF : origine en haut à gauche, rotation appliquée,
        // comme l'aperçu de pdf.js.
        const [x0, y0, x1, y1] = page.getBounds();
        for (const area of list) {
          const left = x0 + clamp(area.x) * (x1 - x0);
          const top = y0 + clamp(area.y) * (y1 - y0);
          const right = x0 + clamp(area.x + area.w) * (x1 - x0);
          const bottom = y0 + clamp(area.y + area.h) * (y1 - y0);
          if (right - left < 0.5 || bottom - top < 0.5) continue;
          page.createAnnotation('Redact').setRect([left, top, right, bottom]);
          count++;
        }
        page.applyRedactions(true, REDACT_IMAGE_PIXELS);
      } finally {
        page.destroy();
      }
    }
    if (!count) throw new Error('Tracez au moins une zone à censurer sur une page.');
    return { bytes: savePdf(doc, 'garbage=compact'), count };
  } finally {
    doc.destroy();
  }
}
