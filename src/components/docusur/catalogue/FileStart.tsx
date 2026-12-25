import { useId, useRef } from "react";
import { FileCheck2, FileQuestion, Upload, X } from "lucide-react";
import { formatFileSize } from "@/lib/pdf/download";
import { usePageFileDrop } from "@/hooks/use-page-file-drop";

interface FileStartProps {
  files: readonly File[];
  /** Nombre d'outils qui acceptent ces fichiers. */
  compatibleCount: number;
  onFiles: (files: File[]) => void;
}

function summary(files: readonly File[]): string {
  if (files.length === 1) return files[0].name;
  return `${files.length} fichiers`;
}

/**
 * Entrée par le fichier : on dépose un document, le catalogue ne garde que
 * les outils qui l'acceptent, et l'outil choisi s'ouvre avec le fichier.
 */
export function FileStart({ files, compatibleCount, onFiles }: FileStartProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const dragging = usePageFileDrop((dropped) => onFiles(dropped));
  const chosen = files.length > 0;
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const plural = files.length > 1;

  const title = dragging
    ? "Lâchez le fichier, où que vous soyez sur la page"
    : chosen
      ? summary(files)
      : "Partez de votre fichier";
  const chosenHelp = compatibleCount
    ? `${formatFileSize(total)} · ${compatibleCount} ${compatibleCount > 1 ? "outils acceptent" : "outil accepte"} ${plural ? "ces fichiers" : "ce fichier"}. Choisissez-en un, il s'ouvrira avec.`
    : `Aucun outil n'accepte ${plural ? "ces fichiers ensemble. Essayez avec un seul." : "ce type de fichier."}`;
  const Icon = !chosen || dragging ? Upload : compatibleCount ? FileCheck2 : FileQuestion;

  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border-2 border-dashed p-5 transition-colors sm:flex-row sm:items-center sm:p-6 ${
        dragging ? "border-primary bg-primary/10" : chosen ? "border-primary/50 bg-card" : "border-border-strong/60 bg-card"
      }`}
    >
      <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary sm:flex">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1" role="status">
        <p className="break-words font-display text-lg font-bold leading-snug text-navy">{title}</p>
        <p id={helpId} className="mt-1 text-sm text-muted-foreground">
          {chosen ? chosenHelp : "Déposez-le ou choisissez-le : seuls les outils qui l'acceptent s'affichent. Il reste sur votre appareil."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          aria-describedby={helpId}
          className={`btn btn-md flex-1 sm:flex-none ${chosen ? "btn-soft" : "btn-primary"}`}
        >
          {chosen ? "Changer" : "Choisir un fichier"}
        </button>
        {chosen && (
          <button
            type="button"
            onClick={() => onFiles([])}
            aria-label={plural ? "Retirer les fichiers" : "Retirer le fichier"}
            className="flex h-12 w-12 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (picked.length > 0) onFiles(picked);
        }}
      />
    </div>
  );
}
