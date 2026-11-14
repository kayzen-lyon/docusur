import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export interface Crumb {
  label: string;
  /** Absent pour la page courante. */
  to?: string;
}

/** Fil d'Ariane : Accueil › Outils › Catégorie › Outil. */
export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Fil d'Ariane" className="mb-6">
      <ol className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-x-1 min-w-0">
              {index > 0 && <ChevronRight className="w-3.5 h-3.5 shrink-0 text-border-strong" aria-hidden="true" />}
              {item.to && !last ? (
                <Link
                  to={item.to}
                  className="inline-flex min-h-11 items-center rounded-md px-1 font-medium underline-offset-4 transition-colors hover:text-primary hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className="inline-flex min-h-11 items-center px-1 font-semibold text-foreground truncate">
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
