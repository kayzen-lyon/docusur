import { Link } from "react-router-dom";
import type { Tool } from "@/constants/tools";
import { categoryStyle } from "@/lib/ux/category-style";
import { FavoriteButton } from "./tool/FavoriteButton";

interface ToolCardProps {
  tool: Tool;
  /** Affiche la famille : utile dans une liste qui en mélange plusieurs. */
  showCategory?: boolean;
  showFavorite?: boolean;
  /** Appelé juste avant l'ouverture de l'outil (transmission du fichier déjà choisi). */
  onOpen?: () => void;
}

/** Carte d'outil : pictogramme à la teinte de la famille, nom et description lisibles en entier. */
export function ToolCard({ tool, showCategory = false, showFavorite = true, onOpen }: ToolCardProps) {
  const style = categoryStyle(tool.category);
  return (
    <div className="group relative h-full">
      <Link
        to={`/outils/${tool.id}`}
        onClick={onOpen}
        className={`flex h-full items-start gap-3.5 rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-e2 motion-reduce:transition-none ${
          showFavorite ? "pr-12" : ""
        }`}
      >
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.tint} ${style.text}`}>
          <tool.icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block font-display text-[15px] font-bold leading-snug text-navy transition-colors group-hover:text-primary">
            {tool.name}
          </span>
          <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{tool.description}</span>
          {showCategory && <span className={`mt-1.5 block text-xs font-semibold ${style.text}`}>{tool.category}</span>}
        </span>
      </Link>
      {/* Frère du lien, pas son enfant : un bouton dans un lien est invalide et inatteignable au clavier. */}
      {showFavorite && <FavoriteButton toolId={tool.id} toolName={tool.name} className="absolute right-1 top-1.5" />}
    </div>
  );
}
