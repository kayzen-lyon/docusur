// Mémorisation des derniers réglages d'un outil.
//
// Règle de confidentialité : seuls les réglages « neutres » sont conservés,
// c'est-à-dire les listes de choix, cases à cocher, couleurs, curseurs et
// valeurs numériques. Les mots de
// passe, les signatures et tout texte saisi (nom du signataire, termes à
// caviarder, contenu d'un QR code…) ne sont jamais écrits dans le navigateur.

import type { ToolOption } from '@/lib/pdf/types';

export type OptionValues = Record<string, string | number>;

const PERSISTABLE_TYPES: ReadonlySet<ToolOption['type']> = new Set(['select', 'number', 'range', 'checkbox', 'color']);
const CHECKBOX_VALUES = ['oui', 'non'];
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const KEY_PREFIX = 'docusur:options:';

export function isPersistableOption(option: Pick<ToolOption, 'type'>): boolean {
  return PERSISTABLE_TYPES.has(option.type);
}

/** Valeurs par défaut déclarées par la configuration de l'outil. */
export function defaultOptionValues(definitions: readonly ToolOption[] | undefined): OptionValues {
  const values: OptionValues = {};
  for (const option of definitions ?? []) {
    if (option.defaultValue !== undefined) values[option.key] = option.defaultValue;
  }
  return values;
}

/**
 * Une option conditionnelle (`showIf`) n'est affichée que si l'option qui la
 * commande a l'une des valeurs attendues — même règle que ToolOptions.
 */
export function isOptionVisible(option: ToolOption, definitions: readonly ToolOption[], values: OptionValues): boolean {
  if (!option.showIf) return true;
  const controller = definitions.find((candidate) => candidate.key === option.showIf?.key);
  const controllerValue = String(values[option.showIf.key] ?? controller?.defaultValue ?? '');
  return option.showIf.equals.includes(controllerValue);
}

/** Ne garde que ce qui peut être enregistré sans risque. */
export function pickPersistableOptions(definitions: readonly ToolOption[] | undefined, values: OptionValues): OptionValues {
  const kept: OptionValues = {};
  for (const option of definitions ?? []) {
    if (!isPersistableOption(option)) continue;
    const value = values[option.key];
    if (value !== undefined && value !== '') kept[option.key] = value;
  }
  return kept;
}

/**
 * Valide des réglages relus depuis le stockage : une valeur qui n'existe plus
 * dans la configuration (choix retiré, nombre hors bornes) est ignorée.
 */
export function sanitizeSavedOptions(definitions: readonly ToolOption[] | undefined, saved: unknown): OptionValues {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  const record = saved as Record<string, unknown>;
  const clean: OptionValues = {};
  for (const option of definitions ?? []) {
    if (!isPersistableOption(option)) continue;
    const value = record[option.key];
    if (option.type === 'select') {
      if (typeof value === 'string' && option.choices?.some((choice) => choice.value === value)) clean[option.key] = value;
    } else if (option.type === 'checkbox') {
      if (typeof value === 'string' && CHECKBOX_VALUES.includes(value)) clean[option.key] = value;
    } else if (option.type === 'color') {
      if (typeof value === 'string' && COLOR_PATTERN.test(value)) clean[option.key] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      if (option.min !== undefined && value < option.min) continue;
      if (option.max !== undefined && value > option.max) continue;
      clean[option.key] = value;
    }
  }
  return clean;
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Réglages mémorisés pour cet outil, déjà validés ; objet vide s'il n'y en a pas. */
export function loadSavedOptions(toolId: string, definitions: readonly ToolOption[] | undefined): OptionValues {
  try {
    const raw = storage()?.getItem(KEY_PREFIX + toolId);
    return raw ? sanitizeSavedOptions(definitions, JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveOptions(toolId: string, definitions: readonly ToolOption[] | undefined, values: OptionValues) {
  const kept = pickPersistableOptions(definitions, values);
  try {
    if (Object.keys(kept).length === 0) storage()?.removeItem(KEY_PREFIX + toolId);
    else storage()?.setItem(KEY_PREFIX + toolId, JSON.stringify(kept));
  } catch {
    // Stockage indisponible : les réglages ne seront simplement pas retenus.
  }
}

export function clearSavedOptions(toolId: string) {
  try {
    storage()?.removeItem(KEY_PREFIX + toolId);
  } catch {
    // Rien à effacer.
  }
}

/** Valeurs de départ du formulaire : défauts, recouverts par les réglages mémorisés. */
export function initialOptionValues(toolId: string, definitions: readonly ToolOption[] | undefined): OptionValues {
  return { ...defaultOptionValues(definitions), ...loadSavedOptions(toolId, definitions) };
}
