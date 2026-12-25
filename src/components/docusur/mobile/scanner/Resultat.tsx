import { useEffect, useId, useState } from "react";
import { Check, Copy, Download, FileType2, ScanText, Share2, Wrench } from "lucide-react";
import { essaiKayzen } from "@/lib/kayzen-perso";
import { creerPdf, lireTexte, nomDeFichier, nomDuScan, type Lecture } from "@/lib/mobile/lecture";
import { partagerTexte } from "@/lib/mobile/documents";
import type { PageScan } from "@/lib/mobile/pages";
import { partagerNatif, saveNative } from "@/lib/pdf/native-save";
import { formatFileSize } from "@/lib/pdf/download";
import { recordToolUse } from "@/lib/ux/tool-prefs";
import { BarreHaut } from "../BarreHaut";
import { ChoixOutil } from "../ChoixOutil";
import { Feuille } from "../Feuille";
import { useEtape } from "../use-etape";
import type { Mode } from "./Capture";

interface ResultatProps {
  pages: PageScan[];
  mode: Mode;
  lecture: Lecture | null;
  garderLecture: (lecture: Lecture) => void;
  changerMode: (mode: Mode) => void;
  /** Un fichier a été enregistré : le brouillon n'a plus à être gardé. */
  marquerEnregistre: () => void;
  terminer: () => void;
}

const messageDe = (raison: unknown) => (raison instanceof Error && raison.message ? raison.message : "Le traitement a échoué.");

export function Resultat({ pages, mode, lecture, garderLecture, changerMode, marquerEnregistre, terminer }: ResultatProps) {
  const [nom, setNom] = useState(() => nomDuScan());
  const [pdfSimple, setPdfSimple] = useState<Blob | null>(null);
  const texte = lecture?.texte ?? "";
  // Rien d'enregistré, de copié ni de partagé : « Terminé » demande avant d'effacer les pages.
  const [garde, setGarde] = useState(false);
  const [avance, setAvance] = useState({ part: 0, etape: "" });
  const [erreur, setErreur] = useState("");
  const [copie, setCopie] = useState(false);
  const [essai, setEssai] = useState(0);
  const { etape: feuille, ouvrir, fermer } = useEtape("suite");
  const champ = useId();

  useEffect(() => {
    if (mode === "texte" ? lecture : pdfSimple) return;
    const arret = new AbortController();
    const images = pages.map((page) => page.rendu);
    setErreur("");
    (async () => {
      try {
        if (mode === "pdf") {
          const pdf = await creerPdf(images);
          if (!arret.signal.aborted) { setPdfSimple(pdf); recordToolUse("scanner-camera"); }
          return;
        }
        if (!(await essaiKayzen("ocr"))) {
          if (!arret.signal.aborted) setErreur("La lecture de texte n'a pas été lancée.");
          return;
        }
        const lu = await lireTexte(images, (part, etape) => { if (!arret.signal.aborted) setAvance({ part, etape: etape ?? "" }); }, arret.signal);
        if (arret.signal.aborted) return;
        garderLecture(lu);
        recordToolUse("ocr");
      } catch (raison) {
        if (!arret.signal.aborted) setErreur(messageDe(raison));
      }
    })();
    return () => arret.abort();
  }, [mode, pages, lecture, pdfSimple, garderLecture, essai]);

  const pdf = lecture?.pdf ?? pdfSimple;
  const nomPdf = nomDeFichier(nom, "pdf");
  const essayer = (action: Promise<unknown>) => { setErreur(""); action.catch((raison) => setErreur(messageDe(raison))); };
  const reussi = () => setGarde(true);
  const enregistrerPdf = () => { if (pdf) essayer(saveNative(pdf, nomPdf).then(() => { reussi(); marquerEnregistre(); })); };
  const finir = () => (garde ? terminer() : ouvrir("quitter"));
  const copier = () => essayer(navigator.clipboard.writeText(texte).then(() => {
    reussi();
    setCopie(true);
    window.setTimeout(() => setCopie(false), 2500);
  }));

  if (mode === "texte" && !lecture) {
    return (
      <div className="ecran-actions">
        <BarreHaut titre="Lire le texte" retour />
        <div className="zone-image">
          <div className="lecture" data-arretee={Boolean(erreur)}><img src={pages[0].url} alt="" /></div>
        </div>
        <div className="space-y-3 px-5 pb-8 text-center">
          {erreur ? (
            <>
              <p role="alert" className="text-destructive">{erreur}</p>
              <button type="button" className="btn btn-lg btn-primary w-full" onClick={() => setEssai((n) => n + 1)}>Réessayer</button>
            </>
          ) : (
            <>
              <p className="font-display text-lg font-bold text-navy" role="status">{avance.etape || "Préparation"}</p>
              <div className="jauge" role="progressbar" aria-label="Lecture du texte" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance.part)}><span style={{ width: `${avance.part}%` }} /></div>
              <p className="text-sm text-muted-foreground">Tout se passe sur votre appareil.</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="ecran-actions">
      <BarreHaut titre={mode === "texte" ? "Texte reconnu" : "Votre document"} retour>
        <button type="button" className="h-12 px-2 font-display font-bold text-primary" onClick={finir}>Terminé</button>
      </BarreHaut>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 pt-1">
        <label htmlFor={champ} className="sr-only">Nom du document</label>
        <input id={champ} className="champ" value={nom} onChange={(event) => setNom(event.target.value)} maxLength={100} enterKeyHint="done" autoComplete="off"
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        {mode === "texte" ? (
          <>
            <label htmlFor={`${champ}-texte`} className="sr-only">Texte reconnu, modifiable</label>
            <textarea id={`${champ}-texte`} className="champ texte-lu" value={texte} onChange={(event) => { if (lecture) garderLecture({ ...lecture, texte: event.target.value }); }} spellCheck={false}
              placeholder="Aucun texte trouvé. Reprenez la photo de plus près, bien éclairée." />
          </>
        ) : (
          <div className="zone-image !min-h-[14rem]"><img src={pages[0].url} alt="Première page" className="page-rendue" /></div>
        )}
        {mode === "pdf" && pdf && <p className="text-center text-sm text-muted-foreground">{pages.length} page{pages.length > 1 ? "s" : ""} · {formatFileSize(pdf.size)}</p>}
        {erreur && <p role="alert" className="text-center text-sm text-destructive">{erreur}</p>}
        <div className="grid grid-cols-3">
          {mode === "texte" ? (
            <>
              <button type="button" className="retouche" disabled={!texte} onClick={() => essayer(partagerTexte(texte).then(reussi))}><Share2 className="h-6 w-6" aria-hidden="true" /> Partager</button>
              <button type="button" className="retouche" disabled={!texte} onClick={() => essayer(saveNative(new Blob([texte], { type: "text/plain;charset=utf-8" }), nomDeFichier(nom, "txt")).then(reussi))}><FileType2 className="h-6 w-6" aria-hidden="true" /> Fichier texte</button>
              <button type="button" className="retouche" onClick={enregistrerPdf}><Download className="h-6 w-6" aria-hidden="true" /> En PDF</button>
            </>
          ) : (
            <>
              <button type="button" className="retouche" disabled={!pdf} onClick={() => pdf && essayer(partagerNatif(pdf, nomPdf).then(reussi))}><Share2 className="h-6 w-6" aria-hidden="true" /> Partager</button>
              <button type="button" className="retouche" onClick={() => changerMode("texte")}><ScanText className="h-6 w-6" aria-hidden="true" /> Lire le texte</button>
              <button type="button" className="retouche" disabled={!pdf} onClick={() => ouvrir("outils")}><Wrench className="h-6 w-6" aria-hidden="true" /> Autre outil</button>
            </>
          )}
        </div>
      </div>

      <div className="barre-actions">
        {mode === "texte" ? (
          <button type="button" className="btn btn-lg btn-primary flex-1" disabled={!texte} onClick={copier}>
            {copie ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}<span role="status">{copie ? "Texte copié" : "Copier le texte"}</span>
          </button>
        ) : (
          <button type="button" className="btn btn-lg btn-primary flex-1" disabled={!pdf} onClick={enregistrerPdf}><Download className="h-5 w-5" aria-hidden="true" /> Enregistrer</button>
        )}
      </div>
      <Feuille ouverte={feuille === "outils" && Boolean(pdf)} titre="Continuer avec" fermer={fermer}>
        {pdf && <ChoixOutil fichiers={[new File([pdf], nomPdf, { type: "application/pdf" })]} />}
      </Feuille>
      <Feuille ouverte={feuille === "quitter"} titre="Terminer sans enregistrer ?" fermer={fermer}>
        <div className="space-y-3 px-5 pb-2">
          <p className="text-muted-foreground">{pages.length > 1 ? `Les ${pages.length} pages scannées seront effacées.` : "La page scannée sera effacée."}</p>
          <button type="button" className="btn btn-lg btn-primary w-full" disabled={!pdf} onClick={() => { fermer(); enregistrerPdf(); }}>Enregistrer en PDF</button>
          <button type="button" className="btn btn-lg btn-outline w-full" onClick={terminer}>Effacer</button>
        </div>
      </Feuille>
    </div>
  );
}
