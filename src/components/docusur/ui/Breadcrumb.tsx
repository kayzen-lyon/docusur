import { Link } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";

interface BreadcrumbProps {
  /** Libellé de la page courante (dernier maillon, non cliquable). */
  current: string;
  className?: string;
}

/** Fil d'Ariane à deux niveaux : Accueil › page courante. */
export function Breadcrumb({ current, className = "" }: BreadcrumbProps) {
  return (
    <nav aria-label="Fil d'Ariane" className={`no-print ${className}`.trim()}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        <li>
          <Link
            to="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-semibold transition-colors hover:text-primary"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Accueil
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="h-3.5 w-3.5" />
        </li>
        <li aria-current="page" className="font-semibold text-navy">
          {current}
        </li>
      </ol>
    </nav>
  );
}
