// Plafonds de l'offre gratuite pour les automatisations : une seule recette
// utilisable, quelques fichiers par lancement. Fonctions pures ; les chiffres
// viennent de plans.ts.

import { tools } from '@/constants/tools';
import { planBlockFor, isFreePlan, type PlanBlock, type PlanState } from '@/lib/premium/limits';
import { AUTOMATION_LIMITS } from '@/lib/premium/plans';
import type { Recipe } from './types';

type SizedFile = { name: string; size: number };

/**
 * Recettes verrouillées : hors offre gratuite, aucune ; sinon toutes sauf la
 * plus récemment utilisée (égalité départagée par la création la plus récente).
 */
export function lockedRecipeIds(recipes: Recipe[], state: PlanState): Set<string> {
  if (!isFreePlan(state) || recipes.length === 0) return new Set();
  const keep = recipes.reduce((best, r) =>
    r.lastUsedAt > best.lastUsedAt || (r.lastUsedAt === best.lastUsedAt && r.createdAt > best.createdAt) ? r : best,
  );
  return new Set(recipes.filter((r) => r.id !== keep.id).map((r) => r.id));
}

/** Blocage à l'enregistrement d'une nouvelle recette, ou `null`. */
export function canCreateRecipe(recipes: Recipe[], state: PlanState): PlanBlock | null {
  if (!isFreePlan(state)) return null;
  const max = AUTOMATION_LIMITS.free.maxRecipes;
  if (recipes.length < max) return null;
  return {
    kind: 'automation-limit',
    title: "Plafond de l'offre gratuite atteint",
    message: `L'offre gratuite permet d'enregistrer ${max} automatisation${max > 1 ? 's' : ''}. Supprimez-la ou passez à Premium pour en enregistrer davantage.`,
  };
}

/** Plafond qui empêche de lancer la recette sur ces fichiers, ou `null`. */
export function recipeRunBlock(
  recipe: Recipe,
  files: readonly SizedFile[],
  state: PlanState,
  locked: Set<string>,
): PlanBlock | null {
  if (locked.has(recipe.id)) {
    return {
      kind: 'automation-locked',
      title: 'Automatisation réservée à Premium',
      message: "Avec l'offre gratuite, seule votre automatisation la plus récemment utilisée peut être lancée ou modifiée. Les autres restent disponibles à l'export.",
    };
  }

  if (isFreePlan(state)) {
    const max = AUTOMATION_LIMITS.free.maxFilesPerRun;
    if (files.length > max) {
      return {
        kind: 'file-count',
        title: "Plafond de l'offre gratuite atteint",
        message: `L'offre gratuite accepte jusqu'à ${max} fichiers par lancement d'automatisation : vous en avez ajouté ${files.length}. Retirez-en ${files.length - max}, ou passez à Premium pour lever ce plafond.`,
      };
    }
  }

  for (const step of recipe.steps) {
    const name = tools.find((t) => t.id === step.toolId)?.name;
    const block = planBlockFor(step.toolId, files, state, name);
    if (block) return block;
  }
  return null;
}
