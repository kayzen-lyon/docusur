/**
 * Fabrique le HTML statique d'une route à partir de la coquille produite par
 * Vite : balises d'en-tête propres à la page, données structurées, et un
 * contenu lisible sans JavaScript à l'intérieur de `#root`.
 *
 * Ce contenu n'est pas « hydraté » : `createRoot().render()` vide `#root` et
 * le remplace au démarrage de l'application. Il n'y a donc aucun risque
 * d'écart d'hydratation — le HTML statique sert aux robots qui n'exécutent
 * pas JavaScript et à l'affichage avant le chargement du script.
 *
 * Fonctions pures, sans accès disque : `scripts/prerender.mjs` s'occupe des
 * fichiers, les tests de ce dossier vérifient le rendu.
 */
import { serializeJsonLd, structuredDataFor } from "./jsonld.ts";
import { SITE_NAME, STATIC_PAGES, TOOLS_PATH, groupByCategory, toolPath, toolPricingSentence } from "./routes.ts";
import type { ResolvedRoute, SeoTool } from "./routes.ts";
import { FAMILIES, findFamily } from "./families.ts";
import type { ToolFamily } from "./families.ts";
import { METIERS, METIERS_PATH, findMetier, metierPath } from "./metiers.ts";

export const JSONLD_MARKER = 'data-seo="jsonld"';
export const FALLBACK_MARKER = 'data-prerender="fallback"';
const EMPTY_ROOT = '<div id="root"></div>';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function insertBeforeHeadEnd(html: string, tag: string): string {
  if (!html.includes("</head>")) throw new Error("Prérendu : balise </head> introuvable dans la coquille.");
  return html.replace("</head>", `    ${tag}\n  </head>`);
}

/** Remplace la balise si elle existe, sinon l'ajoute à la fin de l'en-tête. */
function upsertTag(html: string, pattern: RegExp, tag: string): string {
  return pattern.test(html) ? html.replace(pattern, () => tag) : insertBeforeHeadEnd(html, tag);
}

function setMeta(html: string, attribute: "name" | "property", key: string, content: string): string {
  const pattern = new RegExp(`<meta\\s+${attribute}="${key.replace(/[.:]/g, "\\$&")}"[^>]*>`, "i");
  return upsertTag(html, pattern, `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`);
}

/** Titre, description, canonique, Open Graph, Twitter, robots et JSON-LD. */
export function applyHead(shell: string, route: ResolvedRoute, tools: readonly SeoTool[]): string {
  let html = upsertTag(shell, /<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(route.title)}</title>`);
  html = setMeta(html, "name", "description", route.description);
  html = setMeta(html, "name", "robots", route.robots);
  html = upsertTag(html, /<link\s+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${escapeHtml(route.url)}" />`);
  html = setMeta(html, "property", "og:url", route.url);
  html = setMeta(html, "property", "og:title", route.title);
  html = setMeta(html, "property", "og:description", route.description);
  html = setMeta(html, "name", "twitter:title", route.title);
  html = setMeta(html, "name", "twitter:description", route.description);

  html = html.replace(/\s*<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, "");
  // Une seule langue publiée : la page se désigne elle-même en français et comme version par défaut.
  html = html.replace(/[ \t]*<link\s+rel="alternate"\s+hreflang="[^"]*"[^>]*>[ \t]*\r?\n?/gi, "");
  if (route.robots.startsWith("index")) {
    const url = escapeHtml(route.url);
    html = insertBeforeHeadEnd(
      html,
      `<link rel="alternate" hreflang="fr" href="${url}" />\n    <link rel="alternate" hreflang="x-default" href="${url}" />`,
    );
  }
  const jsonLd = serializeJsonLd(structuredDataFor(route, tools));
  return jsonLd ? insertBeforeHeadEnd(html, `<script type="application/ld+json" ${JSONLD_MARKER}>${jsonLd}</script>`) : html;
}

function link(path: string, label: string): string {
  return `<a href="${escapeHtml(path)}">${escapeHtml(label)}</a>`;
}

function toolItems(tools: readonly SeoTool[]): string {
  return tools
    .map((tool) => `<li>${link(toolPath(tool.id), tool.name)} — ${escapeHtml(tool.description)}</li>`)
    .join("");
}

function toolsByCategory(tools: readonly SeoTool[]): string {
  return groupByCategory(tools)
    .map((group) => {
      const family = findFamily(group.category);
      const title = family ? link(family.path, family.heading) : escapeHtml(group.category);
      return `<h2>${title}</h2><ul>${toolItems(group.tools)}</ul>`;
    })
    .join("");
}

/** Page d'une famille : ses outils, ses questions fréquentes, les autres familles. */
function familyBody(family: ToolFamily, tools: readonly SeoTool[]): string {
  const own = tools.filter((tool) => tool.category === family.name);
  const faq = family.faq.map((f) => `<h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p>`).join("");
  const others = FAMILIES.filter((other) => other.path !== family.path)
    .map((other) => `<li>${link(other.path, other.heading)} — ${escapeHtml(other.blurb)}</li>`)
    .join("");
  return `<ul>${toolItems(own)}</ul><h2>Questions fréquentes</h2>${faq}<h2>Autres familles d'outils</h2><ul>${others}</ul>`;
}

function siteLinks(currentPath: string): string {
  const items = STATIC_PAGES.filter((page) => page.path !== currentPath)
    .map((page) => `<li>${link(page.path, page.path === "/" ? `Accueil ${SITE_NAME}` : page.heading)}</li>`)
    .join("");
  return `<nav aria-label="Pages du site"><ul>${items}</ul></nav>`;
}

/** Mode d'emploi et FAQ de l'outil : le texte que l'internaute lit avant de déposer un fichier. */
function toolHelp(tool: SeoTool): string {
  const help = tool.help;
  if (!help) return "";
  const steps = help.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("");
  const faq = help.faq
    .map((entry) => `<h3>${escapeHtml(entry.question)}</h3><p>${escapeHtml(entry.answer)}</p>`)
    .join("");
  return `<h2>Comment ça marche</h2><ol>${steps}</ol>${faq ? `<h2>Questions fréquentes</h2>${faq}` : ""}`;
}

/** Contenu d'une page métier : sections, liens vers les outils, limites, FAQ, autres métiers. */
function metierBody(path: string, tools: readonly SeoTool[]): string {
  const others = (slug?: string) => METIERS.filter((m) => m.slug !== slug)
    .map((m) => `<li>${link(metierPath(m.slug), m.heading)}</li>`).join("");
  if (path === METIERS_PATH) {
    return `<ul>${METIERS.map((m) => `<li>${link(metierPath(m.slug), m.heading)} — ${escapeHtml(m.description)}</li>`).join("")}</ul>`;
  }
  const metier = findMetier(path.slice(METIERS_PATH.length + 1));
  if (!metier) return "";
  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  const sections = metier.sections.map((section) => {
    const items = section.tools.map((id) => byId.get(id)).filter((tool): tool is SeoTool => Boolean(tool));
    return `<h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.text)}</p><ul>${toolItems(items)}</ul>`;
  }).join("");
  const limits = `<h2>Ce que DocuSûr ne fait pas</h2><ul>${metier.limits.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`;
  const faq = `<h2>Questions fréquentes</h2>${metier.faq.map((f) => `<h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p>`).join("")}`;
  return `<p>${escapeHtml(metier.intro)}</p>${sections}${limits}${faq}<h2>Autres métiers</h2><ul>${others(metier.slug)}</ul>`;
}

function body(route: ResolvedRoute, tools: readonly SeoTool[]): string {
  if (route.kind === "page" && (route.path === METIERS_PATH || route.path.startsWith(`${METIERS_PATH}/`))) {
    return metierBody(route.path, tools);
  }
  switch (route.kind) {
    case "home":
    case "tools":
      return toolsByCategory(tools);
    case "family":
      return route.family ? familyBody(route.family, tools) : "";
    case "tool": {
      const tool = route.tool;
      if (!tool) return "";
      const related = tools.filter((other) => other.category === tool.category && other.id !== tool.id);
      const intro = `<p>Le traitement a lieu dans votre navigateur : le fichier n'est pas téléversé. ${escapeHtml(toolPricingSentence(tool))}</p>`;
      const suggestions = related.length
        ? `<h2>Outils de la même catégorie (${escapeHtml(tool.category)})</h2><ul>${toolItems(related)}</ul>`
        : "";
      const metiers = METIERS.filter((m) => m.sections.some((section) => section.tools.includes(tool.id)));
      const usedBy = metiers.length
        ? `<h2>Par métier</h2><ul>${metiers.map((m) => `<li>${link(metierPath(m.slug), m.heading)}</li>`).join("")}</ul>`
        : "";
      return `${intro}${toolHelp(tool)}${suggestions}${usedBy}<p>${link(TOOLS_PATH, "Voir tous les outils")}</p>`;
    }
    case "not-found":
      return `<p>${link(TOOLS_PATH, "Voir tous les outils")}</p>`;
    default:
      return "";
  }
}

/** Lien d'évitement du contenu statique : mêmes classes que celui de `Layout.tsx`. */
const SKIP_LINK =
  '<a href="#contenu" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:font-display focus:text-sm focus:font-semibold focus:text-primary-foreground">Aller au contenu</a>';

/** Contenu statique de `#root`, remplacé au démarrage de l'application. */
export function renderFallback(route: ResolvedRoute, tools: readonly SeoTool[], mainHtml?: string): string {
  // Pages légales : le corps vient du rendu serveur de la vraie page (titre H1 compris).
  const main = mainHtml
    ? mainHtml
    : `<h1>${escapeHtml(route.heading)}</h1><p>${escapeHtml(route.description)}</p>${body(route, tools)}`;
  return [
    `<div ${FALLBACK_MARKER} style="max-width:48rem;margin:0 auto;padding:3rem 1.5rem">`,
    SKIP_LINK,
    `<main id="contenu" tabindex="-1">`,
    main,
    "</main>",
    siteLinks(route.path),
    "</div>",
  ].join("");
}

/** Page statique complète d'une route, à partir de la coquille vide. */
export function renderPage(
  shell: string,
  route: ResolvedRoute,
  tools: readonly SeoTool[],
  mainHtml?: string,
): string {
  if (!shell.includes(EMPTY_ROOT)) throw new Error(`Prérendu : ${EMPTY_ROOT} introuvable dans la coquille.`);
  const withHead = applyHead(shell, route, tools);
  return withHead.replace(EMPTY_ROOT, () => `<div id="root">${renderFallback(route, tools, mainHtml)}</div>`);
}

/**
 * Coquille servie par le service worker pour toute navigation : `#root` vide,
 * jamais indexée. `Seo.tsx` pose les vraies balises dès le montage.
 */
export function renderShell(shell: string): string {
  return setMeta(shell, "name", "robots", "noindex, follow");
}
