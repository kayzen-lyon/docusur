// Stockage local des recettes, export et import. Aucune valeur sensible n'est
// jamais écrite : chaque étape passe par `storableOptions`.

import { toolConfigs } from '@/lib/pdf/tool-config';
import { isAutomatable } from './catalog';
import { sanitizeStepOptions, storableOptions } from './recipe';
import type { Recipe, RecipeStep } from './types';

export const STORAGE_KEY = 'docusur:automatisations';
export const FORMAT_VERSION = 1;

const WARNING_UNREADABLE = "Vos automatisations enregistrées sont illisibles : elles n'ont pas été chargées.";
const WARNING_NEWER = 'Vos automatisations ont été créées avec une version plus récente de DocuSûr : elles ne sont pas affichées.';

type Parsed = { recipes: Recipe[] } | { error: 'unreadable' | 'newer' | 'unknown-tool' | 'not-automatable'; toolId?: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStep(value: unknown): RecipeStep | { unknownTool: string } | { notAutomatable: string } | null {
  if (!isRecord(value) || typeof value.toolId !== 'string') return null;
  if (!toolConfigs[value.toolId]) return { unknownTool: value.toolId };
  if (!isAutomatable(value.toolId)) return { notAutomatable: value.toolId };
  return { toolId: value.toolId, options: sanitizeStepOptions(value.toolId, value.options) };
}

type BadTool = { unknownTool: string } | { notAutomatable: string };

function parseRecipe(value: unknown): Recipe | BadTool | null {
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.input !== 'string' || !Array.isArray(value.steps)) {
    return null;
  }
  const steps: RecipeStep[] = [];
  for (const raw of value.steps) {
    const step = parseStep(raw);
    if (step === null) return null;
    if ('unknownTool' in step || 'notAutomatable' in step) return step;
    steps.push(step);
  }
  const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    id: typeof value.id === 'string' && value.id ? value.id : crypto.randomUUID(),
    name: value.name,
    input: value.input,
    steps,
    createdAt: number(value.createdAt),
    lastUsedAt: number(value.lastUsedAt),
  };
}

function parseDocument(text: string): Parsed {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'unreadable' };
  }
  if (!isRecord(data) || !Array.isArray(data.recipes)) return { error: 'unreadable' };
  if (typeof data.version === 'number' && data.version > FORMAT_VERSION) return { error: 'newer' };
  if (data.version !== FORMAT_VERSION) return { error: 'unreadable' };

  const recipes: Recipe[] = [];
  for (const raw of data.recipes) {
    const recipe = parseRecipe(raw);
    if (recipe === null) return { error: 'unreadable' };
    if ('unknownTool' in recipe) return { error: 'unknown-tool', toolId: recipe.unknownTool };
    if ('notAutomatable' in recipe) return { error: 'not-automatable', toolId: recipe.notAutomatable };
    recipes.push(recipe);
  }
  return { recipes };
}

/** Lit les recettes ; ne modifie jamais le stockage, même s'il est corrompu. */
export function loadRecipes(): { recipes: Recipe[]; warning: string | null } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { recipes: [], warning: WARNING_UNREADABLE };
  }
  if (raw === null) return { recipes: [], warning: null };

  const parsed = parseDocument(raw);
  if ('recipes' in parsed) return { recipes: parsed.recipes, warning: null };
  return { recipes: [], warning: parsed.error === 'newer' ? WARNING_NEWER : WARNING_UNREADABLE };
}

function serialize(recipes: Recipe[]): string {
  const cleaned = recipes.map((recipe) => ({
    ...recipe,
    steps: recipe.steps.map((step) => ({ toolId: step.toolId, options: storableOptions(step.toolId, step.options) })),
  }));
  return JSON.stringify({ version: FORMAT_VERSION, recipes: cleaned }, null, 2);
}

export function saveRecipes(recipes: Recipe[]): void {
  localStorage.setItem(STORAGE_KEY, serialize(recipes));
}

function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'automatisation';
}

export function exportRecipe(recipe: Recipe): { blob: Blob; filename: string } {
  return {
    blob: new Blob([serialize([recipe])], { type: 'application/json' }),
    filename: `${slugify(recipe.name)}.docusur.json`,
  };
}

/** Importe une recette : nouvel id, jamais utilisée. Une recette incomplète reste importable. */
export function parseRecipeFile(text: string, now: number = Date.now()): { recipe: Recipe } | { error: string } {
  const parsed = parseDocument(text);
  if ('error' in parsed) {
    if (parsed.error === 'unknown-tool') return { error: `Cette recette utilise un outil inconnu : « ${parsed.toolId} ».` };
    if (parsed.error === 'not-automatable') return { error: `Cette recette utilise un outil qui ne peut pas être automatisé : « ${parsed.toolId} ».` };
    if (parsed.error === 'newer') return { error: 'Ce fichier a été créé avec une version plus récente de DocuSûr.' };
    return { error: "Ce fichier n'est pas une recette DocuSûr valide." };
  }
  const [first] = parsed.recipes;
  if (!first) return { error: "Ce fichier ne contient aucune recette." };
  return { recipe: { ...first, id: crypto.randomUUID(), createdAt: now, lastUsedAt: 0 } };
}

// ---------------------------------------------------------------------------
// Sauvegarde complète : toutes les recettes, avec leur historique (création,
// dernière utilisation), dans un fichier à importer sur un autre appareil.
// Aucun serveur : le fichier passe par le disque, une clé USB, un courriel…
// ---------------------------------------------------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0');

export function exportAllRecipes(recipes: Recipe[], now: Date = new Date()): { blob: Blob; filename: string } {
  const date = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  return {
    blob: new Blob([serialize(recipes)], { type: 'application/json' }),
    filename: `docusur-automatisations-${date}.json`,
  };
}

/** Lit un fichier d'une ou plusieurs recettes, identifiants et dates conservés. */
export function parseRecipesFile(text: string): { recipes: Recipe[] } | { error: string } {
  const parsed = parseDocument(text);
  if ('error' in parsed) {
    if (parsed.error === 'unknown-tool') return { error: `Ce fichier utilise un outil inconnu : « ${parsed.toolId} ». Rien n'a été importé.` };
    if (parsed.error === 'not-automatable') return { error: `Ce fichier utilise un outil qui ne peut pas être automatisé : « ${parsed.toolId} ». Rien n'a été importé.` };
    if (parsed.error === 'newer') return { error: 'Ce fichier a été créé avec une version plus récente de DocuSûr.' };
    return { error: "Ce fichier n'est pas un fichier d'automatisations DocuSûr valide." };
  }
  if (!parsed.recipes.length) return { error: 'Ce fichier ne contient aucune automatisation.' };
  return { recipes: parsed.recipes };
}

export interface MergeReport {
  /** Nouvelles recettes ajoutées. */
  added: number;
  /** Déjà présentes à l'identique (seul l'historique d'utilisation est mis à jour). */
  unchanged: number;
  /** Même identifiant mais contenu différent : ajoutées en copie, rien n'est écrasé. */
  copies: number;
}

const contentKey = (r: Recipe) => JSON.stringify([r.name, r.input, r.steps.map((s) => [s.toolId, storableOptions(s.toolId, s.options)])]);

/**
 * Fusionne des recettes importées avec celles de l'appareil, sans jamais rien
 * écraser ni perdre : une recette identique n'est pas dupliquée (sa date de
 * dernière utilisation devient la plus récente des deux), une recette de même
 * identifiant mais modifiée est ajoutée en copie.
 */
export function mergeRecipes(existing: Recipe[], incoming: Recipe[]): { recipes: Recipe[]; report: MergeReport } {
  const result = existing.map((r) => ({ ...r }));
  const report: MergeReport = { added: 0, unchanged: 0, copies: 0 };
  for (const recipe of incoming) {
    const key = contentKey(recipe);
    const same = result.find((r) => contentKey(r) === key);
    if (same) {
      same.lastUsedAt = Math.max(same.lastUsedAt, recipe.lastUsedAt);
      same.createdAt = Math.min(same.createdAt || recipe.createdAt, recipe.createdAt || same.createdAt);
      report.unchanged++;
      continue;
    }
    if (result.some((r) => r.id === recipe.id)) {
      result.push({ ...recipe, id: crypto.randomUUID(), name: `${recipe.name} (importée)` });
      report.copies++;
      continue;
    }
    result.push({ ...recipe });
    report.added++;
  }
  return { recipes: result, report };
}

/** Phrase de compte rendu d'un import. */
export function describeMerge(report: MergeReport): string {
  const parts: string[] = [];
  if (report.added) parts.push(report.added === 1 ? '1 automatisation importée' : `${report.added} automatisations importées`);
  if (report.copies) parts.push(report.copies === 1
    ? "1 ajoutée en copie (elle diffère de celle de même origine sur cet appareil)"
    : `${report.copies} ajoutées en copie (elles diffèrent de celles de même origine sur cet appareil)`);
  if (report.unchanged) parts.push(report.unchanged === 1 ? '1 déjà présente' : `${report.unchanged} déjà présentes`);
  return parts.length ? `${parts.join(', ')}.` : 'Rien à importer.';
}
