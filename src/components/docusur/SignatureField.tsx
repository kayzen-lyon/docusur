import { useEffect, useId, useRef, useState } from "react";
import { Eraser, ImageUp, Keyboard, PenLine } from "lucide-react";
import {
  SIGNATURE_INK, SIGNATURE_PREVIEW_FONT, imageFileToSignature, renderTypedSignature,
} from "@/lib/ux/signature-render";

interface Props {
  /** Reçoit un PNG transparent (data URL), ou une chaîne vide quand la signature est effacée. */
  onChange: (dataUrl: string) => void;
}

type Mode = "draw" | "type" | "import";

const MODES: { id: Mode; label: string; icon: typeof PenLine }[] = [
  { id: "draw", label: "Dessiner", icon: PenLine },
  { id: "type", label: "Saisir au clavier", icon: Keyboard },
  { id: "import", label: "Importer une image", icon: ImageUp },
];

const CLEAR_BUTTON =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-destructive disabled:pointer-events-none disabled:opacity-40";

/** Zone de dessin (souris, doigt, stylet). */
function SignaturePad({ onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const inked = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  // La taille interne du canevas suit sa taille affichée (rotation de
  // l'écran, redimensionnement) : sans cela, le trait se décale du doigt.
  // Le tracé existant est recopié à la nouvelle échelle.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const applySize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const ratio = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
      const width = Math.round(rect.width * ratio);
      const height = Math.round(rect.height * ratio);
      if (canvas.width === width && canvas.height === height) return;
      let copy: HTMLCanvasElement | null = null;
      if (inked.current && canvas.width > 0 && canvas.height > 0) {
        copy = document.createElement("canvas");
        copy.width = canvas.width;
        copy.height = canvas.height;
        copy.getContext("2d")?.drawImage(canvas, 0, 0);
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      if (copy) ctx.drawImage(copy, 0, 0, width, height);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = SIGNATURE_INK;
    };
    applySize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(applySize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const position = (event: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const start = (event: React.PointerEvent) => {
    event.preventDefault();
    drawing.current = true;
    last.current = position(event);
    canvasRef.current?.setPointerCapture(event.pointerId);
  };

  const move = (event: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const point = position(event);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    last.current = point;
    if (!inked.current) {
      inked.current = true;
      setHasInk(true);
    }
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    if (inked.current && canvasRef.current) onChange(canvasRef.current.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    inked.current = false;
    setHasInk(false);
    onChange("");
  };

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-border-strong/60 bg-white">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={hasInk ? "Signature dessinée" : "Zone de dessin de la signature, vide"}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          className="block h-40 w-full cursor-crosshair touch-none"
        />
        {!hasInk && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-slate-500">
            Dessinez votre signature ici, à la souris ou au doigt
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={clear} disabled={!hasInk} className={CLEAR_BUTTON}>
          <Eraser className="h-4 w-4" aria-hidden="true" /> Effacer le dessin
        </button>
        <p className="text-xs text-muted-foreground">Au clavier, choisissez « Saisir au clavier ».</p>
      </div>
    </div>
  );
}

/** Nom tapé, rendu dans une police cursive du système. */
function TypedSignature({ onChange }: Props) {
  const [name, setName] = useState("");
  const inputId = useId();

  const update = (value: string) => {
    setName(value);
    onChange(renderTypedSignature(value));
  };

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-sm font-medium text-foreground">Votre nom</label>
      <input
        id={inputId}
        type="text"
        value={name}
        onChange={(event) => update(event.target.value)}
        maxLength={60}
        autoComplete="off"
        placeholder="Prénom Nom"
        className="h-12 w-full rounded-lg border border-border-strong bg-background px-3 text-sm text-foreground"
      />
      <div
        aria-hidden="true"
        className="flex h-28 items-center justify-center overflow-hidden rounded-lg border border-border bg-white px-4"
      >
        {name.trim() ? (
          <span
            className="max-w-full truncate text-4xl italic"
            style={{ fontFamily: SIGNATURE_PREVIEW_FONT, color: SIGNATURE_INK }}
          >
            {name}
          </span>
        ) : (
          <span className="text-sm text-slate-500">L'aperçu de la signature apparaît ici</span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => update("")} disabled={!name} className={CLEAR_BUTTON}>
          <Eraser className="h-4 w-4" aria-hidden="true" /> Effacer
        </button>
        <p className="text-xs text-muted-foreground">La police cursive dépend de celles installées sur votre appareil.</p>
      </div>
    </div>
  );
}

/** Photo ou scan d'une signature existante. */
function ImportedSignature({ onChange }: Props) {
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await imageFileToSignature(file);
      if (!alive.current) return;
      setPreview(dataUrl);
      setError("");
      onChange(dataUrl);
    } catch (reason) {
      if (!alive.current) return;
      setError(reason instanceof Error ? reason.message : "Cette image est illisible.");
    }
  };

  const clear = () => {
    setPreview("");
    setError("");
    onChange("");
  };

  return (
    <div className="space-y-2">
      <div className="flex h-40 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-border-strong/60 bg-white p-3">
        {preview ? (
          <img src={preview} alt="Signature importée" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="px-4 text-center text-sm text-slate-500">
            PNG, JPG ou WebP, 5 Mo au plus. Un fond transparent ou blanc donne le meilleur résultat.
          </span>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => inputRef.current?.click()} className="btn btn-soft h-11 px-5 text-sm">
          <ImageUp className="h-4 w-4" aria-hidden="true" /> {preview ? "Choisir une autre image" : "Choisir une image"}
        </button>
        <button type="button" onClick={clear} disabled={!preview} className={CLEAR_BUTTON}>
          <Eraser className="h-4 w-4" aria-hidden="true" /> Retirer l'image
        </button>
      </div>
    </div>
  );
}

// Champ de signature à trois entrées équivalentes : dessin, saisie au
// clavier, import d'une image. Toutes produisent le même PNG transparent.
// L'image n'est jamais enregistrée : elle vit dans l'état de la page.
export function SignatureField({ onChange }: Props) {
  const [mode, setMode] = useState<Mode>("draw");
  const groupId = useId();

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    // Chaque mode repart de zéro : la valeur transmise correspond toujours à ce qui est affiché.
    onChange("");
    setMode(next);
  };

  return (
    <div role="group" aria-labelledby={groupId} className="space-y-3">
      <p id={groupId} className="sr-only">Signature : trois façons de la fournir</p>
      <div className="flex flex-wrap gap-2">
        {MODES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => switchMode(id)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
              mode === id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:border-primary hover:text-primary"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {mode === "draw" && <SignaturePad onChange={onChange} />}
      {mode === "type" && <TypedSignature onChange={onChange} />}
      {mode === "import" && <ImportedSignature onChange={onChange} />}

      <p className="text-xs text-muted-foreground">
        Cette image est apposée telle quelle sur la page. Elle n'est ni enregistrée ni transmise, et n'a pas de valeur de certification.
      </p>
    </div>
  );
}
