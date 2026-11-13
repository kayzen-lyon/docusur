import { useEffect, useRef, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Camera, Check, X, Download, RotateCcw, Upload, Loader2 } from "lucide-react";
import { downloadBlob } from "@/lib/pdf/download";

interface Shot {
  url: string;
  blob: Blob;
}

// Applique un filtre "document" : niveaux de gris + augmentation de contraste,
// pour des scans nets et légers, sans dépendance lourde (OpenCV).
function enhance(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    g = (g - 128) * 1.35 + 138; // contraste + léger éclaircissement
    g = Math.max(0, Math.min(255, g));
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(im, 0, 0);
}

export function CameraScanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [cameraError, setCameraError] = useState(false);
  const [enhanceOn, setEnhanceOn] = useState(true);
  const [building, setBuilding] = useState(false);
  const [done, setDone] = useState<Blob | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraError(false);
    } catch {
      setCameraError(true);
    }
  }, []);

  useEffect(() => {
    startCamera();
    return stopCamera;
  }, [startCamera, stopCamera]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0);
    if (enhanceOn) enhance(ctx, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob) setShots((s) => [...s, { url: URL.createObjectURL(blob), blob }]);
    }, "image/jpeg", 0.85);
  };

  const onFilePick = async (files: FileList | null) => {
    if (!files) return;
    const newShots: Shot[] = [];
    for (const f of Array.from(files)) {
      const img = new Image();
      const url = URL.createObjectURL(f);
      await new Promise<void>((res) => { img.onload = () => res(); img.onerror = () => res(); img.src = url; });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 1000;
      canvas.height = img.naturalHeight || 1400;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      if (enhanceOn) enhance(ctx, canvas.width, canvas.height);
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.85));
      newShots.push({ url: URL.createObjectURL(blob), blob });
      URL.revokeObjectURL(url);
    }
    setShots((s) => [...s, ...newShots]);
  };

  const removeShot = (i: number) => setShots((s) => s.filter((_, idx) => idx !== i));

  const buildPdf = async () => {
    if (!shots.length) return;
    setBuilding(true);
    try {
      const { wave2 } = await import("@/lib/pdf/new-tools-2");
      const files = shots.map((s, i) => new File([s.blob], `page_${i + 1}.jpg`, { type: "image/jpeg" }));
      const res = await wave2.imagesToPdf(files, () => {}, {});
      setDone(res.files[0].blob);
      stopCamera();
    } finally {
      setBuilding(false);
    }
  };

  const reset = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]);
    setDone(null);
    startCamera();
  };

  if (done) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="bg-card p-8 rounded-2xl border border-emerald/30 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-emerald/10 flex items-center justify-center mx-auto">
          <Check className="w-8 h-8 text-emerald" />
        </div>
        <p className="text-lg font-bold text-foreground">Document numérisé ({shots.length} page{shots.length > 1 ? "s" : ""})</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={() => downloadBlob(done, "document_scanné.pdf")} className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-display px-6 py-3 rounded-full font-semibold hover:shadow-e3 transition text-sm">
            <Download className="w-4 h-4" /> Télécharger le PDF
          </button>
          <button onClick={reset} className="inline-flex items-center justify-center gap-2 border border-border text-muted-foreground hover:text-foreground px-6 py-3 rounded-xl text-sm transition">
            <RotateCcw className="w-4 h-4" /> Nouveau scan
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="relative rounded-2xl overflow-hidden border border-border bg-black aspect-[3/4] max-h-[60vh] mx-auto">
        {!cameraError ? (
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center p-6 bg-card">
            <Camera className="w-10 h-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground max-w-xs">
              Caméra indisponible. Importez plutôt des photos de votre document.
            </p>
            <label className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-display px-5 py-2.5 rounded-full font-semibold text-sm cursor-pointer hover:shadow-e3 transition">
              <Upload className="w-4 h-4" /> Choisir des photos
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => onFilePick(e.target.files)} />
            </label>
          </div>
        )}
        {!cameraError && (
          <button
            onClick={capture}
            aria-label="Capturer une page"
            className="absolute bottom-4 left-1/2 -translate-x-1/2 w-16 h-16 rounded-full bg-white border-4 border-white/60 shadow-lg active:scale-95 transition flex items-center justify-center"
          >
            <span className="w-12 h-12 rounded-full bg-white ring-2 ring-primary" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
          <input type="checkbox" checked={enhanceOn} onChange={(e) => setEnhanceOn(e.target.checked)} className="accent-trust-blue w-4 h-4" />
          Améliorer (contraste document)
        </label>
        <label className="inline-flex items-center gap-1.5 text-sm text-trust-blue font-semibold cursor-pointer hover:underline">
          <Upload className="w-4 h-4" /> Importer des photos
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => onFilePick(e.target.files)} />
        </label>
      </div>

      {shots.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {shots.map((s, i) => (
              <div key={i} className="relative group aspect-[3/4] rounded-lg overflow-hidden border border-border">
                <img src={s.url} alt={`Page ${i + 1}`} className="w-full h-full object-cover" />
                <span className="absolute top-1 left-1 text-[10px] font-bold bg-primary text-primary-foreground font-display rounded px-1.5">{i + 1}</span>
                <button onClick={() => removeShot(i)} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition" aria-label="Supprimer">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={buildPdf}
            disabled={building}
            className="w-full bg-primary text-primary-foreground font-display py-3.5 rounded-full font-bold hover:shadow-e3 transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {building ? <><Loader2 className="w-4 h-4 animate-spin" /> Génération…</> : <>Générer le PDF ({shots.length} page{shots.length > 1 ? "s" : ""})</>}
          </button>
        </div>
      )}

      <p className="text-xs text-muted-foreground text-center flex items-center justify-center gap-1.5">
        <Check className="w-3.5 h-3.5 text-emerald" /> Traitement 100% local — aucune image n'est envoyée sur un serveur.
      </p>
    </div>
  );
}
