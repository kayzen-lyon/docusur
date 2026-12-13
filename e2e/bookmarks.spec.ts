import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDict, PDFDocument, PDFName, PDFNumber } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads, makePdf } from "./helpers";

// Les signets se créent dans l'onglet : le PDF ne part nulle part.
test("Signets : table des matières collée, PDF avec un plan à deux niveaux", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/signets");
  await expect(page.locator("main h1")).toContainText(/signets/i);
  await page.locator('main input[type="file"]').setInputFiles([
    { name: "rapport.pdf", mimeType: "application/pdf", buffer: await makePdf(["Un", "Deux", "Trois"]) },
  ]);
  await page.getByLabel("Table des matières").fill("Introduction ; 1\nChapitre ; 2\n  Section ; 3\n");
  await page.getByRole("button", { name: "Remplacer la liste" }).click();
  await expect(page.getByLabel(/titre du signet 3, niveau 2/i)).toHaveValue("Section");

  await page.getByRole("button", { name: /enregistrer le pdf/i }).click();
  await expect(page.getByRole("heading", { name: /signets enregistrés/i })).toBeVisible({ timeout: 30_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("rapport_signets.pdf");

  const doc = await PDFDocument.load(await readFile(await download.path()));
  const outlines = doc.catalog.lookup(PDFName.of("Outlines"), PDFDict);
  expect(outlines.lookup(PDFName.of("Count"), PDFNumber).asNumber()).toBe(3);

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
