import { expect, test } from "@playwright/test";
import { collectPageErrors } from "./helpers";

// La palette est chargée à sa première ouverture : le raccourci et le bouton
// de l'en-tête doivent l'ouvrir dès la première fois.
test("palette de commandes : Ctrl+K, recherche, ouverture d'un outil, puis bouton de l'en-tête", async ({ page }) => {
  const errors = collectPageErrors(page);
  await page.goto("/");
  await expect(page.locator("main h1")).toBeVisible();

  await page.keyboard.press("Control+K");
  const dialog = page.getByRole("dialog", { name: "Rechercher un outil" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("combobox").fill("epub");
  await expect(dialog.getByRole("option", { name: /EPUB en PDF/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/outils\/epub-pdf$/);
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Rechercher un outil" }).first().click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});
