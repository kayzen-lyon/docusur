import { ArrowRight } from "lucide-react";
import { GROUP_LINKS, PROMO, QUOTE_LABEL, isPromoActive } from "@/lib/group";

/**
 * Bandeau haut, identique à celui de www.kayzen-lyon.com.
 *
 * Hauteur verrouillée sur --topbanner-h (36 px) : le <main> et l'en-tête fixe
 * se positionnent à partir de ce jeton, un bandeau qui grandirait décalerait
 * toute la page. Sous 360 px de large, il est retiré et --topbanner-h vaut 0
 * (voir src/index.css).
 */
export function TopBanner() {
  const promoActive = isPromoActive();
  return (
    <aside
      className="fixed inset-x-0 top-0 z-[60] flex h-[var(--topbanner-h)] items-center overflow-hidden bg-navy-deep max-[359.98px]:hidden"
      aria-label="Offre en cours"
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-center gap-3 px-4 text-xs sm:px-6 md:text-sm">
        {promoActive && (
          <a
            href={GROUP_LINKS.pricing}
            className="relative inline-flex !min-h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gold-bright px-2.5 py-0.5 font-display font-bold text-navy-deep transition-colors after:absolute after:-inset-y-1.5 after:inset-x-0 hover:bg-white"
          >
            <span>−{PROMO.percent} %</span>
            <span className="hidden md:inline">Création de sites · {PROMO.endsLabel}</span>
            <span className="sr-only md:hidden">Création de sites · {PROMO.endsLabel}</span>
          </a>
        )}
        <span className="truncate text-white/85">
          <span className="hidden sm:inline">Devis gratuit, réponse sous 24 h — paiement en trois étapes</span>
          <span className="sm:hidden">Devis gratuit sous 24 h</span>
        </span>
        <a
          href={GROUP_LINKS.quote}
          className="relative inline-flex items-center gap-1 whitespace-nowrap font-display font-bold text-gold-bright underline decoration-gold-bright/40 underline-offset-4 transition-colors after:absolute after:-inset-x-1.5 after:-inset-y-2.5 hover:text-white hover:decoration-white"
        >
          {QUOTE_LABEL}
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
}
