import { expect } from "@playwright/test";
import { collectPageErrors, test } from "./helpers";

test.describe("pages principales", () => {
  test("l'accueil s'affiche avec un titre principal, sans erreur dans la console", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto("/");
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page).toHaveTitle(/DocuSûr/);
    // Le contenu statique du prérendu a bien été remplacé par l'application.
    await expect(page.locator('[data-prerender="fallback"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("l'illustration du héros se met en pause et reste fixe sous « réduire les animations »", async ({ page }) => {
    const errors = collectPageErrors(page);
    const sheet = () => page.locator(".ori-scene").evaluate((el) => el.innerHTML);
    await page.goto("/");
    await page.getByRole("button", { name: "Mettre l'animation en pause" }).click();
    await expect(page.getByRole("button", { name: "Lancer l'animation" })).toBeVisible();
    const frozen = await sheet();
    await page.waitForTimeout(300);
    expect(await sheet()).toBe(frozen);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.getByRole("button", { name: "Lancer l'animation" })).toBeVisible();
    await expect(page.locator(".ori-caption p")).toHaveText("Protégé, sans quitter votre appareil");
    expect(errors).toEqual([]);
  });

  test("/outils liste les outils et la recherche les filtre", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto("/outils");
    const cards = page.locator('main a[href^="/outils/"]');
    await expect(page.locator('main a[href="/outils/fusionner"]').first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(40);

    await page.getByPlaceholder(/rechercher/i).first().fill("fusionner");
    await expect(page.locator('main a[href="/outils/fusionner"]').first()).toBeVisible();
    await expect(page.locator('main a[href="/outils/compresser"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("/outils?q= préremplit la recherche (adresse annoncée dans les données structurées)", async ({ page }) => {
    await page.goto("/outils?q=fusionner");
    await expect(page.locator('main a[href="/outils/fusionner"]').first()).toBeVisible();
    await expect(page.locator('main a[href="/outils/compresser"]')).toHaveCount(0);
  });

  test("une adresse inconnue affiche la page 404 en français, non indexable", async ({ page }) => {
    await page.goto("/cette-page-n-existe-pas");
    await expect(page.locator("main h1")).toContainText(/n'existe pas|introuvable/i);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('main a[href="/outils"]').first()).toBeVisible();
  });

  test("un identifiant d'outil inconnu n'est pas indexable", async ({ page }) => {
    await page.goto("/outils/outil-qui-n-existe-pas");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("la navigation met à jour titre, adresse canonique et données structurées", async ({ page }) => {
    await page.goto("/outils");
    await page.locator('main a[href="/outils/fusionner"]').first().click();
    await expect(page).toHaveURL(/\/outils\/fusionner$/);
    await expect(page).toHaveTitle(/Fusionner/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://docusur.kayzen-lyon.com/outils/fusionner");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
    const jsonLd = await page.locator('script[data-seo="jsonld"]').textContent();
    expect(JSON.parse(jsonLd ?? "{}")["@graph"][0]["@type"]).toBe("SoftwareApplication");
  });
});

test.describe("HTML statique, tel que le reçoit un robot sans JavaScript", () => {
  test("chaque route a son propre titre, sa canonique et un contenu lisible", async ({ request }) => {
    const cases = [
      { path: "/", canonical: "https://docusur.kayzen-lyon.com/", text: /DocuSûr/ },
      { path: "/outils", canonical: "https://docusur.kayzen-lyon.com/outils", text: /href="\/outils\/fusionner"/ },
      { path: "/outils/fusionner", canonical: "https://docusur.kayzen-lyon.com/outils/fusionner", text: /SoftwareApplication/ },
      { path: "/mentions-legales", canonical: "https://docusur.kayzen-lyon.com/mentions-legales", text: /<h1[^>]*>Mentions légales<\/h1>/ },
    ];
    for (const { path, canonical, text } of cases) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      const html = await response.text();
      expect(html, path).toContain(`<link rel="canonical" href="${canonical}" />`);
      expect(html, path).toContain('data-prerender="fallback"');
      expect(html, path).toMatch(text);
    }
  });

  test("sitemap, robots, llms.txt et security.txt sont servis comme des fichiers", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("<loc>https://docusur.kayzen-lyon.com/outils/fusionner</loc>");
    expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: https://docusur.kayzen-lyon.com/sitemap.xml");
    expect(await (await request.get("/llms.txt")).text()).toContain("# DocuSûr");
    const security = await (await request.get("/.well-known/security.txt")).text();
    expect(security).toMatch(/^Contact: mailto:/m);
    const expires = /^Expires: (.+)$/m.exec(security)?.[1];
    expect(new Date(expires ?? "").getTime()).toBeGreaterThan(Date.now());
  });
});
