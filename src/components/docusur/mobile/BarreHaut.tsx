import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

interface BarreHautProps {
  titre: string;
  /** Flèche de retour : écrans ouverts depuis un autre. */
  retour?: boolean;
  children?: ReactNode;
}

export function BarreHaut({ titre, retour = false, children }: BarreHautProps) {
  const navigate = useNavigate();
  const premier = useLocation().key === "default";
  return (
    <header className="barre-haut">
      {retour && (
        <button type="button" className="bouton-rond -ml-2" aria-label="Retour" onClick={() => (premier ? navigate("/", { replace: true }) : navigate(-1))}>
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
        </button>
      )}
      <h1 className={`min-w-0 flex-1 truncate ${retour ? "text-lg" : "text-2xl"}`}>{titre}</h1>
      {children}
    </header>
  );
}
