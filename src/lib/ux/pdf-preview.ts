// Rendu de pages PDF en image pour les aperçus (éditeur visuel, aperçu d'un
// résultat). pdf.js est chargé à la demande et son worker est servi par le
// site : aucun appel externe.

import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export async function loadPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib;
}

export async function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjsLib = await loadPdfJs();
  return pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
}

export interface RenderedPage {
  blob: Blob;
  /** Dimensions de la page en points PDF (échelle 1). */
  width: number;
  height: number;
}

/** Dessine une page sur fond blanc et la renvoie en JPEG. */
export async function renderPage(page: PDFPageProxy, scale: number): Promise<RenderedPage> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Le navigateur ne peut pas dessiner cette page.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  // Libère tout de suite la mémoire du canevas.
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('Le navigateur ne peut pas produire l’aperçu.');
  return { blob, width: base.width, height: base.height };
}

/** Aperçu de la première page d'un PDF, d'environ `targetWidth` pixels de large. */
export async function renderFirstPagePreview(pdf: Blob, targetWidth = 520): Promise<Blob> {
  const doc = await openPdf(await pdf.arrayBuffer());
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, Math.max(0.2, targetWidth / base.width));
    return (await renderPage(page, scale)).blob;
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}
