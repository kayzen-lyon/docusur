import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads, test } from "./helpers";

async function remplir(page: Page) {
  await page.getByLabel("Numéro", { exact: true }).fill("2026/12");
  await page.getByLabel("Prénom et nom").fill("Camille Élan");
  await page.getByLabel("Adresse", { exact: true }).fill("1 rue de l'Église\n69001 Lyon");
  await page.getByLabel("SIREN ou SIRET").fill("732 829 320");
  await page.getByLabel("Nom de l'entreprise").fill("Société Noël");
  await page.getByLabel("Adresse du client").fill("2 allée des Chênes\n69002 Lyon");
  await page.getByLabel("Désignation").fill("Création du site");
  await page.getByLabel("Quantité").fill("2");
  await page.getByLabel(/prix unitaire ht/i).fill("50,50");
}

// La facture se fabrique dans l'onglet : aucune donnée saisie ne part.
test("Facture : erreurs signalées, PDF créé et téléchargé sans aucun envoi", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  await page.goto("/outils/facture-devis");
  await page.getByRole("button", { name: "Créer la facture" }).click();
  await expect(page.getByRole("alert")).toContainText("champs sont à corriger");
  await expect(page.getByLabel("Numéro", { exact: true })).toBeFocused();

  await remplir(page);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText(/^121,20/)).toBeVisible();
  await page.getByRole("button", { name: "Créer la facture" }).click();
  await expect(page.getByRole("heading", { name: "Votre facture est prête" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByAltText("Aperçu de la première page")).toBeVisible({ timeout: 30_000 });

  const attente = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).click();
  const fichier = await attente;
  expect(fichier.suggestedFilename()).toBe("Facture_2026_12.pdf");
  const pdf = await PDFDocument.load(await readFile(await fichier.path()));
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getTitle()).toBe("Facture 2026/12");

  await page.getByRole("button", { name: "Revenir au formulaire" }).click();
  await expect(page.getByRole("heading", { name: "Le document" })).toBeFocused();
  await page.getByLabel(/prix unitaire ht/i).fill("-5");
  await page.getByRole("button", { name: "Créer la facture" }).click();
  await expect(page.getByText(/ne crée pas d'avoir\.$/).last()).toBeFocused();

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});

test("Facture : coordonnées retenues seulement si la case est cochée", async ({ page }) => {
  await page.goto("/outils/facture-devis");
  await page.getByLabel("Prénom et nom").fill("Camille Élan");
  await page.reload();
  await expect(page.getByLabel("Prénom et nom")).toHaveValue("");

  // Cochée avant la saisie : ce qui est tapé ensuite est retenu aussi.
  await page.getByLabel(/retenir mes coordonnées/i).check();
  await page.getByLabel("Prénom et nom").fill("Camille Élan");
  await page.reload();
  await expect(page.getByLabel("Prénom et nom")).toHaveValue("Camille Élan");
  await page.getByLabel(/retenir mes coordonnées/i).uncheck();
  await page.reload();
  await expect(page.getByLabel("Prénom et nom")).toHaveValue("");
});

test("Facture électronique : exigences signalées, données Factur-X jointes au PDF", async ({ page, context }) => {
  const uploads = collectUploads(context);
  await page.goto("/outils/facture-devis");
  await remplir(page);
  await page.getByLabel(/facture électronique \(factur-x\)/i).check();
  await page.getByLabel("Adresse du client").fill("2 allée des Chênes");
  await page.getByRole("button", { name: "Créer la facture" }).click();
  // Le numéro de TVA est la première exigence manquante : il reçoit le clavier.
  await expect(page.getByLabel("Numéro de TVA", { exact: true })).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("3 champs sont à corriger");

  await page.getByLabel("Numéro de TVA", { exact: true }).fill("FR44732829320");
  await page.getByLabel("Adresse du client").fill("2 allée des Chênes\n69002 Lyon");
  await page.getByLabel("SIREN du client").fill("732829320");
  await page.getByRole("button", { name: "Créer la facture" }).click();
  await expect(page.getByText(/^PDF Factur-X · /)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/DocuSûr ne transmet rien/)).toBeVisible();

  const attente = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).click();
  const octets = await readFile(await (await attente).path());
  expect((await PDFDocument.load(octets)).catalog.has(PDFName.of("AF"))).toBe(true);
  expect(octets.toString("latin1")).toContain("factur-x.xml");
  expect(uploads).toEqual([]);
});
