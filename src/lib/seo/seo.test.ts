import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tools } from "@/constants/tools";
import { COMPANY, SITE_URL } from "@/lib/site";
import { FALLBACK_MARKER, JSONLD_MARKER, applyHead, escapeHtml, renderPage, renderShell } from "./html";
import { organizationNode, serializeJsonLd, structuredDataFor, websiteNode } from "./jsonld";
import { STATIC_PAGES, allRoutes, groupByCategory, normalizePath, resolveRoute } from "./routes";
import type { SeoTool } from "./routes";
import { parseToolsSource } from "./tools-source";
import { toolHelpContent } from "@/lib/ux/tool-help-seo";

const SHELL = `<!doctype html>
<html lang="fr">
  <head>
    <title>Coquille</title>
    <meta name="description" content="Ancienne description" />
    <meta property="og:title" content="Ancien titre" />
    <meta property="og:url" content="https://docusur.kayzen-lyon.com/" />
    <link rel="canonical" href="https://docusur.kayzen-lyon.com/" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

const seoTools: SeoTool[] = tools.map(({ id, name, description, category }) => ({ id, name, description, category }));

describe("routes", () => {
  it("normalise les barres finales et ignore la requête", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("/outils/")).toBe("/outils");
    expect(normalizePath("/outils/fusionner//?q=1#x")).toBe("/outils/fusionner");
  });

  it("résout les pages fixes avec une adresse canonique sur le domaine de production", () => {
    const route = resolveRoute("/securite/", seoTools);
    expect(route.kind).toBe("page");
    expect(route.url).toBe(`${SITE_URL}/securite`);
    expect(route.robots).toBe("index, follow");
  });

  it("résout une page d'outil avec son titre et sa description", () => {
    const route = resolveRoute("/outils/fusionner", seoTools);
    expect(route.kind).toBe("tool");
    expect(route.tool?.id).toBe("fusionner");
    expect(route.title).toContain(route.tool?.name);
    expect(route.description).toContain(route.tool?.description);
  });

  it("n'indexe ni une adresse inconnue ni un identifiant d'outil inconnu", () => {
    for (const path of ["/nimporte-quoi", "/outils/outil-qui-nexiste-pas", "/outils/fusionner/extra"]) {
      const route = resolveRoute(path, seoTools);
      expect(route.kind).toBe("not-found");
      expect(route.robots).toBe("noindex, follow");
      expect(route.indexable).toBe(false);
    }
  });

  it("liste chaque page une seule fois, avec un titre et une description uniques", () => {
    const routes = allRoutes(seoTools);
    expect(routes).toHaveLength(STATIC_PAGES.length + seoTools.length);
    expect(new Set(routes.map((route) => route.url)).size).toBe(routes.length);
    expect(new Set(routes.map((route) => route.title)).size).toBe(routes.length);
    expect(new Set(routes.map((route) => route.description)).size).toBe(routes.length);
    for (const route of routes) {
      // Au-delà, les moteurs tronquent : titre 60 caractères, description 155.
      expect(route.title.length, route.title).toBeLessThanOrEqual(60);
      expect(route.description.length, route.description).toBeLessThanOrEqual(155);
      expect(route.url.startsWith(`${SITE_URL}/`)).toBe(true);
      expect(route.priority).toBeGreaterThan(0);
      expect(route.priority).toBeLessThanOrEqual(1);
    }
  });

  it("regroupe tous les outils par catégorie sans en perdre", () => {
    const groups = groupByCategory(seoTools);
    expect(groups.reduce((total, group) => total + group.tools.length, 0)).toBe(seoTools.length);
  });
});

describe("lecture de tools.ts par les scripts de build", () => {
  it("retrouve exactement la liste que l'application importe", () => {
    const source = readFileSync(join(process.cwd(), "src", "constants", "tools.ts"), "utf8");
    expect(parseToolsSource(source)).toEqual(seoTools);
  });

  it("tolère guillemets variés, ordre libre, commentaires et objets multilignes", () => {
    const source = `
      export const tools: Tool[] = [
        // { id: "fantome", name: "Ignoré", description: "x", category: "y" },
        { name: 'Signer l\\'acte', id: "signer", icon: Pen, category: \`Édition\`, description: "Un {test} ]." },
        {
          id: "b",
          name: "B",
          description: "",
          category: "Gestion",
        },
      ];`;
    expect(parseToolsSource(source)).toEqual([
      { id: "signer", name: "Signer l'acte", description: "Un {test} ].", category: "Édition" },
      { id: "b", name: "B", description: "", category: "Gestion" },
    ]);
  });

  it("échoue clairement sur un fichier illisible ou un doublon", () => {
    expect(() => parseToolsSource("export const autre = [];")).toThrow(/introuvable/);
    expect(() => parseToolsSource('export const tools = [{ id: "a" }];')).toThrow(/illisible/);
    const twice = '{ id: "a", name: "A", description: "d", category: "c" }';
    expect(() => parseToolsSource(`export const tools = [${twice}, ${twice}];`)).toThrow(/double/);
  });
});

describe("données structurées", () => {
  it("décrit l'éditeur avec les seuls faits de site.ts", () => {
    const organization = organizationNode();
    expect(organization.name).toBe(COMPANY.name);
    expect(organization.email).toBe(COMPANY.email);
    expect(Object.keys(organization).sort()).toEqual(
      ["@id", "@type", "address", "email", "legalName", "name", "telephone", "url"].sort(),
    );
    const serialized = JSON.stringify(structuredDataFor(resolveRoute("/", seoTools), seoTools));
    for (const invented of ["aggregateRating", "review", "founder", COMPANY.director]) {
      expect(serialized).not.toContain(invented);
    }
  });

  it("pointe la recherche du site vers /outils?q=", () => {
    const action = websiteNode().potentialAction as { target: { urlTemplate: string } };
    expect(action.target.urlTemplate).toBe(`${SITE_URL}/outils?q={search_term_string}`);
  });

  it("déclare chaque outil gratuit, sur le Web, avec son fil d'Ariane", () => {
    const route = resolveRoute("/outils/compresser", seoTools);
    const [application, breadcrumb] = structuredDataFor(route, seoTools);
    expect(application["@type"]).toBe("SoftwareApplication");
    expect(application.operatingSystem).toBe("Web");
    expect(application.offers).toEqual({ "@type": "Offer", price: "0", priceCurrency: "EUR" });
    expect(application.url).toBe(route.url);
    const steps = breadcrumb.itemListElement as { position: number; item: string }[];
    expect(steps.map((step) => step.position)).toEqual([1, 2, 3, 4]);
    expect(steps[2].item).toBe(`${SITE_URL}/organiser-pdf`);
    expect(steps[3].item).toBe(route.url);
  });

  it("ne produit rien pour une page introuvable et échappe les chevrons", () => {
    expect(structuredDataFor(resolveRoute("/inconnue", seoTools), seoTools)).toEqual([]);
    expect(serializeJsonLd([])).toBe("");
    expect(serializeJsonLd([{ name: "</script><b>" }])).not.toContain("</script>");
  });
});

describe("rendu HTML statique", () => {
  it("échappe le texte inséré dans le HTML", () => {
    expect(escapeHtml(`<a href="x">L'outil & co</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;L&#39;outil &amp; co&lt;/a&gt;");
  });

  it("remplace les balises existantes au lieu de les dupliquer", () => {
    const route = resolveRoute("/outils/fusionner", seoTools);
    const html = applyHead(SHELL, route, seoTools);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
    expect(html).toContain(`<link rel="canonical" href="${route.url}" />`);
    expect(html).toContain(`<meta name="robots" content="index, follow" />`);
    expect(html).toContain(`<meta name="twitter:title" content="${escapeHtml(route.title)}" />`);
    expect(html).not.toContain("Ancienne description");
  });

  it("est idempotent : rendre deux fois donne le même en-tête", () => {
    const route = resolveRoute("/outils", seoTools);
    const once = applyHead(SHELL, route, seoTools);
    expect(applyHead(once, route, seoTools)).toBe(once);
  });

  it("injecte un JSON-LD valide et un contenu lisible sans JavaScript", () => {
    const route = resolveRoute("/outils/proteger", seoTools);
    const html = renderPage(SHELL, route, seoTools);
    const jsonLd = new RegExp(`<script type="application/ld\\+json" ${JSONLD_MARKER}>([\\s\\S]*?)</script>`).exec(html);
    expect(jsonLd).not.toBeNull();
    const parsed = JSON.parse(jsonLd![1]) as { "@context": string; "@graph": unknown[] };
    expect(parsed["@context"]).toBe("https://schema.org");
    expect(parsed["@graph"]).toHaveLength(2);
    expect(html).toContain(FALLBACK_MARKER);
    expect(html).toContain(`<h1>${escapeHtml(route.heading)}</h1>`);
    expect(html).toContain('<a href="/outils">');
    expect(html).not.toContain('<div id="root"></div>');
  });

  it("écrit le mode d'emploi et la FAQ d'un outil, dans la page et dans le JSON-LD", () => {
    const withHelp = seoTools.map((tool) => ({ ...tool, help: toolHelpContent(tool.id) }));
    expect(withHelp.every((tool) => tool.help && tool.help.steps.length > 0)).toBe(true);

    const route = resolveRoute("/outils/fusionner", withHelp);
    const html = renderPage(SHELL, route, withHelp);
    expect(html).toContain("<h2>Comment ça marche</h2>");
    expect(html).toContain("Quels formats sont acceptés ?");

    const faq = structuredDataFor(route, withHelp).find((node) => node["@type"] === "FAQPage");
    expect(faq?.mainEntity).toHaveLength(route.tool?.help?.faq.length ?? -1);
  });

  it("liste tous les outils sur la page /outils", () => {
    const html = renderPage(SHELL, resolveRoute("/outils", seoTools), seoTools);
    for (const tool of seoTools) expect(html).toContain(`href="/outils/${tool.id}"`);
  });

  it("marque la page introuvable et la coquille comme non indexables", () => {
    const notFound = renderPage(SHELL, resolveRoute("/404", seoTools), seoTools);
    expect(notFound).toContain(`<meta name="robots" content="noindex, follow" />`);
    expect(notFound).not.toContain("application/ld+json");
    const shell = renderShell(SHELL);
    expect(shell).toContain(`<meta name="robots" content="noindex, follow" />`);
    expect(shell).toContain('<div id="root"></div>');
  });

  it("refuse une coquille sans #root vide", () => {
    expect(() => renderPage("<html><head></head><body></body></html>", resolveRoute("/", seoTools), seoTools)).toThrow(/root/);
  });
});
