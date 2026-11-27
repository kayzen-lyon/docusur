import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { tools } from "@/constants/tools";
import { serializeJsonLd, structuredDataFor } from "@/lib/seo/jsonld";
import { resolveRoute } from "@/lib/seo/routes";

function upsert<T extends HTMLElement>(selector: string, create: () => T): T {
  const existing = document.head.querySelector<T>(selector);
  if (existing) return existing;
  const element = create();
  document.head.appendChild(element);
  return element;
}

function setMeta(attribute: "name" | "property", key: string, content: string) {
  upsert(`meta[${attribute}="${key}"]`, () => {
    const meta = document.createElement("meta");
    meta.setAttribute(attribute, key);
    return meta;
  }).setAttribute("content", content);
}

const JSONLD_SELECTOR = 'script[type="application/ld+json"][data-seo="jsonld"]';

/** Un seul bloc JSON-LD géré ici : celui du prérendu est réutilisé, pas doublé. */
function setJsonLd(json: string) {
  if (!json) {
    document.head.querySelector(JSONLD_SELECTOR)?.remove();
    return;
  }
  upsert(JSONLD_SELECTOR, () => {
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.dataset.seo = "jsonld";
    return script;
  }).textContent = json;
}

/**
 * Balises propres à la route courante : titre, description, adresse
 * canonique, indexation et données structurées.
 *
 * Les valeurs viennent de `src/lib/seo/routes.ts`, la même source que le
 * HTML statique écrit au build (`scripts/prerender.mjs`) : ce que voit un
 * robot sans JavaScript et ce que pose ce composant sont donc identiques.
 * Une adresse inconnue — y compris un identifiant d'outil inexistant —
 * reçoit `noindex`.
 */
export function Seo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const route = resolveRoute(pathname, tools);

    document.title = route.title;
    upsert('link[rel="canonical"]', () => {
      const link = document.createElement("link");
      link.rel = "canonical";
      return link;
    }).setAttribute("href", route.url);
    setMeta("name", "robots", route.robots);
    setMeta("name", "description", route.description);
    setMeta("property", "og:url", route.url);
    setMeta("property", "og:title", route.title);
    setMeta("property", "og:description", route.description);
    setMeta("name", "twitter:title", route.title);
    setMeta("name", "twitter:description", route.description);
    setJsonLd(serializeJsonLd(structuredDataFor(route, tools)));

    // Page d'outil : la FAQ du JSON-LD dépend de la configuration de l'outil,
    // chargée à part (même morceau que la page d'outil) pour ne pas alourdir l'accueil.
    const tool = route.tool;
    if (route.kind !== "tool" || !tool) return;
    let current = true;
    import("@/lib/ux/tool-help-seo").then(({ toolHelpContent }) => {
      const help = toolHelpContent(tool.id);
      if (current && help) setJsonLd(serializeJsonLd(structuredDataFor({ ...route, tool: { ...tool, help } }, tools)));
    }).catch(() => {
      /* Sans FAQ, les données structurées de base restent en place. */
    });
    return () => {
      current = false;
    };
  }, [pathname]);

  return null;
}
