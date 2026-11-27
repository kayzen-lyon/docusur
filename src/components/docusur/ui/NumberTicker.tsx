import { useLayoutEffect, useRef, useState } from "react";

const DURATION_MS = 1200;

/**
 * Compteur qui monte jusqu'à sa valeur quand il entre à l'écran (inspiré du
 * « Number Ticker » de Magic UI). La valeur finale est toujours celle du
 * texte : sans IntersectionObserver, avec « réduire les animations » ou pour
 * une valeur non entière (« 1,5 Go »), elle s'affiche telle quelle.
 * Les lecteurs d'écran ne lisent que la valeur finale.
 */
export function NumberTicker({ value }: { value: string }) {
  const match = /^(\d+)(\s.*)?$/.exec(value);
  const target = match ? Number(match[1]) : Number.NaN;
  const suffix = match?.[2] ?? "";
  const ref = useRef<HTMLSpanElement>(null);
  // null : valeur finale affichée.
  const [current, setCurrent] = useState<number | null>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !Number.isFinite(target) || target === 0) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    setCurrent(0);
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / DURATION_MS);
        const eased = 1 - (1 - progress) ** 3;
        setCurrent(progress >= 1 ? null : Math.round(eased * target));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target]);

  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden="true">{current === null ? value : `${current}${suffix}`}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
