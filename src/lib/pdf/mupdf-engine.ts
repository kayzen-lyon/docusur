// Accès paresseux et mémoïsé au moteur MuPDF (WASM).
// MuPDF apporte ce que pdf-lib ne sait pas faire : vraie redaction (suppression
// du contenu, pas un rectangle), rastérisation pour compression réelle, purge
// complète des métadonnées XMP, extraction d'images/polices, rendu SVG.
import type * as MuPdfModule from "mupdf";

let enginePromise: Promise<typeof MuPdfModule> | null = null;

export function loadMuPdf(): Promise<typeof MuPdfModule> {
  if (!enginePromise) {
    enginePromise = import("mupdf");
  }
  return enginePromise;
}

export type MuDoc = MuPdfModule.PDFDocument;

/** Ouvre un PDF depuis des octets et renvoie un PDFDocument MuPDF. */
export async function openPdf(bytes: ArrayBuffer | Uint8Array): Promise<MuDoc> {
  const mupdf = await loadMuPdf();
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const doc = mupdf.Document.openDocument(u8, "application/pdf");
  return doc as MuDoc;
}

/** Sérialise un PDFDocument MuPDF en Uint8Array (avec options de sauvegarde). */
export function savePdf(doc: MuDoc, options = "garbage=compact,compress=yes"): Uint8Array {
  const buf = doc.saveToBuffer(options);
  return buf.asUint8Array();
}
