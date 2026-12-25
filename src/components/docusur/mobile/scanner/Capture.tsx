import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { ArrowRight, CameraOff, Images, Loader2, X, Zap, ZapOff } from "lucide-react";
import { chercherCoins } from "@/lib/mobile/pages";
import type { Coins } from "@/lib/mobile/geometrie";
import { useCamera, type EtatCamera } from "./use-camera";

export type Mode = "pdf" | "texte";

interface CaptureProps {
  mode: Mode;
  changerMode: (mode: Mode) => void;
  nombre: number;
  derniere?: string;
  occupe: boolean;
  erreur: string;
  recevoir: (photos: Blob[]) => void;
  terminer: () => void;
  quitter: () => void;
}

const PROBLEMES: Partial<Record<EtatCamera, [titre: string, aide: string]>> = {
  refusee: ["L'appareil photo est bloqué", "Autorisez-le dans Paramètres › Applications › DocuSûr › Autorisations, puis réessayez."],
  absente: ["Pas d'appareil photo", "Choisissez plutôt une photo de votre document."],
  erreur: ["L'appareil photo ne démarre pas", "Une autre application l'utilise peut-être. Fermez-la, puis réessayez."],
};

const CADENCE = 300;

/** Contour de la feuille, suivi en direct dans la vidéo. */
function useContour(video: RefObject<HTMLVideoElement>, actif: boolean) {
  const [coins, setCoins] = useState<Coins | null>(null);
  useEffect(() => {
    if (!actif) { setCoins(null); return; }
    const minuterie = window.setInterval(() => {
      const v = video.current;
      if (v?.videoWidth) setCoins(chercherCoins(v, v.videoWidth, v.videoHeight));
    }, CADENCE);
    return () => window.clearInterval(minuterie);
  }, [actif, video]);
  return coins;
}

export function Capture({ mode, changerMode, nombre, derniere, occupe, erreur, recevoir, terminer, quitter }: CaptureProps) {
  const { video, etat, lampe, photographier, basculerLampe, reessayer } = useCamera(true);
  const [prise, setPrise] = useState(false);
  const [rapport, setRapport] = useState(3 / 4);
  const champ = useRef<HTMLInputElement>(null);
  const coins = useContour(video, etat === "prete" && !prise && !occupe);
  const probleme = PROBLEMES[etat];

  const declencher = async () => {
    if (prise || occupe) return;
    setPrise(true);
    navigator.vibrate?.(15);
    const photo = await photographier();
    setPrise(false);
    if (photo) recevoir([photo]);
  };

  return (
    <div className="capture">
      <div className="capture-haut">
        <button type="button" className="bouton-rond" aria-label="Fermer le scanner" disabled={prise} onClick={quitter}><X className="h-6 w-6" aria-hidden="true" /></button>
        <div className="segments segments-sombres" role="group" aria-label="Résultat voulu">
          <button type="button" aria-pressed={mode === "pdf"} onClick={() => changerMode("pdf")}>Document</button>
          <button type="button" aria-pressed={mode === "texte"} onClick={() => changerMode("texte")}>Texte</button>
        </div>
        {lampe === "absente" ? <span className="w-12" /> : (
          <button type="button" className="bouton-rond" aria-label="Lampe" aria-pressed={lampe === "allumee"} onClick={basculerLampe}>
            {lampe === "allumee" ? <Zap className="h-6 w-6 fill-current text-gold-bright" aria-hidden="true" /> : <ZapOff className="h-6 w-6" aria-hidden="true" />}
          </button>
        )}
      </div>

      <div className="capture-vue">
        <div className="capture-image" style={{ "--rapport": rapport } as CSSProperties} hidden={Boolean(probleme)}>
          <video ref={video} data-prete={etat === "prete"} playsInline muted aria-label="Vue de l'appareil photo"
            onResize={(event) => { const v = event.currentTarget; if (v.videoWidth) setRapport(v.videoWidth / v.videoHeight); }}
            onLoadedMetadata={(event) => setRapport(event.currentTarget.videoWidth / event.currentTarget.videoHeight)} />
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" className="capture-contour">
            {coins && <polygon points={coins.map(({ x, y }) => `${x},${y}`).join(" ")} />}
          </svg>
          {prise && <span className="capture-eclair" aria-hidden="true" />}
        </div>
        {etat === "demarrage" && <Loader2 className="absolute h-10 w-10 animate-spin motion-reduce:animate-none" aria-label="Démarrage de l'appareil photo" />}
        {probleme && (
          <div role="alert" className="flex max-w-xs flex-col items-center gap-3 text-center">
            <CameraOff className="h-12 w-12 opacity-70" aria-hidden="true" />
            <p className="font-display text-xl font-bold">{probleme[0]}</p>
            <p className="text-white/80">{probleme[1]}</p>
            <button type="button" className="btn btn-lg btn-primary mt-2" onClick={reessayer}>Réessayer</button>
          </div>
        )}
      </div>

      <p className="capture-conseil" role="status">
        {erreur || (occupe ? "Redressement de la page…" : prise ? "Ne bougez plus…" : etat !== "prete" ? "" : coins ? "Feuille repérée" : "Cadrez la feuille sur un fond sombre")}
      </p>

      <div className="capture-bas">
        <button type="button" className="capture-cote" onClick={() => champ.current?.click()}>
          <span className="capture-vignette"><Images className="h-6 w-6" aria-hidden="true" /></span>Photos
        </button>
        <button type="button" className="declencheur" aria-label={`Photographier la page ${nombre + 1}`} aria-disabled={etat !== "prete" || prise || occupe} onClick={declencher}><span /></button>
        {nombre > 0 ? (
          <button type="button" className="capture-cote" disabled={prise} onClick={terminer} aria-label={`Continuer avec ${nombre} page${nombre > 1 ? "s" : ""}`}>
            <span className="capture-vignette"><img src={derniere} alt="" /><b>{nombre}</b></span>
            <span className="flex items-center gap-1">Suite <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
          </button>
        ) : <span className="capture-cote" />}
      </div>
      <input ref={champ} type="file" accept="image/*" multiple hidden onChange={(event) => {
        const photos = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (photos.length > 0) recevoir(photos);
      }} />
    </div>
  );
}
