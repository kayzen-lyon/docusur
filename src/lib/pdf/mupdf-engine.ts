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

/**
 * Ouvre un PDF depuis des octets et renvoie un PDFDocument MuPDF.
 * Un fichier protégé par mot de passe est refusé avec un message clair, au
 * lieu d'échouer plus loin sur une erreur interne du moteur.
 * L'appelant libère le document par `doc.destroy()` quand il a terminé.
 */
export async function openPdf(bytes: ArrayBuffer | Uint8Array): Promise<MuDoc> {
  const mupdf = await loadMuPdf();
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const doc = mupdf.Document.openDocument(u8, "application/pdf");
  if (doc.needsPassword()) {
    doc.destroy();
    throw new Error("Ce PDF est protégé par mot de passe : déverrouillez-le d'abord avec l'outil « Déverrouiller PDF ».");
  }
  return doc as MuDoc;
}

// MuPDF renvoie au plus 500 résultats par recherche : on recommence tant qu'il en trouve.
const MAX_ROUNDS = 20;
/** Depuis MuPDF 1.28, la recherche distingue par défaut les majuscules : « dupont » laisserait « Dupont » lisible. */
const SEARCH_OPTIONS = 'ignore-case';
/** Seuls les pixels couverts d'une image sont noircis ; l'image entière n'est pas retirée. */
const REDACT_IMAGE_PIXELS = 2;

export interface RedactionReport {
  /** Nombre de zones caviardées. */
  hits: number;
  /** Vrai si des occurrences ont pu subsister après le nombre maximal de passes. */
  incomplete: boolean;
}

/**
 * Caviarde réellement chaque occurrence des termes : le texte est supprimé du
 * flux de la page. La recherche de MuPDF plafonne ses résultats par appel ; on
 * recommence donc sur chaque page tant qu'il reste une occurrence, pour ne pas
 * annoncer une suppression complète alors que la 501ᵉ occurrence subsisterait.
 */
export async function redactTerms(
  doc: MuDoc,
  terms: string[],
  onPage?: (index: number, total: number) => void | Promise<void>,
): Promise<RedactionReport> {
  const pageCount = doc.countPages();
  let hits = 0;
  let incomplete = false;
  for (let i = 0; i < pageCount; i++) {
    await onPage?.(i, pageCount);
    const page = doc.loadPage(i);
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        let found = 0;
        for (const term of terms) {
          for (const quads of page.search(term, SEARCH_OPTIONS)) {
            if (!quads.length) continue;
            page.createAnnotation("Redact").setQuadPoints(quads);
            found++;
          }
        }
        if (found === 0) break;
        page.applyRedactions(true, REDACT_IMAGE_PIXELS);
        hits += found;
        if (round === MAX_ROUNDS - 1) incomplete = true;
      }
    } finally {
      page.destroy();
    }
  }
  return { hits, incomplete };
}

/** Sérialise un PDFDocument MuPDF en Uint8Array (avec options de sauvegarde). */
export function savePdf(doc: MuDoc, options = "garbage=compact,compress=yes"): Uint8Array {
  const buf = doc.saveToBuffer(options);
  // Copie hors de la mémoire WebAssembly, puis libération du tampon : la vue
  // rendue par asUint8Array() ne survit pas à la libération du moteur.
  const bytes = buf.asUint8Array().slice();
  buf.destroy();
  return bytes;
}
