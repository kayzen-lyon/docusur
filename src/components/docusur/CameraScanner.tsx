import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, Check, Download, Loader2, RotateCcw, Upload, X } from "lucide-react";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import { processors } from "@/lib/pdf/processors";
import { moveItem } from "@/lib/ux/file-intake";

interface Shot {
  url: string;
  blob: Blob;
}

type CameraState = "starting" | "ready" | "denied" | "missing" | "unsupported" | "error";

interface CameraScannerProps {
  /** Appelé quand un PDF a été produit (suivi des outils récemment utilisés). */
  onUsed?: () => void;
}

const CAMERA_MESSAGES: Record<Exclude<CameraState, "starting" | "ready">, { title: string; help: string }> = {
  denied: {
    title: "Accès à la caméra refusé",
    help: "Autorisez la caméra pour ce site : cliquez sur l'icône à gauche de l'adresse (cadenas ou caméra), choisissez « Autoriser », puis « Réessayer ». Sur téléphone, vérifiez aussi les réglages du navigateur. Vous pouvez sinon importer des photos.",
  },
  missing: {
    title: "Aucune caméra détectée",
    help: "Branchez une caméra, ou importez des photos de votre document.",
  },
  unsupported: {
    title: "Caméra indisponible dans ce navigateur",
    help: "La caméra n'est accessible que sur une page sécurisée (https) et dans un navigateur récent. Importez plutôt des photos de votre document.",
  },
  error: {
    title: "La caméra n'a pas pu démarrer",
    help: "Elle est peut-être utilisée par une autre application. Fermez-la puis réessayez, ou importez des photos.",
  },
};

function cameraStateFromError(error: unknown): CameraState {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  return "error";
}

// Filtre « document » : niveaux de gris et contraste renforcé, pour des
// scans nets et légers, sans dépendance lourde.
function enhance(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    g = (g - 128) * 1.35 + 138;
    g = Math.max(0, Math.min(255, g));
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(im, 0, 0);
}

const canvasToJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));

const THUMB_BUTTON =
  "flex h-11 w-11 items-center justify-center rounded-full bg-card/95 text-foreground shadow-e2 transition-colors hover:bg-card disabled:pointer-events-none disabled:opacity-40";

export function CameraScanner({ onUsed }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shotsRef = useRef<Shot[]>([]);
  const mounted = useRef(true);
  const [shots, setShots] = useState<Shot[]>([]);
  const [camera, setCamera] = useState<CameraState>("starting");
  const [attempt, setAttempt] = useState(0);
  const [enhanceOn, setEnhanceOn] = useState(true);
  const [building, setBuilding] = useState(false);
  const [done, setDone] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  shotsRef.current = shots;

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // La caméra ne tourne que pendant la prise de vue. L'effet s'exécute une
  // fois la <video> montée (donc aussi après « Nouveau scan »), et son
  // nettoyage coupe le flux : en quittant la page, en passant à l'écran de
  // résultat, ou si l'autorisation arrive après le départ de l'utilisateur.
  const capturing = done === null;
  useEffect(() => {
    if (!capturing) return;
    let cancelled = false;
    stopCamera();
    setCamera("starting");

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamera("unsupported");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        if (!cancelled) setCamera("ready");
      } catch (reason) {
        if (!cancelled) setCamera(cameraStateFromError(reason));
      }
    };
    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [capturing, attempt, stopCamera]);

  // Au démontage : libère toutes les vignettes encore en mémoire.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      shotsRef.current.forEach((shot) => URL.revokeObjectURL(shot.url));
    };
  }, []);

  const addShots = (blobs: Blob[]) => {
    if (blobs.length === 0) return;
    if (!mounted.current) return;
    const added = blobs.map((blob) => ({ url: URL.createObjectURL(blob), blob }));
    setShots((current) => [...current, ...added]);
    const total = shotsRef.current.length + added.length;
    setAnnouncement(added.length === 1 ? `Page ${total} ajoutée.` : `${added.length} pages ajoutées, ${total} au total.`);
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    if (enhanceOn) enhance(ctx, canvas.width, canvas.height);
    const blob = await canvasToJpeg(canvas);
    if (blob) addShots([blob]);
    else setError("La capture a échoué. Réessayez.");
  };

  const onFilePick = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setError("");
    const blobs: Blob[] = [];
    const unreadable: string[] = [];
    for (const file of Array.from(list)) {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
        });
        // Image illisible (HEIC sur certains navigateurs, fichier corrompu) : on la saute.
        if (!img.naturalWidth || !img.naturalHeight) {
          unreadable.push(file.name);
          continue;
        }
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          unreadable.push(file.name);
          continue;
        }
        ctx.drawImage(img, 0, 0);
        if (enhanceOn) enhance(ctx, canvas.width, canvas.height);
        const blob = await canvasToJpeg(canvas);
        if (blob) blobs.push(blob);
        else unreadable.push(file.name);
      } catch {
        unreadable.push(file.name);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (!mounted.current) return;
    addShots(blobs);
    if (unreadable.length > 0) {
      setError(
        `${unreadable.length > 1 ? "Images illisibles, ignorées" : "Image illisible, ignorée"} : ${unreadable.join(", ")}. Utilisez des fichiers JPG ou PNG.`,
      );
    }
  };

  const removeShot = (index: number) => {
    const shot = shots[index];
    if (!shot) return;
    URL.revokeObjectURL(shot.url);
    setShots((current) => current.filter((item) => item !== shot));
    setAnnouncement(`Page ${index + 1} supprimée. ${shots.length - 1} page${shots.length - 1 > 1 ? "s" : ""} restante${shots.length - 1 > 1 ? "s" : ""}.`);
  };

  const moveShot = (from: number, to: number) => {
    if (to < 0 || to >= shots.length) return;
    setShots((current) => moveItem(current, from, to));
    setAnnouncement(`Page déplacée en position ${to + 1} sur ${shots.length}.`);
  };

  const buildPdf = async () => {
    if (!shots.length || building) return;
    setBuilding(true);
    setError("");
    try {
      const files = shots.map((shot, index) => new File([shot.blob], `page_${index + 1}.jpg`, { type: "image/jpeg" }));
      const result = await processors["scanner-camera"](files, () => {}, {});
      const pdf = result.files[0]?.blob;
      if (!pdf) throw new Error("Aucun PDF n'a été produit.");
      if (!mounted.current) return;
      setDone(pdf);
      onUsed?.();
    } catch (reason) {
      if (!mounted.current) return;
      const detail = reason instanceof Error && reason.message ? ` (${reason.message})` : "";
      setError(`Le PDF n'a pas pu être généré${detail}. Retirez la dernière page ajoutée ou réessayez.`);
    } finally {
      if (mounted.current) setBuilding(false);
    }
  };

  const reset = () => {
    shots.forEach((shot) => URL.revokeObjectURL(shot.url));
    setShots([]);
    setError("");
    setAnnouncement("");
    // Repasser en mode capture relance la caméra par l'effet ci-dessus,
    // une fois la <video> de nouveau affichée.
    setDone(null);
  };

  if (done) {
    return (
      <div className="fade-up space-y-5 rounded-2xl border border-emerald/30 bg-card p-6 text-center sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald/10">
          <Check className="h-8 w-8 text-emerald" aria-hidden="true" />
        </div>
        <div role="status">
          <h2 className="text-xl">Document numérisé</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {shots.length} page{shots.length > 1 ? "s" : ""} · {formatFileSize(done.size)}
          </p>
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={() => downloadBlob(done, "document_scanné.pdf")} className="btn btn-md btn-primary">
            <Download className="h-4 w-4" aria-hidden="true" /> Télécharger le PDF
          </button>
          <button type="button" onClick={reset} className="btn btn-md btn-outline">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Nouveau scan
          </button>
        </div>
      </div>
    );
  }

  const problem = camera !== "starting" && camera !== "ready" ? CAMERA_MESSAGES[camera] : null;

  return (
    <div className="space-y-5">
      <div className="relative mx-auto aspect-[3/4] max-h-[60vh] overflow-hidden rounded-2xl border border-border bg-navy-deep">
        {/* La <video> reste montée même en cas d'erreur : « Réessayer » la retrouve. */}
        <video
          ref={videoRef}
          playsInline
          muted
          aria-label="Aperçu de la caméra"
          className={`h-full w-full object-cover ${camera === "ready" ? "" : "invisible"}`}
        />
        {camera === "starting" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white" role="status">
            <Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <p className="text-sm">Démarrage de la caméra… Autorisez l'accès si le navigateur le demande.</p>
          </div>
        )}
        {problem && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-card p-6 text-center">
            <Camera className="h-10 w-10 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="font-display text-base font-bold text-navy">{problem.title}</p>
            <p className="max-w-xs text-sm text-muted-foreground">{problem.help}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {camera !== "unsupported" && (
                <button type="button" onClick={() => setAttempt((value) => value + 1)} className="btn btn-outline h-11 px-5 text-sm">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Réessayer
                </button>
              )}
              <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-primary h-11 px-5 text-sm">
                <Upload className="h-4 w-4" aria-hidden="true" /> Choisir des photos
              </button>
            </div>
          </div>
        )}
        {camera === "ready" && (
          <button
            type="button"
            onClick={capture}
            aria-label={`Capturer la page ${shots.length + 1}`}
            className="absolute bottom-4 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full border-4 border-white/60 bg-white shadow-e4"
          >
            <span className="h-12 w-12 rounded-full bg-white ring-2 ring-primary" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={enhanceOn} onChange={(event) => setEnhanceOn(event.target.checked)} className="h-5 w-5" />
          Améliorer le contraste (noir et blanc)
        </label>
        <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-soft h-11 px-5 text-sm">
          <Upload className="h-4 w-4" aria-hidden="true" /> Importer des photos
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            void onFilePick(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {shots.length > 0 && (
        <div className="space-y-3">
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Pages capturées, dans l'ordre du PDF">
            {shots.map((shot, index) => (
              <li key={shot.url} className="relative aspect-[3/4] overflow-hidden rounded-lg border border-border">
                <img src={shot.url} alt={`Page ${index + 1}`} draggable={false} className="h-full w-full object-cover" />
                <span className="absolute left-1.5 top-1.5 rounded-full bg-primary px-2 py-0.5 font-display text-xs font-bold text-primary-foreground">
                  {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeShot(index)}
                  aria-label={`Supprimer la page ${index + 1}`}
                  className={`${THUMB_BUTTON} absolute right-1 top-1 hover:text-destructive`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
                {shots.length > 1 && (
                  <span className="absolute inset-x-1 bottom-1 flex justify-between">
                    <button
                      type="button"
                      onClick={() => moveShot(index, index - 1)}
                      disabled={index === 0}
                      aria-label={`Avancer la page ${index + 1} d'un rang`}
                      className={THUMB_BUTTON}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveShot(index, index + 1)}
                      disabled={index === shots.length - 1}
                      aria-label={`Reculer la page ${index + 1} d'un rang`}
                      className={THUMB_BUTTON}
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
          <button type="button" onClick={buildPdf} disabled={building} className="btn btn-lg btn-primary w-full">
            {building ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Génération…
              </>
            ) : (
              <>Générer le PDF ({shots.length} page{shots.length > 1 ? "s" : ""})</>
            )}
          </button>
        </div>
      )}

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Check className="h-3.5 w-3.5 shrink-0 text-emerald" aria-hidden="true" />
        Les images restent dans votre navigateur : aucune n'est envoyée sur un serveur.
      </p>
    </div>
  );
}
