/**
 * Données structurées schema.org. Règle : rien d'inventé. L'éditeur est
 * décrit avec les seuls faits de `src/lib/site.ts`, déjà publics sur la page
 * des mentions légales ; aucune note, aucun avis, aucun chiffre d'usage.
 */
import { COMPANY, SITE_URL, absoluteUrl } from "../site.ts";
import { findFamily } from "./families.ts";
import { SITE_NAME, STATIC_PAGES, TOOLS_PATH, toolMeta, toolPath } from "./routes.ts";
import type { ResolvedRoute, SeoTool } from "./routes.ts";

export type JsonLdNode = Record<string, unknown>;

export const ORGANIZATION_ID = `${COMPANY.website}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/** Paramètre de recherche de la page `/outils` (`/outils?q=fusion`). */
export const SEARCH_PARAM = "q";

const BROWSER_REQUIREMENTS = "Navigateur récent avec JavaScript et WebAssembly activés";

const FREE_OFFER: JsonLdNode = { "@type": "Offer", price: "0", priceCurrency: "EUR" };

/** Prix déclaré pour un outil : « 0 » (accès gratuit, dans la limite du quota quotidien). */
export function toolOfferPrice(_tool: Pick<SeoTool, "id">): string {
  return "0";
}

export function organizationNode(): JsonLdNode {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: COMPANY.name,
    legalName: COMPANY.legalName,
    url: COMPANY.website,
    email: COMPANY.email,
    telephone: COMPANY.phoneE164,
    address: {
      "@type": "PostalAddress",
      streetAddress: COMPANY.address.street,
      postalCode: COMPANY.address.postalCode,
      addressLocality: COMPANY.address.city,
      addressCountry: COMPANY.address.countryCode,
    },
  };
}

export function websiteNode(): JsonLdNode {
  const home = STATIC_PAGES[0];
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: absoluteUrl("/"),
    name: SITE_NAME,
    description: home.description,
    inLanguage: "fr-FR",
    publisher: { "@id": ORGANIZATION_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${absoluteUrl(TOOLS_PATH)}?${SEARCH_PARAM}={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/** Le service dans son ensemble, décrit sur la page d'accueil. */
export function webApplicationNode(tools: readonly SeoTool[]): JsonLdNode {
  const home = STATIC_PAGES[0];
  return {
    "@type": "WebApplication",
    "@id": `${SITE_URL}/#application`,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    description: home.description,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    browserRequirements: BROWSER_REQUIREMENTS,
    inLanguage: "fr-FR",
    isAccessibleForFree: true,
    offers: FREE_OFFER,
    featureList: tools.map((tool) => tool.name),
    publisher: { "@id": ORGANIZATION_ID },
  };
}

export function toolNode(tool: SeoTool): JsonLdNode {
  const url = absoluteUrl(toolPath(tool.id));
  return {
    "@type": "SoftwareApplication",
    "@id": `${url}#outil`,
    name: `${tool.name} — ${SITE_NAME}`,
    url,
    description: toolMeta(tool).description,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: tool.category,
    operatingSystem: "Web",
    browserRequirements: BROWSER_REQUIREMENTS,
    inLanguage: "fr-FR",
    isAccessibleForFree: true,
    offers: FREE_OFFER,
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** Questions fréquentes : les mêmes que celles affichées sur la page. */
export function faqNode(path: string, faq: readonly { question: string; answer: string }[]): JsonLdNode | null {
  if (faq.length === 0) return null;
  return {
    "@type": "FAQPage",
    "@id": `${absoluteUrl(path)}#faq`,
    mainEntity: faq.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: entry.answer },
    })),
  };
}

export function breadcrumbNode(trail: readonly { name: string; path: string }[]): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: step.name,
      item: absoluteUrl(step.path),
    })),
  };
}

export function toolListNode(tools: readonly SeoTool[], name = "Outils DocuSûr"): JsonLdNode {
  return {
    "@type": "ItemList",
    name,
    numberOfItems: tools.length,
    itemListElement: tools.map((tool, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: tool.name,
      url: absoluteUrl(toolPath(tool.id)),
    })),
  };
}

const HOME_STEP = { name: "Accueil", path: "/" };
const TOOLS_STEP = { name: "Outils", path: TOOLS_PATH };

/** Nœuds schema.org de la route : vide pour une page introuvable. */
export function structuredDataFor(route: ResolvedRoute, tools: readonly SeoTool[]): JsonLdNode[] {
  switch (route.kind) {
    case "home":
      return [organizationNode(), websiteNode(), webApplicationNode(tools)];
    case "tools":
      return [breadcrumbNode([HOME_STEP, TOOLS_STEP]), toolListNode(tools)];
    case "family": {
      const family = route.family;
      if (!family) return [];
      const faq = faqNode(route.path, family.faq);
      return [
        breadcrumbNode([HOME_STEP, TOOLS_STEP, { name: family.name, path: route.path }]),
        toolListNode(tools.filter((tool) => tool.category === family.name), family.heading),
        ...(faq ? [faq] : []),
      ];
    }
    case "tool": {
      const tool = route.tool;
      if (!tool) return [];
      const faq = faqNode(route.path, tool.help?.faq ?? []);
      const family = findFamily(tool.category);
      return [
        toolNode(tool),
        breadcrumbNode([
          HOME_STEP,
          TOOLS_STEP,
          ...(family ? [{ name: family.name, path: family.path }] : []),
          { name: tool.name, path: route.path },
        ]),
        ...(faq ? [faq] : []),
      ];
    }
    case "page":
      return [breadcrumbNode([HOME_STEP, { name: route.heading, path: route.path }])];
    default:
      return [];
  }
}

/**
 * Sérialise les nœuds en un seul document JSON-LD. `<` est échappé pour que
 * le texte d'un outil ne puisse jamais fermer la balise `<script>`.
 */
export function serializeJsonLd(nodes: readonly JsonLdNode[]): string {
  if (nodes.length === 0) return "";
  return JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(/</g, "\\u003c");
}
