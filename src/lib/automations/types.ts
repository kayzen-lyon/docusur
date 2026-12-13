// Modèle d'une recette d'automatisation : une extension de départ et des étapes d'outils.

import type { OptionValues } from '@/lib/ux/option-persistence';

export interface RecipeStep {
  toolId: string;
  options: OptionValues;
}

export interface Recipe {
  id: string;
  name: string;
  /** Extension de départ, ex. '.pdf'. */
  input: string;
  steps: RecipeStep[];
  /** Millisecondes depuis l'époque. */
  createdAt: number;
  /** Millisecondes depuis l'époque ; égal à `createdAt` à la création. */
  lastUsedAt: number;
}

export type RunMode = 'separate' | 'together';

/** Index d'étape → valeurs sensibles saisies au lancement (jamais enregistrées). */
export type Secrets = Record<number, OptionValues>;

export interface RecipeIssue {
  /** -1 quand le problème concerne la recette entière. */
  stepIndex: number;
  message: string;
}
