// Modèles proposés : trois recettes prêtes à utiliser ou à copier.

import type { Recipe } from './types';

export interface RecipeTemplate {
  id: string;
  name: string;
  description: string;
  recipe: Omit<Recipe, 'id' | 'createdAt' | 'lastUsedAt'>;
}

export const TEMPLATES: RecipeTemplate[] = [
  {
    id: 'preparer-envoi',
    name: 'Préparer pour envoi',
    description: 'Allège le PDF, efface ses métadonnées, puis le protège par un mot de passe.',
    recipe: {
      name: 'Préparer pour envoi',
      input: '.pdf',
      steps: [
        { toolId: 'compresser', options: {} },
        { toolId: 'purge-adn', options: {} },
        { toolId: 'proteger', options: {} },
      ],
    },
  },
  {
    id: 'dossier-numerote',
    name: 'Dossier numéroté',
    description: 'Réunit plusieurs PDF en un seul, numérote les pages et ajoute un filigrane.',
    recipe: {
      name: 'Dossier numéroté',
      input: '.pdf',
      steps: [
        { toolId: 'fusionner', options: {} },
        { toolId: 'numeros', options: {} },
        { toolId: 'filigrane', options: { text: 'CONFIDENTIEL' } },
      ],
    },
  },
  {
    id: 'anonymiser-document',
    name: 'Anonymiser un document',
    description: 'Masque courriels, téléphones et IBAN, puis efface les métadonnées du PDF.',
    recipe: {
      name: 'Anonymiser un document',
      input: '.pdf',
      steps: [
        { toolId: 'anonymiser-rgpd', options: {} },
        { toolId: 'purge-adn', options: {} },
      ],
    },
  },
];
