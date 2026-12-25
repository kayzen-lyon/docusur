// Moteur d'exécution d'une recette : enchaîne les traitements d'outils sur des
// fichiers, entièrement dans le navigateur (ni réseau, ni stockage).

import { estNatif } from '@/lib/moteur/registre';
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
  /** Fichiers traités en même temps (mode « séparément »). */
  concurrency?: number;
}

/**
 * Le moteur natif donne un processus à chaque traitement : plusieurs fichiers
 * avancent ensemble. L'OCR occupe déjà tous les cœurs avec un seul fichier.
 */
const FICHIERS_EN_PARALLELE = 4;
/** Le rendu en images demande jusqu'à 1 Go par fichier. */
const RENDUS_EN_PARALLELE = 2;
const defaultConcurrency = (recipe: Recipe): number => {
  const outils = recipe.steps.map((s) => s.toolId);
  if (!outils.every(estNatif) || outils.includes('ocr')) return 1;
  return outils.some((id) => id === 'pdf-jpg' || id === 'compresser') ? RENDUS_EN_PARALLELE : FICHIERS_EN_PARALLELE;
};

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
  const { onProgress, signal, registry = processors, concurrency = defaultConcurrency(recipe) } = options;
  const cancelled: RunReport = { outcomes: [], cancelled: true };

  const units: { source: string; files: File[] }[] =
    mode === 'together'
      ? [{ source: 'lot', files }]
      : files.map((f) => ({ source: f.name, files: [f] }));
  const stepCount = recipe.steps.length;
  const total = units.length * stepCount;
  let lastPercent = 0;

  // Étapes faites par fichier : plusieurs fichiers peuvent avancer ensemble.
  const advanced = units.map(() => 0);

  const emit = (unit: number, step: number, fraction: number) => {
    if (!onProgress) return;
    advanced[unit] = step + fraction;
    const done = advanced.reduce((sum, n) => sum + n, 0);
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

  /** Traite un fichier ; `false` si l'exécution a été annulée. */
  const runUnit = async (u: number): Promise<boolean> => {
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
        if (signal?.aborted) return false;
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
          if (signal?.aborted) return false;
          const result = await fn(
            batches[b],
            (p) => emit(u, s, (b + Math.min(Math.max(p, 0), 100) / 100) / batches.length),
            stepOptions,
            signal,
          );
          produced.push(...result.files);
          const message = result.message?.trim();
          if (message && !message.startsWith('__') && !stepNotes.includes(message)) stepNotes.push(message);
        }
        if (signal?.aborted) return false;
        if (produced.length === 0) {
          throw new StepError(`L'étape ${s + 1} (${name}) n'a produit aucun fichier.`);
        }
        outputs = produced;
        notes.push(...stepNotes.map((m) => `Étape ${s + 1} (${name}) : ${m}`));
        current = produced.map(toFile);
      } catch (error) {
        if (signal?.aborted) return false;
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
      outcomes[u] = { source: unit.source, failure };
    } else {
      outcomes[u] = { source: unit.source, files: renameUnique(outputs), notes };
    }
    return true;
  };

  let next = 0;
  const worker = async () => {
    while (next < units.length && (await runUnit(next++)));
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, units.length)) }, worker));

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
