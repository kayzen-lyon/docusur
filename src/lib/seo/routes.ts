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
import { PREMIUM_ONLY_TOOLS, PRICES } from "../premium/plans.ts";
import { absoluteUrl } from "../site.ts";

export const SITE_NAME = "DocuSûr";

/**
 * L'offre Premium est-elle ouverte ? Même drapeau que `isPremiumEnabled()`
 * (lib/premium/plans.ts), lu aux deux endroits où ce fichier s'exécute :
 * `import.meta.env` dans l'application (Vite), `process.env` dans les scripts
 * de build (Node). Drapeau absent : toutes les métadonnées sont inchangées.
 */
export function seoPremiumEnabled(): boolean {
  const fromVite: unknown = import.meta.env?.VITE_PREMIUM_ENABLED;
  const node = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (fromVite ?? node?.env?.VITE_PREMIUM_ENABLED) === "true";
}

const PREMIUM = seoPremiumEnabled();

/** Mode d'emploi et questions fréquentes d'un outil, déduits de sa configuration. */
export interface ToolHelpContent {
  steps: string[];
  faq: { question: string; answer: string }[];
}

/** Ce dont le référencement a besoin d'un outil — sans icône ni couleur. */
export interface SeoTool {
  id: string;
  name: string;
  description: string;
  category: string;
  /** Présent au prérendu, et dans le navigateur une fois la configuration chargée. */
  help?: ToolHelpContent;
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

/** `private` : page de l'application non indexée (espace Premium), hors sitemap. */
export type RouteKind = "home" | "tools" | "tool" | "page" | "private" | "not-found";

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
  title: "DocuSûr : outils PDF, images et Office 100 % locaux",
  description: PREMIUM
    ? "75 outils pour vos PDF, images et fichiers Office, gratuits avec des plafonds : fusionner, convertir, compresser, protéger. Tout se fait dans votre navigateur."
    : "75 outils gratuits pour vos PDF, images, Word, Excel et PowerPoint : fusionner, convertir, compresser, protéger. Tout se fait dans votre navigateur.",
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
    title: "Tous les outils PDF, images et Office | DocuSûr",
    description:
      "Fusionner, convertir, compresser, numériser, protéger, caviarder : tous les outils PDF, images et Office, exécutés dans votre navigateur.",
    heading: "Tous les outils DocuSûr",
    changefreq: "weekly",
    priority: 0.9,
    sources: ["src/pages/ToolsPage.tsx", "src/constants/tools.ts"],
  },
  {
    path: "/securite",
    title: "Sécurité : vos fichiers restent sur votre appareil | DocuSûr",
    description:
      "Comment DocuSûr traite vos documents : dans votre navigateur, sans téléversement, sans compte ni traceur. Ce qui est conservé, et ce qui ne l'est pas.",
    heading: "Sécurité : vos fichiers ne quittent pas votre appareil",
    changefreq: "monthly",
    priority: 0.6,
    sources: ["src/pages/SecurityPage.tsx"],
  },
  {
    path: "/automatisations",
    title: "Automatisations PDF : enchaînez vos outils | DocuSûr",
    description: "Enregistrez un enchaînement d'outils PDF et rejouez-le en un clic : tout s'exécute dans votre navigateur, vos fichiers ne le quittent pas.",
    heading: "Automatisations : enchaînez vos outils",
    changefreq: "monthly",
    priority: 0.6,
    sources: ["src/pages/AutomationsPage.tsx", "src/lib/automations/templates.ts"],
  },
  PREMIUM
    ? {
        path: "/tarifs",
        title: "Tarifs — gratuit avec des plafonds, ou Premium | DocuSûr",
        description: `Offre gratuite avec des plafonds, ou Premium à ${PRICES.monthly.label} (${PRICES.yearly.label}) : plafonds levés et reconnaissance de texte. Sans compte ; vos fichiers restent sur votre appareil.`,
        heading: "Tarifs : gratuit avec des plafonds, ou Premium",
        changefreq: "monthly",
        priority: 0.5,
        sources: ["src/pages/TarifsPremiumPage.tsx", "src/lib/premium/plans.ts"],
      }
    : {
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
    title: "À propos : des outils qui gardent vos fichiers | DocuSûr",
    description: "DocuSûr est conçu et édité par KAYZEN, agence web pour la France et l'Europe. Un principe : vos documents restent chez vous.",
    heading: "À propos de DocuSûr",
    changefreq: "monthly",
    priority: 0.5,
    sources: ["src/pages/AboutPage.tsx"],
  },
  {
    path: "/installer",
    title: "Installer DocuSûr : Windows, Mac, iPhone, Android | DocuSûr",
    description:
      "DocuSûr pour Windows et Android, installation sur Mac, iPhone et iPad. Tout fonctionne sans connexion : vos documents restent sur votre appareil.",
    heading: "Installer DocuSûr",
    changefreq: "monthly",
    priority: 0.6,
    sources: ["src/pages/InstallPage.tsx"],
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
    description: PREMIUM
      ? "Ce que DocuSûr enregistre, et où : vos fichiers restent dans votre navigateur ; réglages, historique d'une heure et clé de licence restent sur votre appareil. Paiement Premium traité par Stripe."
      : "Ce que DocuSûr enregistre, et où : vos fichiers restent dans votre navigateur ; seuls vos réglages et un historique d'une heure restent sur votre appareil.",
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
  PREMIUM
    ? {
        path: "/cgv",
        title: "Conditions générales d'utilisation et de vente | DocuSûr",
        description:
          "Conditions d'utilisation et de vente de DocuSûr : offre gratuite, abonnement Premium, prix, résiliation, droit de rétractation, fonctionnement local.",
        heading: "Conditions générales d'utilisation et de vente",
        changefreq: "yearly",
        priority: 0.2,
        sources: ["src/pages/CgvPage.tsx", "src/pages/legal/cgv-vente.tsx"],
      }
    : {
        path: "/cgv",
        title: "Conditions générales d'utilisation | DocuSûr",
        description: "Conditions d'utilisation du service DocuSûr : accès gratuit, fonctionnement local, limites des outils.",
        heading: "Conditions générales d'utilisation",
        changefreq: "yearly",
        priority: 0.2,
        sources: ["src/pages/CgvPage.tsx"],
      },
];

/** Pages de l'espace Premium : servies, jamais indexées, absentes du sitemap. */
export interface PrivatePage {
  path: string;
  title: string;
  description: string;
  heading: string;
}

export const PREMIUM_PATH = "/premium";
export const PREMIUM_ACTIVATION_PATH = "/premium/activation";

/** Vide quand l'offre est désactivée : ces adresses sont alors des pages introuvables. */
export const PRIVATE_PAGES: readonly PrivatePage[] = PREMIUM
  ? [
      {
        path: PREMIUM_PATH,
        title: "Espace Premium | DocuSûr",
        description: "État de votre licence Premium sur cet appareil, activation par clé de licence et gestion de l'abonnement.",
        heading: "Espace Premium",
      },
      {
        path: PREMIUM_ACTIVATION_PATH,
        title: "Activation de Premium | DocuSûr",
        description: "Activation de votre licence Premium après le paiement.",
        heading: "Activation de Premium",
      },
    ]
  : [];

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

/** Vrai si l'outil est réservé à Premium ET que l'offre est ouverte. */
export function isPaidTool(tool: Pick<SeoTool, "id">): boolean {
  return PREMIUM && PREMIUM_ONLY_TOOLS.includes(tool.id);
}

/** Phrase sur le prix d'un outil, dans le contenu statique de sa page. */
export function toolPricingSentence(tool: Pick<SeoTool, "id">): string {
  if (!PREMIUM) return "Gratuit, sans compte.";
  return isPaidTool(tool) ? "Outil réservé à l'offre Premium, sans compte." : "Gratuit avec des plafonds, sans compte.";
}

function toolDescriptionSuffix(tool: SeoTool): string {
  const local = "Traitement dans votre navigateur, sans téléversement";
  if (!PREMIUM) return `${local}, gratuit.`;
  return isPaidTool(tool) ? `${local}. Réservé à l'offre Premium.` : `${local}. Gratuit avec des plafonds.`;
}

/** Premier titre qui tient en 60 caractères (au-delà, les moteurs le tronquent). */
function fitTitle(candidates: string[]): string {
  return candidates.find((title) => title.length <= 60) ?? candidates[candidates.length - 1];
}

/** Titre et description d'une page d'outil. */
export function toolMeta(tool: SeoTool): { title: string; description: string } {
  // Les mots des recherches réelles : « gratuit » (s'il est vrai) et « sans téléversement ».
  const qualifier = isPaidTool(tool) ? "sans téléversement" : "gratuit, sans téléversement";
  return {
    title: fitTitle([`${tool.name} — ${qualifier} | ${SITE_NAME}`, `${tool.name} — sans téléversement | ${SITE_NAME}`, `${tool.name} | ${SITE_NAME}`]),
    description: `${tool.name} : ${tool.description} ${toolDescriptionSuffix(tool)}`,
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

function fromPrivatePage(page: PrivatePage): ResolvedRoute {
  return {
    kind: "private",
    path: page.path,
    url: absoluteUrl(page.path),
    title: page.title,
    description: page.description,
    heading: page.heading,
    robots: NOINDEX,
    indexable: false,
    changefreq: "yearly",
    priority: 0,
    sources: [],
  };
}

/** Pages servies mais non indexées (espace Premium) ; vide si l'offre est désactivée. */
export function privateRoutes(): ResolvedRoute[] {
  return PRIVATE_PAGES.map(fromPrivatePage);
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
  const privatePage = PRIVATE_PAGES.find((candidate) => candidate.path === path);
  if (privatePage) return fromPrivatePage(privatePage);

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
