import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";
import { test } from "./helpers";

// Application Android : mêmes écrans que dans l'APK, dans un navigateur de la
// taille d'un téléphone. La « caméra » filme une feuille posée de travers.
const feuille = fileURLToPath(new URL("./fixtures/feuille.jpg", import.meta.url));
const film = path.join(tmpdir(), "docusur-feuille.mjpeg");
writeFileSync(film, readFileSync(feuille));

const CAPTURES = process.env.CAPTURES;

test.use({
  viewport: { width: 393, height: 851 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  permissions: ["camera"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${film}`],
  },
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // Capacitor remplace cette fonction au démarrage : on garde la nôtre.
    const capacitor = {};
    Object.defineProperty(capacitor, "isNativePlatform", { get: () => () => true, set: () => undefined });
    Object.assign(window, { Capacitor: capacitor });
  });
  await page.route("https://compte.kayzen-lyon.com/**", (route) => route.abort());
});

async function capture(page: Page, nom: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(CAPTURES, `${nom}.png`) });
}

test("accueil : le scanner d'abord, rien du site", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Scanner un document/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Lire le texte d'une photo/ })).toBeVisible();
  await expect(page.locator("footer")).toHaveCount(0);
  await capture(page, "1-accueil");

  await page.getByRole("link", { name: "Outils", exact: true }).click();
  await capture(page, "2-outils");
  await page.getByLabel("Rechercher un outil").fill("réduire");
  await page.getByRole("link", { name: "Compresser PDF" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Compresser PDF" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Outils de la même famille" })).toHaveCount(0);
  await capture(page, "3-outil");
  await page.getByRole("button", { name: "Retour" }).click();
  await page.getByRole("link", { name: "Réglages" }).click();
  await capture(page, "4-reglages");
  const debord = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(debord).toBeLessThanOrEqual(0);
});

test("scanner : feuille redressée, enregistrée, retrouvée dans les documents", async ({ page }) => {
  await page.goto("/scanner");
  await expect(page.getByText("Feuille repérée")).toBeVisible({ timeout: 15_000 });
  await capture(page, "5-camera");
  await page.getByRole("button", { name: /Photographier la page 1/ }).click();
  await page.getByRole("button", { name: "Continuer avec 1 page" }).click();
  const rendue = page.getByRole("img", { name: "Page 1" });
  await expect(rendue).toBeVisible();
  // La feuille occupe les trois quarts de la photo : l'image rendue est plus étroite.
  const rapport = await rendue.evaluate((img: HTMLImageElement) => img.naturalHeight / img.naturalWidth);
  expect(rapport).toBeGreaterThan(1.35);
  await capture(page, "6-page");

  await page.getByRole("button", { name: "Recadrer" }).click();
  await expect(page.getByRole("button", { name: /Coin en haut à gauche/ })).toBeVisible();
  await capture(page, "7-recadrage");
  await page.getByRole("button", { name: "Valider" }).click();
  await page.getByRole("button", { name: "Créer le PDF" }).click();
  await page.getByLabel("Nom du document").fill("Attestation");
  await capture(page, "8-document");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré dans Documents")).toBeVisible();
  await capture(page, "9-enregistre");
  // Un second enregistrement du même nom ne remplace pas le premier.
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Attestation (2).pdf")).toBeVisible();
  await page.getByRole("button", { name: "Terminé" }).click();
  await page.getByRole("link", { name: "Documents", exact: true }).click();
  await page.getByRole("button", { name: /Attestation\.pdf/ }).click();
  await expect(page.getByRole("button", { name: "Utiliser dans un outil" })).toBeVisible();
  await capture(page, "10-documents");
  // La touche Retour referme la feuille, sans quitter l'écran.
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Documents" })).toBeVisible();
});

/** L'APK contient les données de lecture décompressées ; le site, non. */
async function donneesDeLApk(page: Page) {
  await page.route("**/tessdata/*.traineddata", (route) => {
    const nom = path.basename(new URL(route.request().url()).pathname);
    return route.fulfill({ body: gunzipSync(readFileSync(path.resolve("public/tessdata", `${nom}.gz`))) });
  });
}

test("texte : des données absentes donnent une erreur, pas une attente", async ({ page }) => {
  await page.route("**/tessdata/*.traineddata", (route) => route.fulfill({ status: 404 }));
  await page.goto("/scanner?mode=texte");
  await expect(page.getByText("Feuille repérée")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Photographier la page 1/ }).click();
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible({ timeout: 30_000 });
});

test("texte : une photo suffit, le texte est lu sur l'appareil", async ({ page }) => {
  // Moteur et langues (60 Mo) ne sont pas versionnés : absents sur GitHub.
  test.skip(!existsSync(path.resolve("public/tessdata/fra.traineddata.gz")), "données de lecture absentes");
  await donneesDeLApk(page);
  await page.goto("/scanner?mode=texte");
  await expect(page.getByText("Feuille repérée")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Photographier la page 1/ }).click();
  await expect(page.getByRole("progressbar")).toBeVisible({ timeout: 15_000 });
  await capture(page, "11-lecture");
  const texte = page.getByLabel("Texte reconnu, modifiable");
  await expect(texte).toHaveValue(/Attestation de présence/, { timeout: 40_000 });
  await expect(texte).toHaveValue(/Paul Dupont/);
  await expect(texte).toHaveValue(/2026-0417/);
  await capture(page, "12-texte");
});

test.describe("tablette", () => {
  test.use({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1 });
  test("navigation sur le côté", async ({ page }) => {
    await page.goto("/");
    const barre = await page.getByRole("navigation", { name: "Principale" }).boundingBox();
    expect(barre?.x).toBe(0);
    expect(barre?.height).toBeGreaterThan(700);
    await capture(page, "13-tablette");
    await page.getByRole("link", { name: "Outils", exact: true }).click();
    await capture(page, "14-tablette-outils");
    await page.goto("/scanner");
    await expect(page.getByText("Feuille repérée")).toBeVisible({ timeout: 15_000 });
    await capture(page, "15-tablette-camera");
  });
});

test("rien ne se perd sans prévenir", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Scanner un document/ }).click();
  await expect(page.getByText("Feuille repérée")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Photographier la page 1/ }).click();
  await expect(page.getByRole("button", { name: "Continuer avec 1 page" })).toBeEnabled({ timeout: 15_000 });

  // Quitter puis revenir : la page est toujours là.
  await page.getByRole("button", { name: "Fermer le scanner" }).click();
  await page.getByRole("link", { name: /Scanner un document/ }).click();
  await page.getByRole("button", { name: "Continuer avec 1 page" }).click();

  // Ajouter une page n'empile pas d'écrans.
  await page.getByRole("button", { name: "Ajouter une page" }).click();
  await expect(page.getByText("Feuille repérée")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Photographier la page 2/ }).click();
  await page.getByRole("button", { name: "Continuer avec 2 pages" }).click();
  await expect(page.getByRole("heading", { name: "Page 2 sur 2" })).toBeVisible();

  // Supprimer demande confirmation.
  await page.getByRole("button", { name: "Supprimer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("heading", { name: "Votre page" })).toBeVisible();

  // Terminer sans enregistrer aussi ; ensuite, Retour ne rouvre pas l'appareil photo.
  await page.getByRole("button", { name: "Créer le PDF" }).click();
  await page.getByRole("button", { name: "Terminé" }).click();
  await expect(page.getByRole("dialog", { name: "Terminer sans enregistrer ?" })).toBeVisible();
  await capture(page, "16-terminer");
  await page.getByRole("button", { name: "Effacer" }).click();
  await expect(page.getByRole("link", { name: /Lire le texte d'une photo/ })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});
