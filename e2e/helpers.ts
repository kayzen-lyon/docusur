import type { BrowserContext, Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

/** Fabrique un petit PDF valide, d'une page par libellé, sans fichier sur disque. */
export async function makePdf(labels: string[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    pdf.addPage([595, 842]).drawText(label, { x: 72, y: 760, size: 24, font });
  }
  return Buffer.from(await pdf.save());
}

/**
 * Relève tout ce qui ressemble à une erreur dans la page : exceptions non
 * rattrapées et messages `console.error` (dont les refus de la politique de
 * sécurité du contenu).
 */
export function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`exception : ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console : ${message.text()}`);
  });
  return errors;
}

/**
 * Relève toute requête réseau vers une autre origine que le site, y compris
 * celles du service worker et des workers. `data:` et `blob:` restent dans
 * l'onglet : ce ne sont pas des envois.
 */
export function collectExternalRequests(context: BrowserContext, baseURL: string): string[] {
  const origin = new URL(baseURL).origin;
  const external: string[] = [];
  context.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("data:") || url.startsWith("blob:")) return;
    if (new URL(url).origin !== origin) external.push(`${request.method()} ${url}`);
  });
  return external;
}

/** Relève les requêtes qui envoient un corps (POST, PUT…) : il ne doit y en avoir aucune. */
export function collectUploads(context: BrowserContext): string[] {
  const uploads: string[] = [];
  context.on("request", (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) uploads.push(`${request.method()} ${request.url()}`);
  });
  return uploads;
}
