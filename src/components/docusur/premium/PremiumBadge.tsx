import { Crown } from "lucide-react";

interface PremiumBadgeProps {
  className?: string;
  /** Texte lu par les lecteurs d'écran à la place du simple mot « Premium ». */
  srLabel?: string;
}

/** Pastille « Premium » : outil réservé, ou licence active. */
export function PremiumBadge({ className = "", srLabel }: PremiumBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-primary-foreground ${className}`.trim()}
    >
      <Crown className="h-3 w-3" aria-hidden="true" />
      {srLabel ? (
        <>
          <span aria-hidden="true">Premium</span>
          <span className="sr-only">{srLabel}</span>
        </>
      ) : (
        "Premium"
      )}
    </span>
  );
}
