import { Link } from "react-router-dom";
import { ArrowRight, Crown } from "lucide-react";
import type { PlanBlock } from "@/lib/premium/limits";

interface UpgradeNoticeProps {
  block: PlanBlock;
  /** Identifiant référencé par `aria-describedby` sur le bouton bloqué. */
  id?: string;
  /** Met l'encart en avant après une tentative de lancement. */
  emphasized?: boolean;
}

/**
 * Encart affiché quand un plafond de l'offre gratuite empêche une opération :
 * il dit quel plafond, de combien, et mène à la page des tarifs.
 */
export function UpgradeNotice({ block, id, emphasized = false }: UpgradeNoticeProps) {
  return (
    <div
      id={id}
      role="status"
      aria-live="polite"
      className={`rounded-2xl border bg-card p-5 shadow-e1 sm:p-6 ${emphasized ? "border-primary shadow-e2" : "border-primary/40"}`}
    >
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Crown className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-bold text-navy">{block.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-foreground">{block.message}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            En gratuit comme en Premium, vos fichiers sont traités dans votre navigateur et ne sont jamais envoyés.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/tarifs" className="btn btn-md btn-primary">
              Voir l'offre Premium <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/premium"
              className="inline-flex min-h-11 items-center font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
            >
              J'ai déjà une clé de licence
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
