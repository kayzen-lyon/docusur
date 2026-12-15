import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface InViewGroupProps {
  as?: "div" | "footer" | "section";
  className?: string;
  rootMargin?: string;
  children: ReactNode;
}

/** Délai de chorégraphie d'un enfant `.rv-clip` / `.rv-pop`, en secondes (lu par src/styles/chrome.css). */
export const delayVar = (seconds: number): CSSProperties => ({ "--d": `${seconds}s` }) as CSSProperties;

/**
 * Déclencheur de révélation au défilement, comme celui de www : pose
 * `data-inview="false"` puis `"true"` sur son élément ; ses descendants
 * `.rv-clip` et `.rv-pop` attendent puis s'animent, une seule fois.
 *
 * Garanties : avant le montage, aucun attribut (le HTML prérendu est entièrement
 * visible) ; un groupe déjà à l'écran au chargement n'est jamais masqué ; avec
 * « réduire les animations » ou sans IntersectionObserver, rien n'est masqué.
 */
export function InViewGroup({ as: Tag = "div", className, rootMargin = "0px 0px -6% 0px", children }: InViewGroupProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState<boolean | null>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (node.getBoundingClientRect().top < window.innerHeight) return;
    setInView(false);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin]);

  const Element = Tag as "div";
  return (
    <Element ref={ref} className={className} data-inview={inView === null ? undefined : inView ? "true" : "false"}>
      {children}
    </Element>
  );
}
