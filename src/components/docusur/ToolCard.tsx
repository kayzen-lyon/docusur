import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { categoryStyle } from "@/lib/ux/category-style";
import { isPremiumEnabled, isPremiumOnlyTool } from "@/lib/premium/plans";
import { PremiumBadge } from "./premium/PremiumBadge";
import { FavoriteButton } from "./tool/FavoriteButton";

interface ToolCardProps {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  /** Couleur propre à l'outil, utilisée seulement quand la catégorie est inconnue. */
  color: string;
  /** Catégorie : fixe la teinte du pictogramme, identique sur tout le site. */
  category?: string;
  showFavorite?: boolean;
}

export function ToolCard({ id, name, description, icon: Icon, color, category, showFavorite = true }: ToolCardProps) {
  const style = category ? categoryStyle(category) : null;
  // Pastille « Premium » : seulement si l'offre est ouverte et l'outil réservé.
  const premiumOnly = isPremiumEnabled() && isPremiumOnlyTool(id);

  return (
    <div className="group relative h-full">
      <Link
        to={`/outils/${id}`}
        className="flex h-full flex-col items-center gap-3 rounded-2xl border border-border bg-card p-5 text-center shadow-e1 transition-[transform,box-shadow,border-color] duration-300 ease-apple hover:-translate-y-1 hover:border-primary/40 hover:shadow-e3 focus-visible:border-primary focus-visible:shadow-e3 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-xl transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground ${
            style ? `${style.tint} ${style.text}` : `bg-secondary ${color}`
          }`}
        >
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <span className="space-y-1">
          <span className="block font-display text-sm font-bold leading-snug text-navy transition-colors group-hover:text-primary">
            {name}
          </span>
          {premiumOnly && (
            <span className="block">
              <PremiumBadge srLabel="Outil réservé à l'offre Premium" />
            </span>
          )}
          <span className="block text-xs leading-relaxed text-muted-foreground line-clamp-2">{description}</span>
        </span>
        {style && category && (
          <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-muted-foreground">
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
            {category}
          </span>
        )}
      </Link>
      {/* Frère du lien, pas son enfant : un bouton dans un lien est invalide et inatteignable au clavier. */}
      {showFavorite && <FavoriteButton toolId={id} toolName={name} className="absolute right-1 top-1" />}
    </div>
  );
}
