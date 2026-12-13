// Moteur d'exécution d'une recette : enchaîne les traitements d'outils sur des
// fichiers, entièrement dans le navigateur (ni réseau, ni stockage).

import { processors } from '@/lib/pdf/processors';
import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ProcessedFile, ProcessorFn } from '@/lib/pdf/types';
import { tools } from '@/constants/tools';
import { uniqueNames } from '@/lib/ux/filename';
import type { Recipe, RunMode, Secrets } from './types';

export interface RunProgress {
  fileIndex: number;
  fileCount: number;
  stepIndex: number;
  stepCount: number;
  percent: number;
  status: string;
}

export interface StepFailure {
  /** Index 0-based de l'étape en échec. */
  stepIndex: number;
  toolId: string;
  message: string;
}

export type FileOutcome =
  | { source: string; files: ProcessedFile[]; notes: string[] }
  | { source: string; failure: StepFailure };

export interface RunReport {
  outcomes: FileOutcome[];
  cancelled: boolean;
}

export interface RunOptions {
  onProgress?: (p: RunProgress) => void;
  signal?: AbortSignal;
  registry?: Record<string, ProcessorFn>;
}

class StepError extends Error {}

const toolName = (toolId: string) => tools.find((t) => t.id === toolId)?.name ?? toolId;

const toFile = (f: ProcessedFile) => new File([f.blob], f.filename, { type: f.blob.type });

/** Applique `uniqueNames` aux fichiers d'un résultat, dans l'ordre. */
function renameUnique(files: ProcessedFile[]): ProcessedFile[] {
  const names = uniqueNames(files.map((f) => f.filename));
  return files.map((f, i) => (names[i] === f.filename ? f : { ...f, filename: names[i] }));
}

export async function runRecipe(
  recipe: Recipe,
  files: File[],
  mode: RunMode,
  secrets: Secrets,
  options: RunOptions = {},
): Promise<RunReport> {
  const { onProgress, signal, registry = processors } = options;
  const cancelled: RunReport = { outcomes: [], cancelled: true };

  const units: { source: string; files: File[] }[] =
    mode === 'together'
      ? [{ source: 'lot', files }]
      : files.map((f) => ({ source: f.name, files: [f] }));
  const stepCount = recipe.steps.length;
  const total = units.length * stepCount;
  let lastPercent = 0;

  const emit = (unit: number, step: number, fraction: number) => {
    if (!onProgress) return;
    const done = unit * stepCount + step + fraction;
    const percent = Math.max(lastPercent, Math.min(100, Math.floor((done / total) * 100)));
    lastPercent = percent;
    onProgress({
      fileIndex: unit,
      fileCount: units.length,
      stepIndex: step,
      stepCount,
      percent,
      status: `Fichier ${unit + 1}/${units.length} · Étape ${step + 1}/${stepCount} · ${toolName(recipe.steps[step].toolId)}`,
    });
  };

  const outcomes: FileOutcome[] = [];

  for (let u = 0; u < units.length; u++) {
    const unit = units[u];
    let current = unit.files;
    let outputs: ProcessedFile[] = [];
    const notes: string[] = [];
    let failure: StepFailure | null = null;

    for (let s = 0; s < stepCount && !failure; s++) {
      const step = recipe.steps[s];
      const name = toolName(step.toolId);
      const config = toolConfigs[step.toolId];
      const fn = registry[step.toolId];
      const stepOptions = { ...step.options, ...(secrets[s] ?? {}) };
      emit(u, s, 0);

      try {
        if (signal?.aborted) return cancelled;
        if (!fn) throw new StepError(`L'outil « ${name} » est indisponible.`);
        const multiple = config?.multiple ?? false;
        const batches = multiple ? [current] : current.map((f) => [f]);

        if (multiple) {
          const min = config?.minFiles ?? 1;
          const max = config?.maxFiles;
          if (current.length < min || (max !== undefined && current.length > max)) {
            const expected = max !== undefined ? `entre ${min} et ${max}` : `au moins ${min}`;
            throw new StepError(
              `${name} attend ${expected} fichier${(max ?? min) > 1 ? 's' : ''} (reçu : ${current.length}).`,
            );
          }
        }

        const produced: ProcessedFile[] = [];
        const stepNotes: string[] = [];
        for (let b = 0; b < batches.length; b++) {
          if (signal?.aborted) return cancelled;
          const result = await fn(
            batches[b],
            (p) => emit(u, s, (b + Math.min(Math.max(p, 0), 100) / 100) / batches.length),
            stepOptions,
          );
          produced.push(...result.files);
          const message = result.message?.trim();
          if (message && !message.startsWith('__') && !stepNotes.includes(message)) stepNotes.push(message);
        }
        if (signal?.aborted) return cancelled;
        if (produced.length === 0) {
          throw new StepError(`L'étape ${s + 1} (${name}) n'a produit aucun fichier.`);
        }
        outputs = produced;
        notes.push(...stepNotes.map((m) => `Étape ${s + 1} (${name}) : ${m}`));
        current = produced.map(toFile);
      } catch (error) {
        if (signal?.aborted) return cancelled;
        failure = {
          stepIndex: s,
          toolId: step.toolId,
          message: error instanceof Error ? error.message : String(error),
        };
      }
      emit(u, s, 1);
    }

    if (failure) {
      // Les étapes restantes comptent comme faites pour garder une progression monotone.
      emit(u, stepCount - 1, 1);
      outcomes.push({ source: unit.source, failure });
    } else {
      outcomes.push({ source: unit.source, files: renameUnique(outputs), notes });
    }
  }

  if (signal?.aborted) return cancelled;

  // Unicité globale : l'archive ZIP ne doit rien écraser.
  const all = outcomes.flatMap((o) => ('files' in o ? o.files : []));
  const names = uniqueNames(all.map((f) => f.filename));
  let i = 0;
  const final = outcomes.map((o): FileOutcome =>
    'files' in o
      ? { source: o.source, files: o.files.map((f) => ({ ...f, filename: names[i++] })), notes: o.notes }
      : o,
  );

  if (onProgress && lastPercent < 100 && units.length > 0 && stepCount > 0) {
    lastPercent = 100;
    onProgress({
      fileIndex: units.length - 1, fileCount: units.length,
      stepIndex: stepCount - 1, stepCount, percent: 100,
      status: `Fichier ${units.length}/${units.length} · Étape ${stepCount}/${stepCount} · ${toolName(recipe.steps[stepCount - 1].toolId)}`,
    });
  }
  return { outcomes: final, cancelled: false };
}
