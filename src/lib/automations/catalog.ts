// Catalogue des outils utilisables dans une recette : lesquels, ce qu'ils
// acceptent, ce qu'ils produisent, et quels réglages ne doivent jamais être
// enregistrés.

import { tools, type Tool } from '@/constants/tools';
import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ToolOption } from '@/lib/pdf/types';
import { acceptedExtensions, isAcceptedName } from '@/lib/ux/file-intake';
import type { OptionValues } from '@/lib/ux/option-persistence';

/** Outils exclus d'office : fichier supplémentaire d'un autre type (une seule entrée par étape). */
const EXCLUDED = new Set(['filigrane-image']);

/** Jamais écrit dans une recette ni dans un export : toujours demandé au lancement. */
export function isSensitiveOption(option: ToolOption): boolean {
  return option.type === 'password' || option.type === 'signature' || option.sensitive === true;
}

/**
 * Vrai si l'outil peut être une étape : il reçoit des fichiers, n'a pas de flux
 * interactif (éditeur, scanner), pas de signature dessinée, et un seul type d'entrée.
 */
export function isAutomatable(toolId: string): boolean {
  const config = toolConfigs[toolId];
  if (!config || !config.available || config.noInput || EXCLUDED.has(toolId)) return false;
  return !(config.options ?? []).some((option) => option.type === 'signature');
}

/** Extension (avec le point) des fichiers produits, ou null si l'outil ne la déclare pas. */
export function outputExtension(toolId: string, options: OptionValues): string | null {
  const produces = toolConfigs[toolId]?.produces;
  if (!produces) return null;
  return typeof produces === 'function' ? produces(options) : produces;
}

const automatableTools = (): Tool[] => tools.filter((tool) => isAutomatable(tool.id));

/** Extensions de départ possibles, `.pdf` d'abord puis ordre alphabétique. */
export function startingExtensions(): string[] {
  const all = new Set<string>();
  for (const tool of automatableTools()) {
    for (const extension of acceptedExtensions(toolConfigs[tool.id].accept)) all.add(extension);
  }
  return [...all].sort((a, b) => (a === '.pdf' ? -1 : b === '.pdf' ? 1 : a.localeCompare(b)));
}

/** Outils automatisables qui acceptent cette extension (l'empreinte accepte tout), dans l'ordre du catalogue. */
export function toolsAccepting(extension: string): Tool[] {
  return automatableTools().filter((tool) =>
    isAcceptedName(`fichier${extension}`, acceptedExtensions(toolConfigs[tool.id].accept)),
  );
}
