import { expect } from "@playwright/test";
import { test } from "./helpers";
import { PDFDocument } from "pdf-lib";

async function pdfFile(name: string) {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]);
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
}

test.describe("catalogue des outils", () => {
  test("un fichier choisi ne laisse que les outils compatibles, puis s'ouvre dans l'outil", async ({ page }) => {
    await page.goto("/outils");
    await page.locator('main input[type="file"]').setInputFiles(await pdfFile("contrat.pdf"));
    await expect(page.getByText(/outils acceptent ce fichier/)).toBeVisible();
    await expect(page.locator('main a[href="/outils/word-pdf"]')).toHaveCount(0);
    await page.locator('main a[href="/outils/compresser"]').first().click();
    await expect(page).toHaveURL(/\/outils\/compresser$/);
    await expect(page.locator("main").getByText("contrat.pdf").first()).toBeVisible();
  });

  test("un éditeur ouvre directement le fichier choisi dans le catalogue", async ({ page }) => {
    await page.goto("/modifier-pdf");
    await page.locator('main input[type="file"]').setInputFiles(await pdfFile("contrat.pdf"));
    await page.locator('main a[href="/outils/signets"]').first().click();
    await expect(page.locator("main").getByText("contrat.pdf").first()).toBeVisible();
  });

  test("un type inconnu est annoncé, et retirer le fichier rend le catalogue", async ({ page }) => {
    await page.goto("/outils");
    await page.locator('main input[type="file"]').setInputFiles({ name: "a.zip", mimeType: "application/zip", buffer: Buffer.from("x") });
    await expect(page.getByText("Aucun outil n'accepte ce type de fichier.")).toBeVisible();
    await page.getByRole("button", { name: "Retirer le fichier" }).click();
    await expect(page.locator('main a[href="/outils/fusionner"]').first()).toBeVisible();
  });

  test("chaque famille a sa page, et l'ancienne adresse y mène", async ({ page }) => {
    await page.goto("/outils?categorie=Conversion");
    await expect(page).toHaveURL(/\/convertir-pdf$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Convertir un PDF");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://docusur.kayzen-lyon.com/convertir-pdf");
    await expect(page.locator('nav[aria-label="Familles d\'outils"] [aria-current="page"]')).toContainText("Convertir");
    await expect(page.locator('main a[href="/outils/fusionner"]')).toHaveCount(0);
  });

  test("la page tient sans défilement horizontal sur un téléphone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ["/outils", "/signer-proteger-pdf"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
  });
});
