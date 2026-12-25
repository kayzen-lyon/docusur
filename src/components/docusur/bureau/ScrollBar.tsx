import { useEffect, useRef } from "react";

const MINIMUM = 40;

/**
 * Barre de défilement posée sur la page, sous la barre de titre. Celle du
 * navigateur prendrait la largeur du bouton Fermer. Le clavier, la molette et
 * les lecteurs d'écran passent par le défilement normal de la page.
 */
export function ScrollBar() {
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const grip = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const draw = () => {
      frame = 0;
      if (!track.current || !thumb.current) return;
      const range = root.scrollHeight - window.innerHeight;
      track.current.hidden = range <= 1;
      if (range <= 1) return;
      const height = track.current.clientHeight;
      const size = Math.max(MINIMUM, (height * window.innerHeight) / root.scrollHeight);
      thumb.current.style.height = `${size}px`;
      thumb.current.style.transform = `translateY(${(window.scrollY / range) * (height - size)}px)`;
    };
    const plan = () => { frame ||= requestAnimationFrame(draw); };
    const observer = new ResizeObserver(plan);
    observer.observe(document.body);
    window.addEventListener("scroll", plan, { passive: true });
    window.addEventListener("resize", plan);
    plan();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", plan);
      window.removeEventListener("resize", plan);
    };
  }, []);

  const scrollTo = (pointer: number) => {
    if (!track.current || !thumb.current || grip.current === null) return;
    const box = track.current.getBoundingClientRect();
    const free = box.height - thumb.current.offsetHeight;
    const share = Math.min(1, Math.max(0, (pointer - box.top - grip.current) / free));
    window.scrollTo({ top: share * (document.documentElement.scrollHeight - window.innerHeight), behavior: "instant" });
  };

  return (
    <div
      ref={track}
      className="barre-defilement no-print"
      aria-hidden="true"
      onPointerDown={(event) => {
        if (event.button !== 0 || !thumb.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const box = thumb.current.getBoundingClientRect();
        const onThumb = event.clientY >= box.top && event.clientY <= box.bottom;
        grip.current = onThumb ? event.clientY - box.top : box.height / 2;
        scrollTo(event.clientY);
      }}
      onPointerMove={(event) => scrollTo(event.clientY)}
      onPointerUp={() => { grip.current = null; }}
      onPointerCancel={() => { grip.current = null; }}
    >
      <div ref={thumb} />
    </div>
  );
}
