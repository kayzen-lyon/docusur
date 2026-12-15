/**
 * Barre de progression de lecture, identique à celle de www : CSS pur
 * (`animation-timeline: scroll()`), aplat terracotta de 2 px, posée juste
 * sous le bandeau haut. Sans prise en charge de `animation-timeline`, ou
 * avec « réduire les animations », elle reste à zéro : le bouton « Haut de
 * page » porte alors seul l'indication de position.
 */
export function ScrollProgressBar() {
  return (
    <div
      className="scroll-progress-bar fixed left-0 right-0 top-[var(--topbanner-h)] z-[80] h-0.5 bg-primary"
      aria-hidden="true"
    />
  );
}
