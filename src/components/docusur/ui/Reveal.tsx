import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Phase = "idle" | "pending" | "in";

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Retard de l'animation, en millisecondes (cascade entre voisins). */
  delay?: number;
}

/**
 * Révélation au défilement. Le bloc n'est masqué que s'il se trouve sous la
 * ligne de flottaison au montage : ce qui est déjà à l'écran ne clignote
 * jamais, et sans IntersectionObserver (ou avec « réduire les animations »)
 * le contenu reste simplement visible.
 */
export function Reveal({ children, className = "", delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (node.getBoundingClientRect().top < window.innerHeight) return;

    setPhase("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPhase("in");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const phaseClass = phase === "pending" ? "reveal-pending" : phase === "in" ? "reveal-in" : "";
  const style = delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <div ref={ref} className={`${phaseClass} ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}
