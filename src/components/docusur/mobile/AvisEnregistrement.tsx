import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import type { Enregistrement } from "@/lib/pdf/native-save";
import { ouvrirDocument, partagerDocument } from "@/lib/mobile/documents";

const DUREE = 9000;

/** « Enregistré » : où est le fichier, et ce qu'on peut en faire tout de suite. */
export function AvisEnregistrement() {
  const [avis, setAvis] = useState<Enregistrement | null>(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    const recevoir = (event: Event) => {
      setErreur("");
      setAvis({ ...(event as CustomEvent<Enregistrement>).detail });
    };
    window.addEventListener("docusur:enregistre", recevoir);
    return () => window.removeEventListener("docusur:enregistre", recevoir);
  }, []);

  useEffect(() => {
    if (!avis) return;
    const minuterie = window.setTimeout(() => setAvis(null), DUREE);
    return () => window.clearTimeout(minuterie);
  }, [avis, erreur]);

  const agir = (action: (document: Enregistrement) => Promise<void>, echec: string) => () => {
    if (avis) action(avis).then(() => setAvis(null), () => setErreur(echec));
  };

  return (
    <div role="status" aria-live="polite" className="avis-zone">
      {avis && (
        <div className="avis">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald text-white"><Check className="h-5 w-5" aria-hidden="true" /></span>
            <p className="min-w-0 flex-1 text-sm">
              <span className="block font-bold">{erreur || "Enregistré dans Documents"}</span>
              <span className="block truncate opacity-80">{avis.nom}</span>
            </p>
            <button type="button" className="bouton-rond -mr-2 text-white" aria-label="Fermer" onClick={() => setAvis(null)}><X className="h-5 w-5" aria-hidden="true" /></button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className="avis-action" onClick={agir(ouvrirDocument, "Aucune application ne peut l'ouvrir")}>Ouvrir</button>
            <button type="button" className="avis-action" onClick={agir(partagerDocument, "Le partage n'a pas pu s'ouvrir")}>Partager</button>
          </div>
        </div>
      )}
    </div>
  );
}
