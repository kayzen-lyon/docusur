import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { tools } from "@/constants/tools";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { categoryStyle } from "@/lib/ux/category-style";
import { toolsForFiles } from "@/lib/ux/file-intake";
import { setHandoff } from "@/lib/ux/handoff";

const PREMIERS = 6;

/** Ce qu'on peut faire de ces fichiers ; l'outil choisi s'ouvre avec eux. */
export function ChoixOutil({ fichiers }: { fichiers: File[] }) {
  const navigate = useNavigate();
  const [tout, setTout] = useState(false);
  const possibles = useMemo(() => toolsForFiles(fichiers, tools, toolConfigs), [fichiers]);

  if (possibles.length === 0) return <p className="px-5 py-6 text-muted-foreground">Aucun outil n'ouvre ce type de fichier.</p>;
  return (
    <ul className="liste">
      {(tout ? possibles : possibles.slice(0, PREMIERS)).map((outil) => {
        const style = categoryStyle(outil.category);
        return (
          <li key={outil.id}>
            <button type="button" className="ligne" onClick={() => { setHandoff(outil.id, fichiers); navigate(`/outils/${outil.id}`, { replace: true }); }}>
              <span className={`pastille ${style.tint} ${style.text}`}><outil.icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 truncate">{outil.name}</span>
              <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        );
      })}
      {!tout && possibles.length > PREMIERS && (
        <li><button type="button" className="ligne justify-center text-primary" onClick={() => setTout(true)}>Voir les {possibles.length} possibilités</button></li>
      )}
    </ul>
  );
}
