import { afterEach, describe, expect, it, vi } from "vitest";
import { tools } from "@/constants/tools";
import { PREMIUM_ONLY_TOOLS, PRICES } from "@/lib/premium/plans";
import type { SeoTool } from "./routes";

// Le drapeau VITE_PREMIUM_ENABLED est lu au chargement de routes.ts : chaque
// cas recharge donc les modules après l'avoir posé (ou retiré).

const seoTools: SeoTool[] = tools.map(({ id, name, description, category }) => ({ id, name, description, category }));
const SHELL = '<!doctype html><html lang="fr"><head><title>x</title></head><body><div id="root"></div></body></html>';

async function load(enabled: boolean) {
  vi.resetModules();
  if (enabled) vi.stubEnv("VITE_PREMIUM_ENABLED", "true");
  const routes = await import("./routes");
  const jsonld = await import("./jsonld");
  const html = await import("./html");
  return { routes, jsonld, html };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("drapeau absent", () => {
  it("garde les métadonnées d'origine et ne connaît aucune page Premium", async () => {
    const { routes, jsonld, html } = await load(false);
    expect(routes.seoPremiumEnabled()).toBe(false);
    expect(routes.resolveRoute("/tarifs", seoTools)).toMatchObject({
      title: "Tarifs — gratuit, sans compte | DocuSûr",
      description: "DocuSûr est gratuit et sans inscription. Aucun paiement n'est proposé sur le site.",
    });
    expect(routes.resolveRoute("/cgv", seoTools).title).toBe("Conditions générales d'utilisation | DocuSûr");
    expect(routes.resolveRoute("/premium", seoTools).kind).toBe("not-found");
    expect(routes.resolveRoute("/premium/activation", seoTools).kind).toBe("not-found");
    expect(routes.privateRoutes()).toEqual([]);

    const ocr = seoTools.find((tool) => tool.id === "ocr")!;
    expect(routes.toolMeta(ocr).description).toMatch(/sans téléversement, gratuit\.$/);
    expect(jsonld.toolOfferPrice(ocr)).toBe("0");
    expect(jsonld.toolNode(ocr)).toMatchObject({ isAccessibleForFree: true });
    expect(html.renderPage(SHELL, routes.resolveRoute("/outils/ocr", seoTools), seoTools)).toContain("Gratuit, sans compte.");
  });
});

describe("drapeau activé", () => {
  it("annonce les prix de plans.ts sur la page Tarifs et parle de vente dans les conditions", async () => {
    const { routes } = await load(true);
    expect(routes.seoPremiumEnabled()).toBe(true);
    const tarifs = routes.resolveRoute("/tarifs", seoTools);
    expect(tarifs.title).toContain("Premium");
    expect(tarifs.description).toContain(PRICES.monthly.label);
    expect(tarifs.description).toContain(PRICES.yearly.label);
    expect(tarifs.description).not.toContain("Aucun paiement");
    expect(routes.resolveRoute("/cgv", seoTools).title).toBe("Conditions générales d'utilisation et de vente | DocuSûr");
    expect(routes.resolveRoute("/", seoTools).description).toContain("gratuits avec des plafonds");
  });

  it("sert l'espace Premium sans l'indexer ni l'inscrire au sitemap", async () => {
    const { routes, jsonld, html } = await load(true);
    for (const path of ["/premium", "/premium/activation/"]) {
      const route = routes.resolveRoute(path, seoTools);
      expect(route).toMatchObject({ kind: "private", robots: "noindex, follow", indexable: false });
      expect(jsonld.structuredDataFor(route, seoTools)).toEqual([]);
      const page = html.renderPage(SHELL, route, seoTools);
      expect(page).toContain('<meta name="robots" content="noindex, follow" />');
      expect(page).not.toContain("application/ld+json");
    }
    const listed = routes.allRoutes(seoTools).map((route) => route.path);
    expect(listed.some((path) => path.startsWith("/premium"))).toBe(false);
    expect(routes.privateRoutes().map((route) => route.path)).toEqual(["/premium", "/premium/activation"]);
    const titles = [...routes.allRoutes(seoTools), ...routes.privateRoutes()].map((route) => route.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("ne déclare gratuit que ce qui l'est", async () => {
    const { routes, jsonld, html } = await load(true);
    for (const tool of seoTools) {
      const paid = PREMIUM_ONLY_TOOLS.includes(tool.id);
      expect(routes.isPaidTool(tool)).toBe(paid);
      expect(jsonld.toolOfferPrice(tool)).toBe(paid ? String(PRICES.monthly.amount) : "0");
      expect(jsonld.toolNode(tool)).toMatchObject({ isAccessibleForFree: !paid });
      expect(routes.toolMeta(tool).description).toMatch(paid ? /Réservé à l'offre Premium\.$/ : /Gratuit avec des plafonds\.$/);
    }
    const ocrPage = html.renderPage(SHELL, routes.resolveRoute("/outils/ocr", seoTools), seoTools);
    expect(ocrPage).toContain("Outil réservé à l&#39;offre Premium, sans compte.");
    expect(ocrPage).not.toContain("Gratuit, sans compte.");
  });
});
