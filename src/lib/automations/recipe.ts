// Création et validation d'une recette : quelles étapes peuvent s'enchaîner,
// quels réglages sont enregistrables et lesquels seront demandés au lancement.

import type { Tool } from '@/constants/tools';
import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ToolOption } from '@/lib/pdf/types';
import { acceptedExtensions, isAcceptedName } from '@/lib/ux/file-intake';
import { isOptionVisible, type OptionValues } from '@/lib/ux/option-persistence';
import { isAutomatable, isSensitiveOption, outputExtension, toolsAccepting } from './catalog';
import type { Recipe, RecipeIssue } from './types';

export function createRecipe(name: string, input: string, now: number = Date.now()): Recipe {
  return { id: crypto.randomUUID(), name, input, steps: [], createdAt: now, lastUsedAt: now };
}

/** Extension qui entre dans l'étape : le départ pour la première, sinon la sortie de la précédente. */
export function stepInputExtension(recipe: Recipe, stepIndex: number): string | null {
  if (stepIndex <= 0) return recipe.input;
  const previous = recipe.steps[stepIndex - 1];
  return previous ? outputExtension(previous.toolId, previous.options) : null;
}

/** Outils proposés pour cette étape ; aucun si le format entrant est inconnu. */
export function stepCandidates(recipe: Recipe, stepIndex: number): Tool[] {
  const extension = stepInputExtension(recipe, stepIndex);
  return extension === null ? [] : toolsAccepting(extension);
}

export function validateRecipe(recipe: Recipe): RecipeIssue[] {
  if (recipe.steps.length === 0) return [{ stepIndex: -1, message: 'Ajoutez au moins une étape.' }];

  const issues: RecipeIssue[] = [];
  recipe.steps.forEach((step, index) => {
    const config = toolConfigs[step.toolId];
    if (!config || !isAutomatable(step.toolId)) {
      issues.push({ stepIndex: index, message: "Cet outil n'est pas utilisable dans une recette." });
      return;
    }

    const incoming = stepInputExtension(recipe, index);
    if (incoming === null) {
      issues.push({ stepIndex: index, message: "L'étape précédente ne produit pas de fichier réutilisable." });
    } else if (!isAcceptedName(`fichier${incoming}`, acceptedExtensions(config.accept))) {
      issues.push({ stepIndex: index, message: `Cet outil n'accepte pas les fichiers ${incoming}.` });
    }

    const definitions = config.options ?? [];
    for (const option of definitions) {
      if (!option.required || isSensitiveOption(option) || !isOptionVisible(option, definitions, step.options)) continue;
      if (String(step.options[option.key] ?? '').trim() === '') {
        issues.push({ stepIndex: index, message: `Renseignez « ${option.label} ».` });
      }
    }
  });
  return issues;
}

/** Réglages enregistrables : sans valeur sensible ni clé inconnue de l'outil. */
export function storableOptions(toolId: string, options: OptionValues): OptionValues {
  const kept: OptionValues = {};
  for (const option of toolConfigs[toolId]?.options ?? []) {
    if (isSensitiveOption(option) || !(option.key in options)) continue;
    kept[option.key] = options[option.key];
  }
  return kept;
}

/** Champs à demander au lancement, dans l'ordre des étapes, en ne gardant que les visibles. */
export function sensitiveFields(recipe: Recipe): { stepIndex: number; option: ToolOption }[] {
  const fields: { stepIndex: number; option: ToolOption }[] = [];
  recipe.steps.forEach((step, stepIndex) => {
    const definitions = toolConfigs[step.toolId]?.options ?? [];
    for (const option of definitions) {
      if (isSensitiveOption(option) && isOptionVisible(option, definitions, step.options)) {
        fields.push({ stepIndex, option });
      }
    }
  });
  return fields;
}
