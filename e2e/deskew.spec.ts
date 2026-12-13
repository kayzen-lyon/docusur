import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { collectExternalRequests, collectPageErrors, collectUploads } from "./helpers";

// Page de texte inclinée de 3° dans le sens horaire, comme un scan posé de travers.
async function tiltedPage(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  for (let line = 0; line < 30; line++) {
    page.drawText("Ligne de texte numérisée pour mesurer l'inclinaison de la page, encore et encore.", {
      x: 60, y: 760 - line * 22, size: 11, font, rotate: degrees(-3),
    });
  }
  return Buffer.from(await doc.save());
}

test("Redresser un scan : la page penchée est redressée, puis jugée droite au second passage", async ({ page, context, baseURL }) => {
  const external = collectExternalRequests(context, baseURL ?? "http://localhost:4173");
  const uploads = collectUploads(context);
  const errors = collectPageErrors(page);

  const run = async (name: string, buffer: Buffer) => {
    await page.goto("/outils/redresser");
    await page.locator('main input[type="file"]').first().setInputFiles([{ name, mimeType: "application/pdf", buffer }]);
    await page.getByRole("button", { name: /lancer le traitement/i }).click();
  };

  await run("scan.pdf", await tiltedPage());
  await expect(page.getByRole("heading", { name: /traitement terminé/i })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/1 page\(s\) redressée\(s\) sur 1 \(p\. 1 : (2,[89]|3,[01])°\)/)).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^télécharger/i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("scan_redressé.pdf");

  // Le résultat repasse dans l'outil : il doit être droit (le sens de rotation était le bon).
  await run("scan_redressé.pdf", await readFile(await download.path()));
  await expect(page.getByText(/déjà droites/)).toBeVisible({ timeout: 60_000 });

  expect(external, "requêtes vers une autre origine").toEqual([]);
  expect(uploads, "requêtes avec un corps (envoi de données)").toEqual([]);
  expect(errors).toEqual([]);
});
