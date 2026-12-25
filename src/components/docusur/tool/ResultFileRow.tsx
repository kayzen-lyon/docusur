import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Download, Eye, FileText, Loader2, Pencil } from "lucide-react";
import { isNativeApp } from "@/lib/native";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import type { ProcessedFile } from "@/lib/pdf/types";
import { renameKeepingExtension, splitFilename } from "@/lib/ux/filename";

interface ResultFileRowProps {
  file: ProcessedFile;
  /** Nom courant (éventuellement renommé). */
  name: string;
  onRename: (name: string) => void;
}

const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|json|html?|xml)$/i;
const COPY_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_PREVIEW_MAX_BYTES = 30 * 1024 * 1024;
const PDF_PREVIEW_MAX_BYTES = 60 * 1024 * 1024;

const isTextResult = (file: ProcessedFile) =>
  file.blob.size <= COPY_MAX_BYTES &&
  (file.blob.type.startsWith("text/") || file.blob.type === "application/json" || TEXT_EXTENSIONS.test(file.filename));

const isImageResult = (file: ProcessedFile) =>
  /^image\/(png|jpeg|webp|gif|bmp)$/.test(file.blob.type) && file.blob.size <= IMAGE_PREVIEW_MAX_BYTES;

const isPdfResult = (file: ProcessedFile) =>
  (file.blob.type === "application/pdf" || /\.pdf$/i.test(file.filename)) && file.blob.size <= PDF_PREVIEW_MAX_BYTES;

/** Sur Android, le fichier va dans Documents/DocuSûr : rien n'est téléchargé. */
const ENREGISTRER = isNativeApp() ? "Enregistrer" : "Télécharger";

const SMALL_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-50";

/** Une ligne de résultat : vignette, nom modifiable, copie du texte, aperçu, téléchargement. */
export function ResultFileRow({ file, name, onRename }: ResultFileRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<"idle" | "loading" | "error">("idle");
  const [copyState, setCopyState] = useState<"idle" | "done" | "error">("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  const inputId = useId();
  const { ext } = splitFilename(name);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Vignette des résultats image : adresse locale, révoquée au démontage.
  useEffect(() => {
    if (file.preview || !isImageResult(file)) return;
    const url = URL.createObjectURL(file.blob);
    setThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const startEditing = () => {
    setDraft(splitFilename(name).base);
    setEditing(true);
  };

  const finishEditing = (apply: boolean) => {
    if (apply) onRename(renameKeepingExtension(file.filename, draft));
    setEditing(false);
    requestAnimationFrame(() => renameButtonRef.current?.focus());
  };

  const showPdfPreview = async () => {
    setPreviewState("loading");
    try {
      const { renderFirstPagePreview } = await import("@/lib/ux/pdf-preview");
      const image = await renderFirstPagePreview(file.blob);
      if (!alive.current) return;
      setPreviewUrl(URL.createObjectURL(image));
      setPreviewState("idle");
    } catch {
      if (alive.current) setPreviewState("error");
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(await file.blob.text());
      if (alive.current) setCopyState("done");
    } catch {
      if (alive.current) setCopyState("error");
    }
    window.setTimeout(() => { if (alive.current) setCopyState("idle"); }, 2500);
  };

  const thumb = file.preview || thumbUrl;

  return (
    <li data-menu={name} className="rounded-xl border border-border bg-background p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary">
          {thumb ? (
            <img src={thumb} alt="" draggable={false} className="h-full w-full object-cover" />
          ) : (
            <FileText className="h-5 w-5 text-trust-blue" aria-hidden="true" />
          )}
        </span>

        <div className="min-w-0 flex-1 basis-40">
          {editing ? (
            <form
              onSubmit={(event) => { event.preventDefault(); finishEditing(true); }}
              className="flex flex-wrap items-center gap-2"
            >
              <label htmlFor={inputId} className="sr-only">Nouveau nom du fichier (sans l'extension)</label>
              <span className="flex min-w-0 flex-1 items-center rounded-lg border border-border-strong bg-card focus-within:border-primary">
                <input
                  id={inputId}
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); finishEditing(false); } }}
                  maxLength={120}
                  autoComplete="off"
                  spellCheck={false}
                  className="h-11 min-w-0 flex-1 rounded-lg bg-transparent px-3 text-sm text-foreground"
                />
                {ext && <span className="shrink-0 pr-3 text-sm text-muted-foreground">{ext}</span>}
              </span>
              <button type="submit" className="btn btn-soft h-11 px-4 text-sm">Valider</button>
              <button type="button" onClick={() => finishEditing(false)} className={SMALL_BUTTON}>Annuler</button>
            </form>
          ) : (
            <>
              <p className="truncate text-sm font-medium text-foreground" title={name}>{name}</p>
              <p className="text-xs text-muted-foreground">{formatFileSize(file.blob.size)}</p>
            </>
          )}
        </div>

        {!editing && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              ref={renameButtonRef}
              onClick={startEditing}
              aria-label={`Renommer ${name}`}
              title="Renommer avant de télécharger"
              className={SMALL_BUTTON}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Renommer</span>
            </button>
            {isTextResult(file) && (
              <button type="button" onClick={copyText} aria-label={`Copier le texte de ${name}`} data-menu-label="Copier le texte" className={SMALL_BUTTON}>
                {copyState === "done" ? <Check className="h-4 w-4 text-emerald" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                <span>{copyState === "done" ? "Copié" : "Copier"}</span>
              </button>
            )}
            {isPdfResult(file) && !previewUrl && (
              <button
                type="button"
                onClick={showPdfPreview}
                disabled={previewState === "loading"}
                aria-label={`Afficher un aperçu de la première page de ${name}`}
                data-menu-label="Afficher un aperçu"
                className={SMALL_BUTTON}
              >
                {previewState === "loading" ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Aperçu</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadBlob(file.blob, name)}
              aria-label={`${ENREGISTRER} ${name}`}
              className="btn btn-primary h-11 px-5 text-sm"
            >
              <Download className="h-4 w-4" aria-hidden="true" /> {ENREGISTRER}
            </button>
          </div>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {copyState === "done" ? "Texte copié dans le presse-papiers." : ""}
      </p>
      {copyState === "error" && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          Copie impossible : le navigateur a refusé l'accès au presse-papiers. Téléchargez le fichier à la place.
        </p>
      )}
      {previewState === "error" && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          Aperçu indisponible : ce PDF est protégé par mot de passe ou ne peut pas être affiché. Le téléchargement reste possible.
        </p>
      )}
      {previewUrl && (
        <figure className="mt-3">
          <img
            src={previewUrl}
            alt={`Aperçu de la première page de ${name}`}
            className="mx-auto max-h-96 w-auto max-w-full rounded-lg border border-border shadow-e2"
          />
          <figcaption className="mt-2 text-center text-xs text-muted-foreground">Première page — aperçu réduit</figcaption>
        </figure>
      )}
    </li>
  );
}
