import { Link } from "react-router-dom";
import { Crown } from "lucide-react";
import { usePremium } from "@/hooks/use-premium";

/**
 * Pastille « Premium » de l'en-tête : visible seulement quand une licence est
 * active sur l'appareil ; mène à l'espace Premium. Rien n'est rendu si l'offre
 * est désactivée ou si aucune licence n'est active.
 */
export default function PremiumHeaderLink() {
  const { enabled, premium } = usePremium();
  if (!enabled || !premium) return null;
  return (
    <Link
      to="/premium"
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 font-display text-xs font-bold uppercase tracking-[0.08em] text-primary transition-colors hover:border-primary"
      title="Premium est actif sur cet appareil"
    >
      <Crown className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline" aria-hidden="true">Premium</span>
      <span className="sr-only">Premium actif — ouvrir l'espace Premium</span>
    </Link>
  );
}
