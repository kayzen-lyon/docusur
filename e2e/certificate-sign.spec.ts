import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { collectExternalRequests, collectPageErrors, collectUploads, makePdf, test } from "./helpers";

// La signature se calcule dans l'onglet : node-forge et @signpdf sont chargés
// à la demande, et ni le PDF ni le certificat ne partent vers un serveur.
test("Signature par certificat : un certificat de test, un PDF signé, aucune requête vers l'extérieur", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/signer-certificat");
  await expect(page.locator("main h1")).toContainText(/signature par certificat/i);

  await page.locator('main input[type="file"]').first().setInputFiles([
    { name: "contrat.pdf", mimeType: "application/pdf", buffer: await makePdf(["Contrat, page 1"]) },
  ]);
  await page.getByLabel("Certificat", { exact: true }).selectOption("auto");
  await page.getByLabel("Nom du signataire").fill("Hélène Dupré");

  await page.getByRole("button", { name: /lancer le traitement/i }).click();
  await expect(page.getByRole("heading", { name: /traitement terminé/i })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/Signé par Hélène Dupré/)).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("contrat_signé.pdf");
  const signedBytes = await readFile(await download.path());
  const signed = signedBytes.toString("latin1");
  expect(signed).toMatch(/\/SubFilter\s*\/adbe\.pkcs7\.detached/);
  expect(signed).toMatch(/\/ByteRange\s*\[\s*0\s+\d+\s+\d+\s+\d+\s*\]/);

  // Le PDF signé passe ensuite par « Vérifier une signature ».
  await page.goto("/outils/verifier-signature");
  await expect(page.locator("main h1")).toContainText(/vérifier une signature/i);
  await page.locator('main input[type="file"]').first().setInputFiles([
    { name: "contrat_signé.pdf", mimeType: "application/pdf", buffer: signedBytes },
  ]);
  await page.getByRole("button", { name: /lancer le traitement/i }).click();
  await expect(page.getByRole("heading", { name: /traitement terminé/i })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/1 signature\(s\) : 1 valide\(s\)\. Signataire : Hélène Dupré/)).toBeVisible();

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
