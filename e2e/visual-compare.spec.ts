import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads, makePdf } from "./helpers";

test("Comparaison visuelle : une page modifiée sur deux, résultat d'une page, documents identiques signalés", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  const run = async (before: Buffer, after: Buffer) => {
    await page.goto("/outils/comparer-visuel");
    await page.locator('main input[type="file"]').first().setInputFiles([
      { name: "avant.pdf", mimeType: "application/pdf", buffer: before },
      { name: "apres.pdf", mimeType: "application/pdf", buffer: after },
    ]);
    await page.getByRole("button", { name: /lancer le traitement/i }).click();
  };

  await run(await makePdf(["Contrat", "Montant : 1 000 €"]), await makePdf(["Contrat", "Montant : 9 000 €"]));
  await expect(page.getByRole("heading", { name: /traitement terminé/i })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/1 page\(s\) différente\(s\) sur 2 : p\. 2 \(/)).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("avant_comparaison-visuelle.pdf");
  expect((await PDFDocument.load(await readFile(await download.path()))).getPageCount()).toBe(1);

  const same = await makePdf(["Identique"]);
  await run(same, same);
  await expect(page.getByText(/Aucune différence visible/)).toBeVisible({ timeout: 60_000 });

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
