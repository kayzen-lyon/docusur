import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads } from "./helpers";

// PNG 2×1 (rouge, bleu).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAHAQH/7FYi5wAAAABJRU5ErkJggg==", "base64");

async function invoice(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("Facture 2024-17", { x: 60, y: 760, size: 22, font: bold, color: rgb(0.1, 0.2, 0.6) });
  page.drawText("Montant : 1 000 EUR", { x: 60, y: 700, size: 14, font: regular });
  page.drawText("Paiement sous 30 jours", { x: 60, y: 682, size: 14, font: regular });
  page.drawImage(await doc.embedPng(PNG), { x: 400, y: 600, width: 120, height: 60 });
  return Buffer.from(await doc.save());
}

async function inspect(bytes: Buffer): Promise<{ text: string; images: number }> {
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const page = doc.loadPage(0);
  let images = 0;
  page.toStructuredText("preserve-images").walk({ onImageBlock: () => { images++; } });
  const text = page.toStructuredText("").asText();
  doc.destroy();
  return { text, images };
}

test("Éditeur PDF : modifier un texte existant et supprimer une image, l'original est effacé du fichier", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/editeur-pdf");
  await page.locator('main input[type="file"][accept*=".pdf"]').setInputFiles([{ name: "facture.pdf", mimeType: "application/pdf", buffer: await invoice() }]);
  await expect(page.getByRole("button", { name: "Modifier", pressed: true })).toBeVisible({ timeout: 30_000 });

  // Correction du montant, directement sur la ligne d'origine.
  await page.getByRole("button", { name: "Texte « Montant : 1 000 EUR » : modifier" }).click({ timeout: 30_000 });
  const field = page.getByLabel(/texte à écrire sur la page/i);
  await expect(field).toHaveValue("Montant : 1 000 EUR");
  await field.fill("Montant : 9 500 EUR");
  await field.press("Enter");

  // Suppression de l'image.
  await page.getByRole("button", { name: /image 1 du pdf/i }).click();
  await page.getByRole("button", { name: /^Image \(d'origine\)/ }).press("Delete");
  await expect(page.getByRole("button", { name: /contenu d'origine supprimé/i })).toBeVisible();

  await page.getByRole("button", { name: /^exporter$/i }).click();
  await expect(page.getByRole("heading", { name: /pdf modifié/i })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/2 modifications/)).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("facture_modifié.pdf");

  const result = await inspect(await readFile(await download.path()));
  expect(result.text).toContain("Montant : 9 500 EUR");
  expect(result.text).not.toContain("1 000");
  expect(result.text).toContain("Paiement sous 30 jours");
  expect(result.text).toContain("Facture 2024-17");
  expect(result.images).toBe(0);

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
