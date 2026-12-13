import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads } from "./helpers";

async function makeForm(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 400]);
  const form = doc.getForm();
  form.createTextField("nom").addToPage(page, { x: 40, y: 320, width: 200, height: 20 });
  form.createTextField("ville").addToPage(page, { x: 40, y: 280, width: 200, height: 20 });
  form.createCheckBox("accord").addToPage(page, { x: 40, y: 240, width: 15, height: 15 });
  const pays = form.createDropdown("pays");
  pays.addOptions(["France", "Belgique"]);
  pays.addToPage(page, { x: 40, y: 200, width: 120, height: 20 });
  return Buffer.from(await doc.save());
}

// Le formulaire se remplit dans l'onglet : ni le PDF ni les données ne partent.
test("Remplir un formulaire : saisie, import JSON, PDF rempli, aucun envoi", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/remplir-formulaire");
  await expect(page.locator("main h1")).toContainText(/remplir un formulaire/i);
  await page.locator('main input[type="file"][accept*=".pdf"]').setInputFiles([
    { name: "inscription.pdf", mimeType: "application/pdf", buffer: await makeForm() },
  ]);

  await page.getByLabel("nom", { exact: true }).fill("Hélène Dupré");
  await page.getByLabel("accord").check();
  await page.getByTestId("form-data-input").setInputFiles([
    { name: "donnees.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ville: "Lyon", pays: "Belgique" })) },
  ]);
  await expect(page.getByText(/2 valeur\(s\) importée\(s\)/)).toBeVisible();
  await expect(page.getByLabel("ville", { exact: true })).toHaveValue("Lyon");

  await page.getByRole("button", { name: /créer le pdf rempli/i }).click();
  await expect(page.getByRole("heading", { name: /formulaire rempli/i })).toBeVisible({ timeout: 30_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("inscription_rempli.pdf");

  const form = (await PDFDocument.load(await readFile(await download.path()))).getForm();
  expect(form.getTextField("nom").getText()).toBe("Hélène Dupré");
  expect(form.getTextField("ville").getText()).toBe("Lyon");
  expect(form.getCheckBox("accord").isChecked()).toBe(true);
  expect(form.getDropdown("pays").getSelected()).toEqual(["Belgique"]);

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
