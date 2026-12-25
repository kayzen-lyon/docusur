import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { tools } from "@/constants/tools";
import { commander, ecouter } from "@/lib/bureau/fenetre";
import { resolveRoute } from "@/lib/seo/routes";
import { useHistoryPosition } from "@/hooks/use-history-position";
import { BrandEmblem } from "../ui/BrandEmblem";

/** Déplacement de la souris, bouton enfoncé, à partir duquel on déplace la fenêtre. */
const SEUIL = 3;

/** Traits d'un pixel dans une grille de 12 : nets à 100 % comme à 200 %. */
const DESSINS = {
  reduire: "M1.5 6.5h9",
  agrandir: "M3 1.5h6A1.5 1.5 0 0 1 10.5 3v6A1.5 1.5 0 0 1 9 10.5H3A1.5 1.5 0 0 1 1.5 9V3A1.5 1.5 0 0 1 3 1.5Z",
  restaurer: "M2.5 3.5h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM4 1.5h4.5a2 2 0 0 1 2 2V8",
  fermer: "m1.75 1.75 8.5 8.5m0-8.5-8.5 8.5",
} as const;

function WindowButton({ label, icon, danger, onClick }: { label: string; icon: keyof typeof DESSINS; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="barre-bouton" data-danger={danger || undefined} aria-label={label} title={label} onClick={onClick}>
      <span>
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={DESSINS[icon]} />
        </svg>
      </span>
    </button>
  );
}

function useWindowActive() {
  const [active, setActive] = useState(true);
  useEffect(() => {
    // Un cadre de la page qui prend la main ne rend pas la fenêtre inactive.
    const update = () => setTimeout(() => setActive(document.hasFocus()), 0);
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  }, []);
  return active;
}

/** Barre de titre de l'application Windows, dessinée dans le même matériau que l'en-tête. */
export function TitleBar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canGoBack, canGoForward } = useHistoryPosition();
  const active = useWindowActive();
  const [maximized, setMaximized] = useState(false);
  const grip = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => ecouter("agrandie", setMaximized), []);
  useEffect(() => {
    // Deux images : la première page est alors réellement dessinée.
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => void commander("prete")));
    return () => cancelAnimationFrame(frame);
  }, []);

  const onButton = (target: EventTarget) => (target as Element).closest("button") !== null;
  const heading = pathname === "/" ? null : resolveRoute(pathname, tools).heading;

  return (
    <div
      className="barre-titre no-print"
      data-barre-titre
      data-active={active}
      role="group"
      aria-label="Fenêtre"
      // Sous un dialogue ouvert, la fenêtre reste déplaçable sans le fermer.
      onPointerDown={(event) => {
        event.stopPropagation();
        grip.current = event.button === 0 && !onButton(event.target) ? { x: event.clientX, y: event.clientY } : null;
      }}
      onPointerMove={(event) => {
        const start = grip.current;
        if (!start || event.buttons !== 1) return;
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < SEUIL) return;
        grip.current = null;
        void commander("deplacer");
      }}
      onPointerUp={() => { grip.current = null; }}
      onDoubleClick={(event) => { if (!onButton(event.target)) void commander("agrandir"); }}
    >
      <div className="flex items-center">
        <span className="flex w-11 justify-center"><BrandEmblem size={18} priority /></span>
        <button type="button" className="barre-nav" disabled={!canGoBack} aria-label="Page précédente" title="Page précédente (Alt + ←)" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" className="barre-nav" disabled={!canGoForward} aria-label="Page suivante" title="Page suivante (Alt + →)" onClick={() => navigate(1)}>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <p className="min-w-0 truncate text-center font-display text-[13px] text-muted-foreground" aria-hidden="true">
        <span className="font-semibold text-navy">DocuSûr</span>
        {heading && <> <span className="mx-1 opacity-50">/</span> {heading}</>}
      </p>
      <div className="flex h-full justify-end">
        <WindowButton label="Réduire" icon="reduire" onClick={() => void commander("reduire")} />
        <WindowButton label={maximized ? "Restaurer" : "Agrandir"} icon={maximized ? "restaurer" : "agrandir"} onClick={() => void commander("agrandir")} />
        <WindowButton label="Fermer" icon="fermer" danger onClick={() => void commander("fermer")} />
      </div>
    </div>
  );
}
