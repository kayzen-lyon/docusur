import { useCallback, useEffect, useRef, useState } from "react";

export type EtatCamera = "demarrage" | "prete" | "refusee" | "absente" | "erreur";

interface CaptureImage { takePhoto(): Promise<Blob> }
type FabriqueCapture = new (piste: MediaStreamTrack) => CaptureImage;

const DELAI_PHOTO = 5000;

function etatDepuis(raison: unknown): EtatCamera {
  const nom = raison instanceof Error || raison instanceof DOMException ? raison.name : "";
  if (nom === "NotAllowedError" || nom === "SecurityError") return "refusee";
  return nom === "NotFoundError" || nom === "OverconstrainedError" ? "absente" : "erreur";
}

async function photoDuCapteur(piste: MediaStreamTrack): Promise<Blob | null> {
  const Capture = (window as unknown as { ImageCapture?: FabriqueCapture }).ImageCapture;
  if (!Capture) return null;
  // Certains appareils ne répondent jamais : on se rabat alors sur l'image de la vidéo.
  const delai = new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), DELAI_PHOTO); });
  return Promise.race([new Capture(piste).takePhoto().catch(() => null), delai]);
}

function imageDeLaVideo(video: HTMLVideoElement): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")?.drawImage(video, 0, 0);
  return new Promise((resolve) => { canvas.toBlob(resolve, "image/jpeg", 0.92); });
}

/** Caméra arrière : ne tourne que lorsque l'écran est affiché et l'application visible. */
export function useCamera(active: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const piste = useRef<MediaStreamTrack | null>(null);
  const [etat, setEtat] = useState<EtatCamera>("demarrage");
  const [essai, setEssai] = useState(0);
  const [visible, setVisible] = useState(() => !document.hidden);
  const [lampe, setLampe] = useState<"absente" | "eteinte" | "allumee">("absente");

  useEffect(() => {
    const suivre = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", suivre);
    return () => document.removeEventListener("visibilitychange", suivre);
  }, []);

  useEffect(() => {
    if (!active || !visible) return;
    let fini = false;
    let flux: MediaStream | null = null;
    const arreter = () => flux?.getTracks().forEach((t) => t.stop());
    setEtat("demarrage");
    (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1440 } },
          audio: false,
        });
        if (fini) { arreter(); return; }
        piste.current = flux.getVideoTracks()[0];
        const capacites = piste.current.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
        setLampe(capacites?.torch ? "eteinte" : "absente");
        if (video.current) {
          video.current.srcObject = flux;
          await video.current.play().catch(() => undefined);
        }
        if (!fini) setEtat("prete");
      } catch (raison) {
        if (!fini) setEtat(etatDepuis(raison));
      }
    })();
    return () => {
      fini = true;
      piste.current = null;
      arreter();
    };
  }, [active, visible, essai]);

  const photographier = useCallback(async (): Promise<Blob | null> => {
    const vue = video.current; // Gardée ici : l'écran peut être quitté pendant la prise.
    if (!piste.current || !vue?.videoWidth) return null;
    return (await photoDuCapteur(piste.current)) ?? imageDeLaVideo(vue).catch(() => null);
  }, []);

  const basculerLampe = useCallback(async () => {
    const allumer = lampe !== "allumee";
    try {
      await piste.current?.applyConstraints({ advanced: [{ torch: allumer } as MediaTrackConstraintSet] });
      setLampe(allumer ? "allumee" : "eteinte");
    } catch {
      setLampe("absente");
    }
  }, [lampe]);

  return { video, etat, lampe, photographier, basculerLampe, reessayer: () => setEssai((n) => n + 1) };
}
