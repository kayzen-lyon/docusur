import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { AGENCY_LINKS, FEATURED_APPS, GROUP_LINKS, QUOTE_LABEL } from "@/lib/group";
import { TOOL_CATEGORIES } from "./sections/categories";

export type MegaPanel = "tools" | "group";

interface MegaMenuProps {
  panel: MegaPanel;
  currentPath: string;
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

const TOOLS_PER_COLUMN = 4;
const GROUP_TITLE = "mb-3 font-display text-xs font-bold uppercase tracking-widest text-primary";
const ITEM =
  "block text-sm text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:text-foreground";

/**
 * Méga-menu de l'en-tête, même enveloppe que celui de www : panneau pleine
 * largeur suspendu à l'en-tête, colonnes à gauche, bandeau d'actions en bas.
 * Deux panneaux : « Outils » (les familles d'outils de DocuSûr) et « KAYZEN »
 * (le site de l'agence et les applications du groupe).
 */
export function MegaMenu({ panel, currentPath, onClose, onMouseEnter, onMouseLeave }: MegaMenuProps) {
  return (
    <div
      data-mega-menu=""
      id={`mega-${panel}`}
      className="mega-menu-active absolute left-0 top-full z-40 hidden w-full border-b border-border bg-popover shadow-e4 lg:block"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="mx-auto max-w-7xl px-6 py-8">
        {panel === "tools" ? (
          <div className="grid grid-cols-6 gap-6">
            {TOOL_CATEGORIES.map((category) => (
              <div key={category.name} role="group" aria-label={category.name}>
                <Link
                  to={category.path}
                  onClick={onClose}
                  className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
                >
                  <category.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {category.name}
                </Link>
                <ul className="space-y-2">
                  {category.tools.slice(0, TOOLS_PER_COLUMN).map((tool) => (
                    <li key={tool.id}>
                      <Link
                        to={`/outils/${tool.id}`}
                        onClick={onClose}
                        className={`${ITEM} ${currentPath === `/outils/${tool.id}` ? "font-semibold !text-primary" : ""}`}
                      >
                        {tool.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-10">
            <div role="group" aria-label="Le site KAYZEN">
              <p className={GROUP_TITLE}>Le site KAYZEN</p>
              <ul className="space-y-2.5">
                {AGENCY_LINKS.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className={ITEM}>
                      <span className="font-semibold text-foreground">{link.label}</span>
                      <span className="block text-xs">{link.desc}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div role="group" aria-label="Applications KAYZEN">
              <p className={GROUP_TITLE}>Applications KAYZEN</p>
              <ul className="grid grid-cols-4 gap-x-4 gap-y-4">
                {FEATURED_APPS.map((app) => (
                  <li key={app.id}>
                    <a href={app.href} target="_blank" rel="noopener noreferrer" className="group block">
                      <span className="block aspect-[16/10] overflow-hidden rounded-lg border border-border bg-muted">
                        <img
                          src={app.thumb}
                          alt=""
                          width={400}
                          height={225}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-top transition-transform duration-500 ease-apple group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </span>
                      <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-foreground">
                        {app.name}
                        <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span className="sr-only">(nouvel onglet)</span>
                      </span>
                      <span className="block text-xs text-muted-foreground">{app.blurb}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-border bg-secondary/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          {panel === "tools" ? (
            <Link to="/outils" onClick={onClose} className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-primary hover:underline">
              Voir les {tools.length} outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <a href={GROUP_LINKS.products} className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-primary hover:underline">
              Toutes les applications <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <a href={GROUP_LINKS.quote} className="btn btn-sm btn-primary">
            {QUOTE_LABEL}
          </a>
        </div>
      </div>
    </div>
  );
}
