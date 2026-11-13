import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { absoluteUrl } from "@/lib/site";

function upsertLink(rel: string, href: string) {
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Balise canonique et `og:url` de la route courante, sur le domaine de
 * production. Sans elle, `docusur.vercel.app` et le domaine principal
 * servaient le même contenu sans indiquer lequel fait référence.
 */
export function Seo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const url = absoluteUrl(pathname);
    upsertLink("canonical", url);
    document.head.querySelector('meta[property="og:url"]')?.setAttribute("content", url);
  }, [pathname]);

  return null;
}
