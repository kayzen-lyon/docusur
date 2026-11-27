import { useCallback, useId, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import type { ToolConfig } from '@/lib/pdf/types';
import { formatAcceptList, intakeFiles, maxFilesOf } from '@/lib/ux/file-intake';
import { describeFileCount, limitsSentence } from '@/lib/ux/tool-help';
import { usePageFileDrop } from '@/hooks/use-page-file-drop';
import { usePremium } from '@/hooks/use-premium';
import { isFreePlan } from '@/lib/premium/limits';
import { effectiveLimits } from '@/lib/premium/plans';
import { FileList } from './tool/FileList';

interface FileUploadZoneProps {
  config: ToolConfig;
  files: File[];
  onFilesChange: (files: File[]) => void;
}

interface Notice {
  rejected: string[];
  overflow: number;
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count > 1 ? pluralForm : singular;
}

export const FileUploadZone = ({ config, files, onFilesChange }: FileUploadZoneProps) => {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const formats = formatAcceptList(config.accept);
  const max = maxFilesOf(config);
  const full = config.multiple && files.length >= max;
  // Plafonds annoncés : ceux de l'offre en cours. Offre désactivée ou licence
  // active, ce sont les limites techniques, comme avant.
  const { enabled, premium, loading } = usePremium();
  const planState = { enabled, premium: premium || loading };
  const planLimits = effectiveLimits(planState);
  const freePlan = isFreePlan(planState);

  // Point d'entrée unique : sélection, dépôt sur la page et collage passent
  // tous par le même contrôle de type et de nombre.
  const addFiles = useCallback((incoming: File[], source: 'picker' | 'drop' | 'paste') => {
    if (incoming.length === 0) return;
    const result = intakeFiles(config, files, incoming);
    setNotice(result.rejected.length > 0 || result.overflow > 0 ? { rejected: result.rejected, overflow: result.overflow } : null);

    const parts: string[] = [];
    if (result.added.length === 1) {
      parts.push(
        `« ${result.added[0].name} » ${result.replaced ? 'remplace le fichier précédent' : source === 'paste' ? 'collé' : 'ajouté'}.`,
      );
    } else if (result.added.length > 1) {
      parts.push(`${result.added.length} fichiers ajoutés.`);
    }
    if (result.added.length > 0 && config.multiple) {
      parts.push(`${result.files.length} ${plural(result.files.length, 'fichier', 'fichiers')} dans la liste.`);
    }
    if (result.rejected.length > 0) {
      parts.push(`${result.rejected.length} ${plural(result.rejected.length, 'fichier refusé', 'fichiers refusés')} : type non accepté.`);
    }
    if (result.overflow > 0) {
      parts.push(`${result.overflow} ${plural(result.overflow, 'fichier laissé', 'fichiers laissés')} de côté : limite de ${max} atteinte.`);
    }
    setAnnouncement(parts.join(' '));
    if (result.added.length > 0) onFilesChange(result.files);
  }, [config, files, max, onFilesChange]);

  const isDragging = usePageFileDrop((dropped, source) => addFiles(dropped, source));

  const handleListChange = (next: File[]) => {
    setNotice(null);
    onFilesChange(next);
  };

  const title = isDragging
    ? 'Lâchez pour ajouter'
    : full
      ? `Limite de ${max} fichiers atteinte`
      : files.length > 0
        ? config.multiple ? 'Ajouter d’autres fichiers' : 'Remplacer le fichier'
        : config.multiple ? 'Déposez vos fichiers ici' : 'Déposez votre fichier ici';

  return (
    <div className="space-y-4">
      {/* Voile pleine page pendant un survol : on peut lâcher n'importe où. */}
      {isDragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-background/85 p-6 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-primary bg-card p-10 text-center shadow-e4">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <Upload className="h-7 w-7 text-primary" />
            </span>
            <span className="font-display text-xl font-bold text-navy">Lâchez n'importe où sur la page</span>
            <span className="text-sm text-muted-foreground">Formats acceptés : {formats}</span>
          </div>
        </div>
      )}

      {/* Vrai bouton : focalisable et activable au clavier (Entrée, Espace).
          L'input fichier reste hors de l'ordre de tabulation. */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={full}
        aria-describedby={helpId}
        data-active={isDragging}
        className={`border-beam relative flex w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed bg-card text-center transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-60 ${
          files.length > 0 ? 'p-6' : 'p-8 sm:p-10'
        } ${isDragging ? 'border-primary bg-primary/5' : 'border-border-strong/60 hover:border-primary'}`}
      >
        <span className={`flex items-center justify-center rounded-full bg-secondary ${files.length > 0 ? 'h-12 w-12' : 'h-16 w-16 sm:h-20 sm:w-20'}`}>
          <Upload className={files.length > 0 ? 'h-5 w-5 text-primary' : 'h-7 w-7 text-primary'} aria-hidden="true" />
        </span>
        <span className="block">
          <span className={`mb-1 block font-display font-bold text-navy ${files.length > 0 ? 'text-base' : 'text-xl'}`}>{title}</span>
          <span id={helpId} className="block text-sm text-muted-foreground">
            Cliquez pour parcourir, glissez sur la page ou collez (Ctrl/⌘ + V)
            <span className="mt-1 block">
              {formats === 'tous les types de fichiers' ? 'Tous les types de fichiers' : formats}
              {' · '}
              {describeFileCount(config, planLimits.maxFilesPerTask)}
              {' · '}
              {limitsSentence(planLimits)}
              {freePlan ? ' (offre gratuite)' : ''}
            </span>
          </span>
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={config.accept || undefined}
        multiple={config.multiple}
        onChange={(event) => {
          addFiles(Array.from(event.target.files ?? []), 'picker');
          event.target.value = '';
        }}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* Annonce discrète des ajouts, retraits et déplacements. */}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      {notice && (
        <div role="alert" className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {notice.rejected.length > 0 && (
            <p>
              {plural(notice.rejected.length, 'Fichier refusé', 'Fichiers refusés')} ({notice.rejected.slice(0, 5).join(', ')}
              {notice.rejected.length > 5 ? `, et ${notice.rejected.length - 5} de plus` : ''}) : cet outil accepte uniquement {formats}.
            </p>
          )}
          {notice.overflow > 0 && (
            <p>
              {config.multiple
                ? `${notice.overflow} ${plural(notice.overflow, 'fichier n’a pas été ajouté', 'fichiers n’ont pas été ajoutés')} : cet outil accepte ${max} fichiers au maximum.`
                : `Cet outil traite un seul fichier : seul le premier a été gardé (${notice.overflow} ${plural(notice.overflow, 'ignoré', 'ignorés')}).`}
            </p>
          )}
        </div>
      )}

      <FileList files={files} onChange={handleListChange} reorderable={config.multiple} onAnnounce={setAnnouncement} />
    </div>
  );
};
