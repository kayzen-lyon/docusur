import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads } from "./helpers";

async function letter(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([600, 800]);
  page.drawText("CONFIDENTIEL-77", { x: 40, y: 740, size: 20, font });
  page.drawText("Texte public", { x: 40, y: 400, size: 20, font });
  return Buffer.from(await doc.save());
}

// La zone tracée à la souris efface réellement le texte couvert.
test("Censurer des zones : tracé à la souris, texte supprimé du fichier, aucun envoi", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/censurer-zones");
  await page.locator('main input[type="file"]').setInputFiles([{ name: "lettre.pdf", mimeType: "application/pdf", buffer: await letter() }]);
  await expect(page.getByAltText("Aperçu de la page 1")).toBeVisible({ timeout: 30_000 });

  const surface = page.getByTestId("redaction-page");
  const box = (await surface.boundingBox())!;
  // Haut gauche de la page, là où se trouve « CONFIDENTIEL-77 ».
  await page.mouse.move(box.x + box.width * 0.03, box.y + box.height * 0.03);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.1, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Zone 1 de la page 1" })).toBeVisible();

  await page.getByRole("button", { name: /censurer les zones/i }).click();
  await expect(page.getByRole("heading", { name: /zones censurées/i })).toBeVisible({ timeout: 60_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("lettre_censuré.pdf");

  // Le texte est relu par MuPDF : la zone doit l'avoir retiré du flux de la page.
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(await readFile(await download.path()), "application/pdf");
  const text = doc.loadPage(0).toStructuredText("").asText();
  expect(text).not.toContain("CONFIDENTIEL-77");
  expect(text).toContain("Texte public");

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
