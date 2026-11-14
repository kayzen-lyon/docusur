import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { absoluteUrl } from "@/lib/site";

interface PageMeta {
  title: string;
  description: string;
}

const DEFAULT_META: PageMeta = {
  title: "DocuSûr — La boîte à outils documents 100 % locale : PDF, images, Office",
  description:
    "Près de 70 outils gratuits pour vos PDF, images et documents Word, Excel, PowerPoint : fusionner, convertir, compresser, numériser, protéger. Tout se passe dans votre navigateur, sans compte ni téléversement.",
};

/** Titre et description de chaque page fixe. Les pages d'outils gèrent les leurs. */
const PAGES: Record<string, PageMeta> = {
  "/": DEFAULT_META,
  "/outils": {
    title: "Tous les outils : PDF, images, Office — 100 % local | DocuSûr",
    description:
      "Fusionner, convertir, compresser, numériser, protéger, caviarder : tous les outils de DocuSûr pour PDF, images et documents Office, exécutés dans votre navigateur.",
  },
  "/tarifs": {
    title: "Tarifs — gratuit, sans compte | DocuSûr",
    description: "DocuSûr est gratuit et sans inscription. Aucun paiement n'est proposé sur le site.",
  },
  "/securite": {
    title: "Sécurité — vos fichiers ne quittent pas votre appareil | DocuSûr",
    description:
      "Comment DocuSûr traite vos documents : dans votre navigateur, sans téléversement, sans compte ni traceur. Ce qui est conservé, et ce qui ne l'est pas.",
  },
  "/a-propos": {
    title: "À propos — une boîte à outils documents conçue à Lyon | DocuSûr",
    description: "DocuSûr est conçu et édité par KAYZEN, agence web à Lyon. Un principe : vos documents restent chez vous.",
  },
  "/mentions-legales": {
    title: "Mentions légales | DocuSûr",
    description: "Éditeur, directeur de la publication et hébergeur du site DocuSûr.",
  },
  "/cgv": {
    title: "Conditions générales d'utilisation | DocuSûr",
    description: "Conditions d'utilisation du service DocuSûr : accès gratuit, fonctionnement local, limites des outils.",
  },
  "/politique-de-confidentialite": {
    title: "Politique de confidentialité | DocuSûr",
    description:
      "Ce que DocuSûr enregistre, et où : vos fichiers restent dans votre navigateur ; seuls vos réglages et un historique d'une heure sont conservés sur votre appareil.",
  },
  "/licences": {
    title: "Licences open source | DocuSûr",
    description: "Les bibliothèques open source sur lesquelles DocuSûr s'appuie, et leurs licences.",
  },
};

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

/**
 * Balises propres à la route courante : titre, description, adresse
 * canonique sur le domaine de production, et `noindex` sur les pages
 * introuvables (le serveur répond 200 à toute adresse, application monopage
 * oblige : c'est cette balise qui évite leur indexation).
 */
export function Seo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname !== "/" ? pathname.replace(/\/+$/, "") : pathname;
    const url = absoluteUrl(path);
    const isTool = path.startsWith("/outils/");
    const known = PAGES[path];
    const notFound = !known && !isTool;

    upsert('link[rel="canonical"]', () => {
      const link = document.createElement("link");
      link.rel = "canonical";
      return link;
    }).setAttribute("href", url);
    setMeta("property", "og:url", url);
    setMeta("name", "robots", notFound ? "noindex, follow" : "index, follow");

    // Les pages d'outils posent elles-mêmes leur titre et leur description.
    if (isTool) return;
    const meta = notFound
      ? { title: "Page introuvable | DocuSûr", description: DEFAULT_META.description }
      : known;
    document.title = meta.title;
    setMeta("name", "description", meta.description);
    setMeta("property", "og:title", meta.title);
    setMeta("property", "og:description", meta.description);
    setMeta("name", "twitter:title", meta.title);
    setMeta("name", "twitter:description", meta.description);
  }, [pathname]);

  return null;
}
