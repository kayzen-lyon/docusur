import { isNativeApp } from "@/lib/native";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { tools } from "@/constants/tools";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { compatibleTools } from "@/lib/ux/file-intake";
import { setHandoff } from "@/lib/ux/handoff";

interface ContinueWithProps {
  /** Noms courants des fichiers produits : ils déterminent les outils compatibles. */
  names: string[];
  /** Fabrique les fichiers à transmettre, au moment du clic seulement. */
  getFiles: () => File[];
  currentToolId?: string;
}

const VISIBLE = 6;

/**
 * « Continuer avec un autre outil » : le résultat est remis à l'outil choisi
 * par la mémoire de l'onglet (voir handoff.ts), sans téléchargement
 * intermédiaire et sans rien écrire sur le disque.
 */
export function ContinueWith({ names, getFiles, currentToolId }: ContinueWithProps) {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const candidates = useMemo(
    () => compatibleTools(names.map((name) => ({ name })), tools, toolConfigs, currentToolId),
    [names, currentToolId],
  );

  if (candidates.length === 0) return null;
  const visible = showAll ? candidates : candidates.slice(0, VISIBLE);

  const go = (toolId: string) => {
    setHandoff(toolId, getFiles());
    navigate(`/outils/${toolId}`);
  };

  return (
    <section aria-labelledby="continuer-titre" className="rounded-xl bg-secondary p-4">
      <h3 id="continuer-titre" className="text-base">Continuer avec un autre outil</h3>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">
        {names.length > 1 ? `Les ${names.length} fichiers obtenus sont transmis` : "Le fichier obtenu est transmis"} directement
        {isNativeApp() ? "." : ", sans quitter l'onglet."}
      </p>
      <ul className="flex flex-wrap gap-2">
        {visible.map((tool) => (
          <li key={tool.id}>
            <button
              type="button"
              onClick={() => go(tool.id)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-strong/60 bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <tool.icon className="h-4 w-4" aria-hidden="true" />
              {tool.name}
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {candidates.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          aria-expanded={showAll}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {showAll ? "Afficher moins d'outils" : `Voir les ${candidates.length - VISIBLE} autres outils compatibles`}
        </button>
      )}
    </section>
  );
}
