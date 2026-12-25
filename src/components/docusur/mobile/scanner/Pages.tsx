import { useState } from "react";
import { ChevronLeft, ChevronRight, Crop, Loader2, Plus, RotateCw, ScanText, Trash2 } from "lucide-react";
import type { PageScan } from "@/lib/mobile/pages";
import type { Filtre, Quart, Reglages } from "@/lib/mobile/traitement";
import { BarreHaut } from "../BarreHaut";
import { Feuille } from "../Feuille";
import { useEtape } from "../use-etape";
import type { Mode } from "./Capture";

const FILTRES: [Filtre, string][] = [["document", "Net"], ["couleur", "Couleur"], ["original", "Photo"]];

interface PagesProps {
  pages: PageScan[];
  mode: Mode;
  occupe: boolean;
  erreur: string;
  regler: (page: PageScan, reglages: Reglages) => void;
  recadrer: (page: PageScan) => void;
  supprimer: (page: PageScan) => void;
  deplacer: (depuis: number, vers: number) => void;
  ajouter: () => void;
  produire: (mode: Mode) => void;
}

export function Pages({ pages, mode, occupe, erreur, regler, recadrer, supprimer, deplacer, ajouter, produire }: PagesProps) {
  const [id, setId] = useState(pages[pages.length - 1].id);
  const trouve = pages.findIndex((page) => page.id === id);
  const index = trouve === -1 ? pages.length - 1 : trouve;
  const page = pages[index];
  const { etape: feuille, ouvrir, fermer } = useEtape("suite");

  const lire = <button type="button" key="texte" disabled={occupe} className={`btn btn-lg flex-1 !px-4 ${mode === "texte" ? "btn-primary" : "btn-soft"}`} onClick={() => produire("texte")}><ScanText className="h-5 w-5" aria-hidden="true" /> Lire le texte</button>;
  const creer = <button type="button" key="pdf" disabled={occupe} className={`btn btn-lg flex-1 !px-4 ${mode === "pdf" ? "btn-primary" : "btn-soft"}`} onClick={() => produire("pdf")}>Créer le PDF</button>;

  return (
    <div className="ecran-actions">
      <BarreHaut titre={pages.length > 1 ? `Page ${index + 1} sur ${pages.length}` : "Votre page"} retour>
        {pages.length > 1 && (
          <>
            <button type="button" className="bouton-rond" aria-label="Placer la page plus tôt" disabled={index === 0} onClick={() => deplacer(index, index - 1)}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
            <button type="button" className="bouton-rond" aria-label="Placer la page plus tard" disabled={index === pages.length - 1} onClick={() => deplacer(index, index + 1)}><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>
          </>
        )}
      </BarreHaut>

      <div className="zone-image">
        <img key={page.url} src={page.url} alt={`Page ${index + 1}`} draggable={false} className={`page-rendue ${occupe ? "opacity-50" : ""}`} />
        {occupe && <Loader2 className="absolute h-10 w-10 animate-spin text-primary motion-reduce:animate-none" aria-label="Traitement de la page" />}
      </div>

      <div className="retouches">
        {erreur && <p role="alert" className="text-center text-sm text-destructive">{erreur}</p>}
        <div className="segments" role="group" aria-label="Rendu de la page">
          {FILTRES.map(([filtre, nom]) => (
            <button key={filtre} type="button" disabled={occupe} aria-pressed={page.reglages.filtre === filtre} onClick={() => regler(page, { ...page.reglages, filtre })}>{nom}</button>
          ))}
        </div>
        <div className="grid grid-cols-3">
          <button type="button" className="retouche" disabled={occupe} onClick={() => recadrer(page)}><Crop className="h-6 w-6" aria-hidden="true" /> Recadrer</button>
          <button type="button" className="retouche" disabled={occupe} onClick={() => regler(page, { ...page.reglages, quarts: ((page.reglages.quarts + 1) % 4) as Quart })}><RotateCw className="h-6 w-6" aria-hidden="true" /> Tourner</button>
          <button type="button" className="retouche" disabled={occupe} onClick={() => ouvrir("supprimer")}><Trash2 className="h-6 w-6" aria-hidden="true" /> Supprimer</button>
        </div>
        <ul className="bande" aria-label="Pages">
          {pages.map((p, i) => (
            <li key={p.id}><button type="button" className="vignette" aria-label={`Page ${i + 1}`} aria-pressed={i === index} onClick={() => setId(p.id)}><img src={p.url} alt="" draggable={false} /></button></li>
          ))}
          <li><button type="button" className="vignette vignette-ajout" aria-label="Ajouter une page" onClick={ajouter}><Plus className="h-6 w-6" aria-hidden="true" /></button></li>
        </ul>
      </div>
      <div className="barre-actions">{mode === "texte" ? [creer, lire] : [lire, creer]}</div>
      <Feuille ouverte={feuille === "supprimer"} titre={`Supprimer la page ${index + 1} ?`} fermer={fermer}>
        <div className="space-y-3 px-5 pb-2">
          <button type="button" className="btn btn-lg w-full bg-destructive text-destructive-foreground" onClick={() => { fermer(); supprimer(page); }}>Supprimer</button>
          <button type="button" className="btn btn-lg btn-outline w-full" onClick={fermer}>Garder</button>
        </div>
      </Feuille>
    </div>
  );
}
