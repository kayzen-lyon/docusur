// Admission des fichiers dans un outil : contrôle du type, plafond de
// nombre, et recherche des outils capables de reprendre un résultat.

import type { ToolConfig } from '@/lib/pdf/types';
import { TECHNICAL_LIMITS } from '@/lib/limits';

export const DEFAULT_MAX_FILES = 50;

type IntakeConfig = Pick<ToolConfig, 'accept' | 'multiple' | 'maxFiles'>;

/** Extensions autorisées, en minuscules : « .pdf,.PNG » → [".pdf", ".png"]. */
export function acceptedExtensions(accept: string): string[] {
  return accept
    .split(',')
    .map((ext) => ext.trim().toLowerCase())
    .filter((ext) => ext.startsWith('.'));
}

/** Une liste vide signifie « tous les types » (outil d'empreinte, par exemple). */
export function isAcceptedName(name: string, extensions: readonly string[]): boolean {
  if (extensions.length === 0) return true;
  const lower = name.toLowerCase();
  return extensions.some((ext) => lower.endsWith(ext));
}

/** « .pdf,.jpg » → « PDF, JPG » ; chaîne vide → « tous les types de fichiers ». */
export function formatAcceptList(accept: string): string {
  const extensions = acceptedExtensions(accept);
  if (extensions.length === 0) return 'tous les types de fichiers';
  return extensions.map((ext) => ext.slice(1).toUpperCase()).join(', ');
}

/**
 * Nombre de fichiers que l'outil accepte, borné par la limite technique
 * commune.
 */
export function maxFilesOf(config: IntakeConfig): number {
  if (!config.multiple) return 1;
  return Math.min(config.maxFiles || DEFAULT_MAX_FILES, TECHNICAL_LIMITS.maxFilesPerTask);
}

export interface IntakeResult<T> {
  /** Nouvelle liste complète. */
  files: T[];
  /** Fichiers réellement ajoutés par cet apport. */
  added: T[];
  /** Noms refusés parce que leur type n'est pas accepté. */
  rejected: string[];
  /** Nombre de fichiers valides laissés de côté faute de place. */
  overflow: number;
  /** Vrai si l'apport a remplacé le fichier précédent (outil à fichier unique). */
  replaced: boolean;
}

/**
 * Fusionne un apport (dépôt, sélection, collage) dans la liste courante.
 * Le glisser-déposer et le collage contournent l'attribut `accept` de
 * l'input : le type est donc revérifié ici dans tous les cas.
 */
export function intakeFiles<T extends { name: string }>(
  config: IntakeConfig,
  current: readonly T[],
  incoming: readonly T[],
): IntakeResult<T> {
  const extensions = acceptedExtensions(config.accept);
  const accepted = incoming.filter((file) => isAcceptedName(file.name, extensions));
  const rejected = incoming.filter((file) => !isAcceptedName(file.name, extensions)).map((file) => file.name);

  if (accepted.length === 0) {
    return { files: [...current], added: [], rejected, overflow: 0, replaced: false };
  }
  if (!config.multiple) {
    return {
      files: [accepted[0]],
      added: [accepted[0]],
      rejected,
      overflow: accepted.length - 1,
      replaced: current.length > 0,
    };
  }
  const room = Math.max(0, maxFilesOf(config) - current.length);
  const added = accepted.slice(0, room);
  return {
    files: [...current, ...added],
    added,
    rejected,
    overflow: accepted.length - added.length,
    replaced: false,
  };
}

/** Déplace un élément dans une copie de la liste ; index hors bornes = liste inchangée. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

/** Outils proposés en premier pour poursuivre le travail sur un résultat. */
const FOLLOW_UP_PRIORITY = [
  'compresser', 'proteger', 'fusionner', 'numeros', 'filigrane', 'pdf-jpg',
  'jpg-pdf', 'image-compresser', 'image-convertir', 'ocr',
];

/** Outils proposés en premier pour un fichier déposé dans le catalogue. */
const START_PRIORITY = [
  'editeur-pdf', 'compresser', 'pdf-word', 'fusionner', 'signer', 'proteger', 'ocr',
  'jpg-pdf', 'image-compresser', 'image-convertir', 'word-pdf', 'excel-pdf', 'ppt-pdf',
];

/** Vrai si l'outil accepte tous ces fichiers, par leur type et par leur nombre. */
function acceptsAll(files: readonly { name: string }[], config: ToolConfig | undefined): config is ToolConfig {
  if (!config || !config.available || files.length > maxFilesOf(config)) return false;
  const extensions = acceptedExtensions(config.accept);
  // Un outil qui accepte « tout » (empreinte) n'est pas une suggestion utile par défaut.
  return extensions.length > 0 && files.every((file) => isAcceptedName(file.name, extensions));
}

/** Tri stable : outils prioritaires d'abord, puis l'ordre du catalogue. */
function rankTools<T extends { id: string }>(tools: readonly T[], priority: readonly string[]): T[] {
  const rank = (id: string) => {
    const position = priority.indexOf(id);
    return position === -1 ? priority.length : position;
  };
  return [...tools].sort((a, b) => rank(a.id) - rank(b.id));
}

/** Outils qui peuvent ouvrir les fichiers déposés dans le catalogue, éditeurs compris. */
export function toolsForFiles<T extends { id: string }>(
  files: readonly { name: string }[],
  tools: readonly T[],
  configs: Record<string, ToolConfig | undefined>,
): T[] {
  if (files.length === 0) return [];
  const matches = tools.filter((tool) => {
    const config = configs[tool.id];
    return acceptsAll(files, config) && (!config.noInput || config.opensFile === true);
  });
  return rankTools(matches, START_PRIORITY);
}

/**
 * Outils capables de recevoir ces fichiers tels quels : tous les fichiers
 * doivent être d'un type accepté, et leur nombre compatible avec l'outil.
 */
export function compatibleTools<T extends { id: string }>(
  files: readonly { name: string }[],
  tools: readonly T[],
  configs: Record<string, ToolConfig | undefined>,
  currentToolId?: string,
): T[] {
  if (files.length === 0) return [];
  const matches = tools.filter((tool) => {
    const config = configs[tool.id];
    return tool.id !== currentToolId && acceptsAll(files, config) && !config.noInput;
  });
  return rankTools(matches, FOLLOW_UP_PRIORITY);
}

// Clé React stable par fichier : deux fichiers identiques (même nom, même
// taille) déposés deux fois restent distincts, ce qu'une clé « nom-taille »
// ne permettrait pas.
const fileIds = new WeakMap<object, string>();
let nextFileId = 1;

export function fileKey(file: object): string {
  let id = fileIds.get(file);
  if (!id) {
    id = `f${nextFileId++}`;
    fileIds.set(file, id);
  }
  return id;
}
