import { Star } from "lucide-react";
import { useFavorites } from "@/hooks/use-tool-prefs";
import { toggleFavorite } from "@/lib/ux/tool-prefs";

interface FavoriteButtonProps {
  toolId: string;
  toolName: string;
  /** Affiche le libellé à côté de l'étoile (page d'outil) au lieu de l'étoile seule (carte). */
  withLabel?: boolean;
  className?: string;
}

/** Étoile de favori. L'état vit dans le localStorage : seul l'identifiant de l'outil est retenu. */
export function FavoriteButton({ toolId, toolName, withLabel = false, className = "" }: FavoriteButtonProps) {
  const active = useFavorites().includes(toolId);
  const label = active ? `Retirer ${toolName} des favoris` : `Ajouter ${toolName} aux favoris`;

  return (
    <button
      type="button"
      onClick={() => toggleFavorite(toolId)}
      aria-pressed={active}
      aria-label={withLabel ? undefined : label}
      title={label}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors ${
        active ? "text-primary" : "text-muted-foreground hover:text-primary"
      } ${withLabel ? "border border-border bg-card px-4 hover:border-primary" : "hover:bg-secondary"} ${className}`}
    >
      <Star className={`h-5 w-5 ${active ? "fill-current" : ""}`} aria-hidden="true" />
      {withLabel && (
        <span>
          {active ? "Favori" : "Ajouter aux favoris"}
          <span className="sr-only"> : {toolName}</span>
        </span>
      )}
    </button>
  );
}
