import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, FileUp, Images, ScanText } from "lucide-react";
import { tools } from "@/constants/tools";
import { useFavorites, useRecents } from "@/hooks/use-tool-prefs";
import { categoryStyle } from "@/lib/ux/category-style";
import { setHandoff } from "@/lib/ux/handoff";
import { ChoixOutil } from "./ChoixOutil";
import { Feuille } from "./Feuille";
import { LigneDocument } from "./LigneDocument";
import { useDocuments } from "./use-documents";
import { useEtape } from "./use-etape";

const CONSEILLES = ["fusionner", "compresser", "signature-manuscrite", "editeur-pdf", "pdf-word", "proteger", "jpg-pdf", "censurer"];
/** Le scanner et la lecture de texte ont déjà leur bouton. */
const DEJA_LA = new Set(["scanner-camera", "ocr", "numeriser"]);
const RACCOURCIS = 8;

export default function Accueil() {
  const navigate = useNavigate();
  const favoris = useFavorites();
  const recents = useRecents();
  const { documents } = useDocuments();
  const { etape, ouvrir, fermer } = useEtape();
  const [fichiers, setFichiers] = useState<File[]>([]);
  const champFichier = useRef<HTMLInputElement>(null);
  const champPhotos = useRef<HTMLInputElement>(null);

  const raccourcis = [...new Set([...favoris, ...recents, ...CONSEILLES])]
    .filter((id) => !DEJA_LA.has(id))
    .flatMap((id) => tools.find((outil) => outil.id === id) ?? [])
    .slice(0, RACCOURCIS);

  const recevoir = (liste: FileList | null, suite: (choisis: File[]) => void) => {
    const choisis = Array.from(liste ?? []);
    if (choisis.length > 0) suite(choisis);
  };

  return (
    <div className="ecran accueil">
      <header className="flex items-center gap-2.5 pb-4 pt-3">
        <img src="/icon-192.png" alt="" width={32} height={32} className="rounded-lg" />
        <h1 className="text-xl">DocuSûr</h1>
      </header>

      <div className="accueil-colonnes">
        <section aria-label="Numériser" className="space-y-3">
          <Link to="/scanner" className="carte-scanner">
            <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 18V10a4 4 0 0 1 4-4h8M46 6h8a4 4 0 0 1 4 4v8M58 46v8a4 4 0 0 1-4 4h-8M18 58h-8a4 4 0 0 1-4-4v-8" stroke="currentColor" />
              <path d="M22 24h20M22 32h20M22 40h12" stroke="hsl(var(--gold-bright))" />
            </svg>
            <span className="block">
              <span className="block font-display text-2xl font-bold leading-tight">Scanner un document</span>
              <span className="mt-1 block text-white/80">Cadré, redressé, prêt en PDF</span>
            </span>
          </Link>
          <Link to="/scanner?mode=texte" className="action-large">
            <span className="pastille bg-famille-scan/10 text-famille-scan"><ScanText className="h-6 w-6" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-bold text-navy">Lire le texte d'une photo</span>
              <span className="block text-sm text-muted-foreground">OCR : à copier ou à partager</span>
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="action-courte" onClick={() => champPhotos.current?.click()}>
              <Images className="h-6 w-6 text-emerald" aria-hidden="true" /> Mes photos
            </button>
            <button type="button" className="action-courte" onClick={() => champFichier.current?.click()}>
              <FileUp className="h-6 w-6 text-trust-blue" aria-hidden="true" /> Un fichier
            </button>
          </div>
        </section>

        <section aria-labelledby="titre-outils">
          <div className="titre-section">
            <h2 id="titre-outils">Vos outils</h2>
            <Link to="/outils" replace>Tous</Link>
          </div>
          <ul className="grille-outils">
            {raccourcis.map((outil) => {
              const style = categoryStyle(outil.category);
              return (
                <li key={outil.id}>
                  <Link to={`/outils/${outil.id}`} className="tuile">
                    <span className={`tuile-icone ${style.tint} ${style.text}`}><outil.icon className="h-6 w-6" aria-hidden="true" /></span>
                    <span className="line-clamp-2">{outil.name.replace(/^(\S+) PDF$/, "$1")}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {documents && documents.length > 0 && (
          <section aria-labelledby="titre-documents">
            <div className="titre-section">
              <h2 id="titre-documents">Derniers documents</h2>
              <Link to="/documents" replace>Tous</Link>
            </div>
            <ul className="liste">
              {documents.slice(0, 3).map((document) => (
                <li key={document.uri}>
                  <LigneDocument document={document} agir={() => navigate(`/documents?etape=${encodeURIComponent(document.nom)}`)} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <input ref={champPhotos} type="file" accept="image/*" multiple hidden onChange={(event) => {
        recevoir(event.target.files, (choisis) => { setHandoff("scanner", choisis); navigate("/scanner"); });
        event.target.value = "";
      }} />
      <input ref={champFichier} type="file" multiple hidden onChange={(event) => {
        recevoir(event.target.files, (choisis) => { setFichiers(choisis); ouvrir("fichier"); });
        event.target.value = "";
      }} />
      <Feuille ouverte={etape === "fichier" && fichiers.length > 0} titre={fichiers.length > 1 ? `${fichiers.length} fichiers` : fichiers[0]?.name ?? ""} fermer={fermer}>
        <ChoixOutil fichiers={fichiers} />
      </Feuille>
    </div>
  );
}
