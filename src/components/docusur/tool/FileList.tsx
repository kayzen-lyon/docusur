import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, GripVertical, Trash2, X } from "lucide-react";
import { formatFileSize } from "@/lib/pdf/download";
import { fileKey, moveItem } from "@/lib/ux/file-intake";
import { totalSize } from "@/lib/ux/size-summary";

interface FileListProps {
  files: File[];
  onChange: (files: File[]) => void;
  /** Vrai pour les outils à plusieurs fichiers : l'ordre de la liste est celui du traitement. */
  reorderable: boolean;
  /** Message pour la région d'annonce (lecteurs d'écran). */
  onAnnounce: (message: string) => void;
}

const THUMB_MAX_BYTES = 30 * 1024 * 1024;
const THUMB_TYPES = /^image\/(png|jpeg|webp|gif|bmp)$/;
const THUMB_EXTENSIONS = /\.(png|jpe?g|webp|gif|bmp)$/i;

function canPreview(file: File): boolean {
  if (file.size > THUMB_MAX_BYTES) return false;
  return THUMB_TYPES.test(file.type) || (!file.type && THUMB_EXTENSIONS.test(file.name));
}

/** Vignette d'une image : adresse d'objet locale, révoquée dès que la ligne disparaît. */
function FileThumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canPreview(file)) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    setFailed(false);
    return () => {
      URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [file]);

  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary">
      {url && !failed ? (
        <img src={url} alt="" draggable={false} onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <FileText className="h-5 w-5 text-trust-blue" aria-hidden="true" />
      )}
    </span>
  );
}

const ICON_BUTTON =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

/**
 * Liste des fichiers choisis : vignette, taille, retrait, et — pour les outils
 * à plusieurs fichiers — réordonnancement par glisser-déposer ou par les
 * boutons « monter / descendre » (clavier et écrans tactiles).
 */
export function FileList({ files, onChange, reorderable, onAnnounce }: FileListProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterMove = useRef<string | null>(null);

  // Après un déplacement au clavier, le focus suit le fichier déplacé.
  useEffect(() => {
    const wanted = focusAfterMove.current;
    if (!wanted) return;
    focusAfterMove.current = null;
    const [key, direction] = wanted.split("|");
    const preferred = buttons.current.get(`${key}|${direction}`);
    const fallback = buttons.current.get(`${key}|${direction === "up" ? "down" : "up"}`);
    (preferred && !preferred.disabled ? preferred : fallback)?.focus();
  }, [files]);

  if (files.length === 0) return null;

  const canReorder = reorderable && files.length > 1;

  const move = (from: number, to: number, viaKeyboard: "up" | "down" | null) => {
    if (to < 0 || to >= files.length || from === to) return;
    const file = files[from];
    if (viaKeyboard) focusAfterMove.current = `${fileKey(file)}|${viaKeyboard}`;
    onChange(moveItem(files, from, to));
    onAnnounce(`« ${file.name} » déplacé en position ${to + 1} sur ${files.length}.`);
  };

  const remove = (index: number) => {
    const file = files[index];
    onChange(files.filter((_, i) => i !== index));
    onAnnounce(`« ${file.name} » retiré. ${files.length - 1} fichier${files.length - 1 > 1 ? "s" : ""} dans la liste.`);
  };

  const clearAll = () => {
    onChange([]);
    onAnnounce("Tous les fichiers ont été retirés.");
  };

  const registerButton = (key: string) => (element: HTMLButtonElement | null) => {
    if (element) buttons.current.set(key, element);
    else buttons.current.delete(key);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">
            {files.length} fichier{files.length > 1 ? "s" : ""}
          </span>{" "}
          · {formatFileSize(totalSize(files))}
          {files.length > 1 ? " au total" : ""}
        </p>
        {files.length > 1 && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Tout retirer
          </button>
        )}
      </div>

      {canReorder && (
        <p className="text-xs text-muted-foreground">
          L'ordre de la liste est celui du traitement : glissez une ligne ou utilisez les flèches pour le modifier.
        </p>
      )}

      <ol className="space-y-2" aria-label="Fichiers sélectionnés">
        {files.map((file, index) => {
          const key = fileKey(file);
          const isDragged = dragIndex === index;
          const isTarget = overIndex === index && dragIndex !== null && dragIndex !== index;
          return (
            <li
              key={key}
              data-menu={file.name}
              draggable={canReorder}
              onDragStart={(event) => {
                if (!canReorder) return;
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(index));
                setDragIndex(index);
              }}
              onDragOver={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (overIndex !== index) setOverIndex(index);
              }}
              onDrop={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
                move(dragIndex, index, null);
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              className={`flex items-center gap-2 rounded-xl border bg-card p-2 transition-colors sm:gap-3 sm:p-3 ${
                isTarget ? "border-primary bg-primary/5" : "border-border"
              } ${isDragged ? "opacity-50" : ""}`}
            >
              {canReorder && (
                <span className="hidden cursor-grab text-border-strong sm:flex" aria-hidden="true" title="Glisser pour déplacer">
                  <GripVertical className="h-5 w-5" />
                </span>
              )}
              {canReorder && (
                <span
                  aria-hidden="true"
                  className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-secondary px-1.5 font-display text-xs font-bold text-navy"
                >
                  {index + 1}
                </span>
              )}
              {/* Sous 400 px, les trois boutons d'une liste réordonnable priment sur la vignette. */}
              <span className={canReorder ? "hidden min-[400px]:block" : "block"}>
                <FileThumb file={file} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground" title={file.name}>{file.name}</p>
                <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
              </div>
              {canReorder && (
                <>
                  <button
                    type="button"
                    ref={registerButton(`${key}|up`)}
                    onClick={() => move(index, index - 1, "up")}
                    disabled={index === 0}
                    aria-label={`Monter ${file.name} (position ${index + 1} sur ${files.length})`}
                    className={ICON_BUTTON}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    ref={registerButton(`${key}|down`)}
                    onClick={() => move(index, index + 1, "down")}
                    disabled={index === files.length - 1}
                    aria-label={`Descendre ${file.name} (position ${index + 1} sur ${files.length})`}
                    className={ICON_BUTTON}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => remove(index)}
                aria-label={`Retirer ${file.name}`}
                data-menu-danger=""
                className={`${ICON_BUTTON} hover:bg-destructive/10 hover:text-destructive`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
