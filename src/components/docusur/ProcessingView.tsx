import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileArchive, Loader2, ShieldCheck } from 'lucide-react';
import { LIEU_TRAITEMENT } from '@/lib/native';
import { useWindowProgress } from '@/hooks/use-window-progress';
import { downloadBlob, formatFileSize } from '@/lib/pdf/download';
import type { ProcessedResult } from '@/lib/pdf/types';
import { uniqueNames } from '@/lib/ux/filename';
import { summarizeSizeChange } from '@/lib/ux/size-summary';
import { ContinueWith } from './tool/ContinueWith';
import { ImageCompare } from './tool/ImageCompare';
import { isComparableImage } from './tool/comparable-image';
import { ResultFileRow } from './tool/ResultFileRow';

interface ProcessingViewProps {
  progress: number;
  status: string;
  result: ProcessedResult | null;
  error: string | null;
  /** Repart d'un formulaire vide. */
  onReset: () => void;
  /** Revient au formulaire en gardant fichiers et options (après une erreur). */
  onRetry?: () => void;
  /** Abandonne le traitement en cours : son résultat sera ignoré. */
  onCancel?: () => void;
  /** Fichiers fournis à l'outil, pour le résumé « avant → après ». */
  inputFiles?: readonly { name: string; size: number }[];
  toolId?: string;
}

function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return ref;
}

function ErrorPanel({ error, onReset, onRetry }: Pick<ProcessingViewProps, 'onReset' | 'onRetry'> & { error: string }) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  return (
    <div role="alert" className="fade-up space-y-4 rounded-2xl border border-destructive/30 bg-card p-6 text-center sm:p-8">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
        <AlertTriangle className="h-8 w-8 text-destructive" aria-hidden="true" />
      </div>
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="text-xl outline-none">Le traitement n'a pas abouti</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">{error}</p>
      </div>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn btn-md btn-primary">
            Modifier et réessayer
          </button>
        )}
        <button type="button" onClick={onReset} className={`btn btn-md ${onRetry ? 'btn-outline' : 'btn-primary'}`}>
          Recommencer à zéro
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Vos fichiers n'ont pas quitté votre appareil.</p>
    </div>
  );
}

function ProgressPanel({ progress, status, onCancel }: Pick<ProcessingViewProps, 'progress' | 'status' | 'onCancel'>) {
  const percent = Math.max(0, Math.min(100, Math.round(progress)));
  // Les lecteurs d'écran n'annoncent que les changements d'étape et les
  // quarts d'avancement, pas chaque pour cent.
  const quarter = Math.floor(percent / 25) * 25;
  const step = status || 'Traitement en cours…';

  return (
    <div className="fade-up space-y-6 rounded-2xl border border-border bg-card p-6 text-center sm:p-8">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-trust-blue/10">
        <Loader2 className="h-8 w-8 animate-spin text-trust-blue motion-reduce:animate-none" aria-hidden="true" />
      </div>
      <div className="mx-auto max-w-md space-y-3">
        <h2 className="text-xl">Traitement en cours</h2>
        <div
          role="progressbar"
          aria-label="Avancement du traitement"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent} % — ${step}`}
          className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="flex justify-between gap-4 text-sm text-muted-foreground">
          <span className="min-w-0 truncate text-left">{step}</span>
          <span className="shrink-0 font-semibold tabular-nums text-foreground">{percent} %</span>
        </div>
        <p className="sr-only" role="status" aria-live="polite">{`${step} ${quarter} %`}</p>
      </div>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
        Traitement {LIEU_TRAITEMENT} : aucun fichier n'est téléversé.
      </p>
      {onCancel && (
        <div className="space-y-2">
          <button type="button" onClick={onCancel} className="btn btn-md btn-outline">
            Abandonner et revenir au formulaire
          </button>
          <p className="mx-auto max-w-sm text-xs text-muted-foreground">
            Le calcul déjà lancé ne peut pas être arrêté net : il se terminera en arrière-plan et son résultat sera ignoré.
          </p>
        </div>
      )}
    </div>
  );
}

function ResultPanel({ result, onReset, inputFiles, toolId }: Pick<ProcessingViewProps, 'onReset' | 'inputFiles' | 'toolId'> & { result: ProcessedResult }) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const [names, setNames] = useState<string[]>(() => result.files.map((file) => file.filename));
  const [zipState, setZipState] = useState<'idle' | 'working' | 'error'>('idle');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const summary = useMemo(
    () =>
      summarizeSizeChange(
        inputFiles ?? [],
        result.files.map((file) => ({ name: file.filename, size: file.blob.size })),
      ),
    [inputFiles, result],
  );

  const rename = useCallback((index: number, name: string) => {
    setNames((current) => current.map((value, i) => (i === index ? name : value)));
  }, []);

  const getFiles = useCallback(
    () => result.files.map((file, index) => new File([file.blob], names[index] ?? file.filename, { type: file.blob.type })),
    [result, names],
  );

  const downloadZip = async () => {
    setZipState('working');
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const entryNames = uniqueNames(names);
      result.files.forEach((file, index) => zip.file(entryNames[index], file.blob));
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, 'docusur_resultats.zip');
      if (alive.current) setZipState('idle');
    } catch {
      if (alive.current) setZipState('error');
    }
  };

  const count = result.files.length;
  // Une image en entrée, une image en sortie : comparaison avant / après.
  const source = inputFiles?.length === 1 && inputFiles[0] instanceof Blob ? inputFiles[0] : undefined;
  const output = count === 1 ? result.files[0].blob : undefined;
  const compare = isComparableImage(source) && isComparableImage(output) ? { before: source, after: output } : null;
  const message = result.message && !result.message.startsWith('__') ? result.message : null;

  return (
    <div className="fade-up space-y-6 rounded-2xl border border-emerald/30 bg-card p-5 sm:p-8">
      <div className="space-y-2 text-center">
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald/10">
          <CheckCircle2 className="h-8 w-8 text-emerald" aria-hidden="true" />
          {/* Un seul halo, joué une fois ; absent si l'utilisateur réduit les animations. */}
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-emerald/40 motion-safe:animate-[ping_0.9s_ease-out_1_forwards] motion-reduce:hidden"
          />
        </div>
        <h2 ref={headingRef} tabIndex={-1} className="text-xl outline-none">Traitement terminé</h2>
        {message && <p className="mx-auto max-w-xl whitespace-pre-line text-sm text-muted-foreground">{message}</p>}
        {summary && (
          <p className="inline-flex flex-wrap items-center justify-center gap-x-2 rounded-full bg-secondary px-4 py-1.5 text-sm font-semibold text-foreground">
            <span className="sr-only">Taille avant et après : </span>
            {summary.label}
          </p>
        )}
        {count === 0 && !message && <p className="text-sm text-muted-foreground">L'outil n'a produit aucun fichier.</p>}
      </div>

      {compare && <ImageCompare before={compare.before} after={compare.after} />}

      {count > 0 && (
        <ul className="space-y-2" aria-label={count > 1 ? `${count} fichiers obtenus` : 'Fichier obtenu'}>
          {result.files.map((file, index) => (
            <ResultFileRow
              key={`${file.filename}-${index}`}
              file={file}
              name={names[index] ?? file.filename}
              onRename={(name) => rename(index, name)}
            />
          ))}
        </ul>
      )}

      {count > 1 && (
        <div className="space-y-2">
          <button type="button" onClick={downloadZip} disabled={zipState === 'working'} className="btn btn-md btn-soft w-full">
            {zipState === 'working' ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <FileArchive className="h-4 w-4" aria-hidden="true" />
            )}
            Tout télécharger (ZIP) — {count} fichiers, {formatFileSize(result.files.reduce((sum, file) => sum + file.blob.size, 0))}
          </button>
          {zipState === 'error' && (
            <p role="alert" className="text-center text-sm text-destructive">
              L'archive ZIP n'a pas pu être créée (mémoire insuffisante ?). Téléchargez les fichiers un par un.
            </p>
          )}
        </div>
      )}

      {count > 0 && <ContinueWith names={names} getFiles={getFiles} currentToolId={toolId} />}

      <button type="button" onClick={onReset} className="btn btn-md btn-outline w-full">
        Traiter d'autres fichiers
      </button>
    </div>
  );
}

/** Les trois états d'un traitement : en cours, échec, résultat. */
export const ProcessingView = ({ progress, status, result, error, onReset, onRetry, onCancel, inputFiles, toolId }: ProcessingViewProps) => {
  useWindowProgress(!error && !result, Boolean(error || result), progress);
  if (error) return <ErrorPanel error={error} onReset={onReset} onRetry={onRetry} />;
  if (!result) return <ProgressPanel progress={progress} status={status} onCancel={onCancel} />;
  return <ResultPanel result={result} onReset={onReset} inputFiles={inputFiles} toolId={toolId} />;
};
