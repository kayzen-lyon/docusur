import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import { renderFirstPagePreview } from "@/lib/ux/pdf-preview";

export interface DocumentCree { blob: Blob; nom: string; titre: string; facturX: boolean }

/** Document prêt : aperçu de la première page, téléchargement, retour au formulaire. */
export function Resultat({ document: cree, avis, onRetour }: { document: DocumentCree; avis: string[]; onRetour: () => void }) {
  const [apercu, setApercu] = useState("");
  const titre = useRef<HTMLHeadingElement>(null);

  useEffect(() => titre.current?.focus(), []);
  useEffect(() => {
    let actif = true;
    let adresse = "";
    renderFirstPagePreview(cree.blob, 900)
      .then((image) => {
        if (!actif) return;
        adresse = URL.createObjectURL(image);
        setApercu(adresse);
      })
      .catch(() => undefined); // Sans aperçu, le téléchargement reste possible.
    return () => { actif = false; if (adresse) URL.revokeObjectURL(adresse); };
  }, [cree.blob]);

  return (
    <div className="fade-up space-y-5 rounded-2xl border border-emerald/30 bg-card p-6 text-center sm:p-8">
      <div>
        <h2 ref={titre} tabIndex={-1} className="text-xl focus:outline-none">{cree.titre}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{cree.facturX ? "PDF Factur-X" : "PDF"} · {formatFileSize(cree.blob.size)}</p>
      </div>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" onClick={() => downloadBlob(cree.blob, cree.nom)} className="btn btn-md btn-primary">
          <Download className="h-4 w-4" aria-hidden="true" /> Télécharger
        </button>
        <button type="button" onClick={onRetour} className="btn btn-md btn-outline">Revenir au formulaire</button>
      </div>
      {avis.length > 0 && (
        <div className="rounded-xl bg-secondary p-4 text-left text-sm">
          <p className="font-semibold text-foreground">À vérifier</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">{avis.map((texte) => <li key={texte}>{texte}</li>)}</ul>
        </div>
      )}
      {apercu && <img src={apercu} alt="Aperçu de la première page" className="mx-auto w-full max-w-xl rounded-lg border border-border" />}
    </div>
  );
}
