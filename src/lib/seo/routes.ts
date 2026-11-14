/**
 * Source unique des métadonnées de chaque route : titre, description,
 * adresse canonique, indexation, fréquence de mise à jour.
 *
 * Deux consommateurs lisent ce fichier, et lui seul :
 *  - `Seo.tsx`, dans le navigateur, à chaque changement de page ;
 *  - `scripts/prerender.mjs` et `scripts/gen-sitemap.mjs`, au build, pour
 *    écrire le HTML statique et le sitemap que voient les robots.
 *
 * Contrainte : ce dossier est importé tel quel par Node (qui retire les types
 * sans compiler). Donc : imports relatifs avec l'extension `.ts`, pas d'alias
 * `@/`, pas d'`enum`, et `import type` pour ce qui n'est qu'un type.
 */
import { absoluteUrl } from "../site.ts";

export const SITE_NAME = "DocuSûr";

/** Ce dont le référencement a besoin d'un outil — sans icône ni couleur. */
export interface SeoTool {
  id: string;
  name: string;
  description: string;
  category: string;
}

export type ChangeFreq = "daily" | "weekly" | "monthly" | "yearly";

export interface StaticPage {
  path: string;
  title: string;
  description: string;
  /** Titre affiché dans le HTML statique, avant le démarrage de l'application. */
  heading: string;
  changefreq: ChangeFreq;
  priority: number;
  /** Fichiers dont la date de dernier commit donne le `lastmod` du sitemap. */
  sources: string[];
}

export type RouteKind = "home" | "tools" | "tool" | "page" | "not-found";

export interface ResolvedRoute {
  kind: RouteKind;
  /** Chemin normalisé, sans barre finale (sauf la racine). */
  path: string;
  /** Adresse canonique absolue, sur le domaine de production. */
  url: string;
  title: string;
  description: string;
  heading: string;
  robots: string;
  indexable: boolean;
  changefreq: ChangeFreq;
  priority: number;
  sources: string[];
  tool?: SeoTool;
}

const HOME: StaticPage = {
  path: "/",
  title: "DocuSûr — La boîte à outils documents 100 % locale : PDF, images, Office",
  description:
    "Près de 70 outils gratuits pour vos PDF, images et documents Word, Excel, PowerPoint : fusionner, convertir, compresser, numériser, protéger. Tout se passe dans votre navigateur, sans compte ni téléversement.",
  heading: "DocuSûr, la boîte à outils documents qui traite tout sur votre appareil",
  changefreq: "weekly",
  priority: 1,
  sources: ["src/pages/Index.tsx", "src/constants/tools.ts"],
};

export const TOOLS_PATH = "/outils";

/** Pages fixes du site. Les pages d'outils sont dérivées de la liste d'outils. */
export const STATIC_PAGES: readonly StaticPage[] = [
  HOME,
  {
    path: TOOLS_PATH,
    title: "Tous les outils : PDF, images, Office — 100 % local | DocuSûr",
    description:
      "Fusionner, convertir, compresser, numériser, protéger, caviarder : tous les outils de DocuSûr pour PDF, images et documents Office, exécutés dans votre navigateur.",
    heading: "Tous les outils DocuSûr",
    changefreq: "weekly",
    priority: 0.9,
    sources: ["src/pages/ToolsPage.tsx", "src/constants/tools.ts"],
  },
  {
    path: "/securite",
    title: "Sécurité — vos fichiers ne quittent pas votre appareil | DocuSûr",
    description:
      "Comment DocuSûr traite vos documents : dans votre navigateur, sans téléversement, sans compte ni traceur. Ce qui est conservé, et ce qui ne l'est pas.",
    heading: "Sécurité : vos fichiers ne quittent pas votre appareil",
    changefreq: "monthly",
    priority: 0.6,
    sources: ["src/pages/SecurityPage.tsx"],
  },
  {
    path: "/tarifs",
    title: "Tarifs — gratuit, sans compte | DocuSûr",
    description: "DocuSûr est gratuit et sans inscription. Aucun paiement n'est proposé sur le site.",
    heading: "Tarifs : gratuit, sans compte",
    changefreq: "monthly",
    priority: 0.5,
    sources: ["src/pages/TarifsPage.tsx"],
  },
  {
    path: "/a-propos",
    title: "À propos — une boîte à outils documents conçue à Lyon | DocuSûr",
    description: "DocuSûr est conçu et édité par KAYZEN, agence web à Lyon. Un principe : vos documents restent chez vous.",
    heading: "À propos de DocuSûr",
    changefreq: "monthly",
    priority: 0.5,
    sources: ["src/pages/AboutPage.tsx"],
  },
  {
    path: "/licences",
    title: "Licences open source | DocuSûr",
    description: "Les bibliothèques open source sur lesquelles DocuSûr s'appuie, et leurs licences.",
    heading: "Licences open source",
    changefreq: "monthly",
    priority: 0.3,
    sources: ["src/pages/LicencesPage.tsx"],
  },
  {
    path: "/politique-de-confidentialite",
    title: "Politique de confidentialité | DocuSûr",
    description:
      "Ce que DocuSûr enregistre, et où : vos fichiers restent dans votre navigateur ; seuls vos réglages et un historique d'une heure sont conservés sur votre appareil.",
    heading: "Politique de confidentialité",
    changefreq: "yearly",
    priority: 0.3,
    sources: ["src/pages/PolitiqueConfidentialitePage.tsx"],
  },
  {
    path: "/mentions-legales",
    title: "Mentions légales | DocuSûr",
    description: "Éditeur, directeur de la publication et hébergeur du site DocuSûr.",
    heading: "Mentions légales",
    changefreq: "yearly",
    priority: 0.2,
    sources: ["src/pages/MentionsLegalesPage.tsx", "src/lib/site.ts"],
  },
  {
    path: "/cgv",
    title: "Conditions générales d'utilisation | DocuSûr",
    description: "Conditions d'utilisation du service DocuSûr : accès gratuit, fonctionnement local, limites des outils.",
    heading: "Conditions générales d'utilisation",
    changefreq: "yearly",
    priority: 0.2,
    sources: ["src/pages/CgvPage.tsx"],
  },
];

export const DEFAULT_META = { title: HOME.title, description: HOME.description };

export const NOT_FOUND_META = {
  title: "Page introuvable | DocuSûr",
  description: "Cette adresse ne correspond à aucune page de DocuSûr. Tous les outils restent accessibles depuis la liste complète.",
  heading: "Cette page n'existe pas.",
};

const INDEX = "index, follow";
const NOINDEX = "noindex, follow";

/** `/outils/fusionner/` et `/outils/fusionner` désignent la même page. */
export function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/)[0];
  const trimmed = withoutQuery.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function toolPath(id: string): string {
  return `${TOOLS_PATH}/${id}`;
}

/** Titre et description d'une page d'outil. */
export function toolMeta(tool: SeoTool): { title: string; description: string } {
  return {
    title: `${tool.name} — 100 % local | ${SITE_NAME}`,
    description: `${tool.name} : ${tool.description} Traitement dans votre navigateur, sans téléversement, gratuit.`,
  };
}

function fromStaticPage(page: StaticPage): ResolvedRoute {
  return {
    kind: page.path === "/" ? "home" : page.path === TOOLS_PATH ? "tools" : "page",
    path: page.path,
    url: absoluteUrl(page.path),
    title: page.title,
    description: page.description,
    heading: page.heading,
    robots: INDEX,
    indexable: true,
    changefreq: page.changefreq,
    priority: page.priority,
    sources: page.sources,
  };
}

function fromTool(tool: SeoTool): ResolvedRoute {
  const path = toolPath(tool.id);
  return {
    kind: "tool",
    path,
    url: absoluteUrl(path),
    ...toolMeta(tool),
    heading: tool.name,
    robots: INDEX,
    indexable: true,
    changefreq: "monthly",
    priority: 0.8,
    sources: ["src/constants/tools.ts", "src/pages/ToolPage.tsx"],
    tool,
  };
}

/** Route « introuvable » : jamais indexée, absente du sitemap. */
export function notFoundRoute(pathname = "/404"): ResolvedRoute {
  const path = normalizePath(pathname);
  return {
    kind: "not-found",
    path,
    url: absoluteUrl(path),
    ...NOT_FOUND_META,
    robots: NOINDEX,
    indexable: false,
    changefreq: "yearly",
    priority: 0,
    sources: [],
  };
}

/**
 * Métadonnées de l'adresse demandée. Un identifiant d'outil inconnu
 * (`/outils/nimporte-quoi`) est une page introuvable, pas une page d'outil.
 */
export function resolveRoute(pathname: string, tools: readonly SeoTool[]): ResolvedRoute {
  const path = normalizePath(pathname);
  const page = STATIC_PAGES.find((candidate) => candidate.path === path);
  if (page) return fromStaticPage(page);

  const prefix = `${TOOLS_PATH}/`;
  if (path.startsWith(prefix)) {
    const id = path.slice(prefix.length);
    const tool = tools.find((candidate) => candidate.id === id);
    if (tool) return fromTool(tool);
  }
  return notFoundRoute(path);
}

/** Toutes les pages indexables : celles du sitemap et du prérendu. */
export function allRoutes(tools: readonly SeoTool[]): ResolvedRoute[] {
  return [...STATIC_PAGES.map(fromStaticPage), ...tools.map(fromTool)];
}

/** Catégories dans leur ordre d'apparition, chacune avec ses outils. */
export function groupByCategory(tools: readonly SeoTool[]): { category: string; tools: SeoTool[] }[] {
  const order: string[] = [];
  for (const tool of tools) {
    if (!order.includes(tool.category)) order.push(tool.category);
  }
  return order.map((category) => ({ category, tools: tools.filter((tool) => tool.category === category) }));
}
