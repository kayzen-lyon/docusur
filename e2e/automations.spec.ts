import { expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { collectExternalRequests, collectPageErrors, collectUploads, makePdf, test } from "./helpers";

const STORAGE_KEY = "docusur:automatisations";
// Valeur jetable : elle ne doit jamais atterrir dans le stockage du navigateur.
const PASSWORD = "test-1234";

// Parcours complet d'une automatisation : création (.pdf → compresser → protéger),
// enregistrement, persistance après rechargement, lancement avec un mot de passe
// saisi au lancement, téléchargement. Rien ne doit sortir de l'onglet, et le mot
// de passe ne doit pas être écrit dans le stockage local.
test("Automatisations : créer, enregistrer, recharger, lancer et télécharger sans fuite", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/automatisations");
  await expect(page.locator("main h1")).toContainText(/automatisations/i);

  // Création
  await page.getByRole("button", { name: /nouvelle automatisation/i }).click();
  await page.getByLabel("Nom de l'automatisation").fill("Test");
  await page.getByLabel("Type de fichier de départ").selectOption(".pdf");

  for (const tool of ["Compresser PDF", "Protéger PDF"]) {
    await page.getByRole("button", { name: /ajouter une étape/i }).click();
    await page.getByRole("option", { name: new RegExp(`^${tool}`) }).click();
  }
  await expect(page.getByRole("heading", { name: /étape 1 · compresser pdf/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /étape 2 · protéger pdf/i })).toBeVisible();

  await page.getByRole("button", { name: /^enregistrer$/i }).click();
  await expect(page.getByRole("heading", { name: "Test", level: 3 })).toBeVisible();

  // Persistance
  await page.reload();
  await expect(page.getByRole("heading", { name: "Test", level: 3 })).toBeVisible();

  // Lancement
  await page.getByRole("button", { name: /^lancer test/i }).click();
  await page.locator('main input[type="file"]').first().setInputFiles({
    name: "essai.pdf",
    mimeType: "application/pdf",
    buffer: await makePdf(["Page d'essai"]),
  });
  await page.getByLabel(/mot de passe d'ouverture/i).fill(PASSWORD);

  const externalBeforeRun = external.length;
  await page.getByRole("button", { name: /^lancer$/i }).click();
  await expect(page.getByRole("heading", { name: /traitement terminé/i })).toBeVisible({ timeout: 45_000 });

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

  // Le PDF obtenu est chiffré : il ne s'ouvre pas sans le mot de passe.
  const bytes = await readFile(await download.path());
  await expect(PDFDocument.load(bytes)).rejects.toThrow(/encrypted/i);

  // Aucune fuite
  const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  expect(stored, "la recette est enregistrée").toContain("Test");
  expect(stored, "le mot de passe ne doit pas être stocké").not.toContain(PASSWORD);
  expect(external.slice(externalBeforeRun), "requêtes vers une autre origine pendant l'exécution").toEqual([]);
  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
