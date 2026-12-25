import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, FolderOpen, Share2, Trash2, Wrench } from "lucide-react";
import { formatFileSize } from "@/lib/pdf/download";
import { dateCourte, lireDocument, ouvrirDocument, partagerDocument, supprimerDocument, type DocumentLocal } from "@/lib/mobile/documents";
import { BarreHaut } from "./BarreHaut";
import { ChoixOutil } from "./ChoixOutil";
import { Feuille } from "./Feuille";
import { LigneDocument } from "./LigneDocument";
import { useDocuments } from "./use-documents";
import { useEtape } from "./use-etape";

function Actions({ document, fermer, relire }: { document: DocumentLocal; fermer: () => void; relire: () => void }) {
  const [fichier, setFichier] = useState<File | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  const [erreur, setErreur] = useState("");

  const essayer = (action: Promise<unknown>, echec: string) => action.catch(() => setErreur(echec));

  if (fichier) return <ChoixOutil fichiers={[fichier]} />;
  if (confirmer) {
    return (
      <div className="space-y-3 px-5 pb-2">
        <p className="text-muted-foreground">Il sera effacé de l'appareil, sans retour possible.</p>
        <button type="button" className="btn btn-lg w-full bg-destructive text-destructive-foreground" onClick={() => essayer(supprimerDocument(document).then(() => { relire(); fermer(); }), "Ce document n'a pas pu être supprimé.")}>Supprimer</button>
        <button type="button" className="btn btn-lg btn-outline w-full" onClick={() => setConfirmer(false)}>Garder</button>
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      </div>
    );
  }
  return (
    <>
      <ul className="liste">
        <li><button type="button" className="ligne" onClick={() => essayer(ouvrirDocument(document), "Aucune application ne peut ouvrir ce document.")}><ExternalLink className="h-6 w-6 text-primary" aria-hidden="true" /> Ouvrir</button></li>
        <li><button type="button" className="ligne" onClick={() => essayer(partagerDocument(document), "Le partage n'a pas pu s'ouvrir.")}><Share2 className="h-6 w-6 text-primary" aria-hidden="true" /> Partager</button></li>
        <li><button type="button" className="ligne" onClick={() => essayer(lireDocument(document).then(setFichier), "Ce document n'a pas pu être lu.")}><Wrench className="h-6 w-6 text-primary" aria-hidden="true" /> Utiliser dans un outil</button></li>
        <li><button type="button" className="ligne text-destructive" onClick={() => setConfirmer(true)}><Trash2 className="h-6 w-6" aria-hidden="true" /> Supprimer</button></li>
      </ul>
      {erreur && <p role="alert" className="px-5 pb-3 text-sm text-destructive">{erreur}</p>}
    </>
  );
}

export default function Documents() {
  const { documents, refuse, relire, autoriser } = useDocuments();
  const { etape, ouvrir, fermer } = useEtape();
  const choisi = documents?.find((document) => document.nom === etape);

  return (
    <div className="ecran">
      <BarreHaut titre="Documents" />
      {documents?.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-secondary"><FolderOpen className="h-9 w-9 text-muted-foreground" aria-hidden="true" /></span>
          <p className="font-display text-xl font-bold text-navy">{refuse ? "Accès au dossier Documents" : "Rien ici pour l'instant"}</p>
          <p className="max-w-xs text-muted-foreground">{refuse ? "Android demande votre accord pour afficher vos documents enregistrés." : "Vos scans et vos fichiers enregistrés apparaîtront ici."}</p>
          {refuse
            ? <button type="button" className="btn btn-lg btn-primary" onClick={autoriser}>Autoriser</button>
            : <Link to="/scanner" className="btn btn-lg btn-primary">Scanner un document</Link>}
        </div>
      )}
      {documents && documents.length > 0 && (
        <ul className="liste liste-colonnes">
          {documents.map((document) => <li key={document.uri}><LigneDocument document={document} agir={() => ouvrir(document.nom)} /></li>)}
        </ul>
      )}
      <Feuille ouverte={Boolean(choisi)} titre={choisi?.nom ?? ""} detail={choisi && `${dateCourte(choisi.date)} · ${formatFileSize(choisi.taille)}`} fermer={fermer}>
        {choisi && <Actions key={choisi.uri} document={choisi} fermer={fermer} relire={relire} />}
      </Feuille>
    </div>
  );
}
