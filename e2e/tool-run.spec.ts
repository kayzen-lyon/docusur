import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { collectExternalRequests, collectPageErrors, collectUploads, makePdf } from "./helpers";

// La promesse centrale du produit : un fichier traité ne quitte pas l'onglet.
// Ce test fusionne deux PDF fabriqués ici même, vérifie le fichier obtenu, et
// échoue à la moindre requête vers une autre origine ou au moindre envoi.
test("Fusionner PDF : deux fichiers, un PDF téléchargeable, aucune requête vers l'extérieur", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/fusionner");
  await expect(page.locator("main h1")).toContainText(/fusionner/i);

  await page.locator('main input[type="file"]').first().setInputFiles([
    { name: "premier.pdf", mimeType: "application/pdf", buffer: await makePdf(["Premier document, page 1", "Premier document, page 2"]) },
    { name: "second.pdf", mimeType: "application/pdf", buffer: await makePdf(["Second document, page 1"]) },
  ]);

  await page.getByRole("button", { name: /lancer le traitement/i }).click();
  await expect(page.getByRole("heading", { name: /traitement terminé/i })).toBeVisible({ timeout: 45_000 });

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

  const path = await download.path();
  const merged = await PDFDocument.load(await readFile(path));
  expect(merged.getPageCount()).toBe(3);

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
