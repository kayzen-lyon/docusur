import { describe, expect, it } from 'vitest';
import { toolConfigs } from '@/lib/pdf/tool-config';
import {
  createRecipe,
  sensitiveFields,
  stepCandidates,
  stepInputExtension,
  storableOptions,
  validateRecipe,
} from './recipe';
import { PRODUCES } from './catalog';
import type { Recipe } from './types';

function recipeOf(input: string, steps: Recipe['steps']): Recipe {
  return { ...createRecipe('Test', input, 1000), steps };
}

describe('createRecipe', () => {
  it('crée une recette vide avec un identifiant et des dates égales', () => {
    const recipe = createRecipe('Ma recette', '.pdf', 42);
    expect(recipe).toMatchObject({ name: 'Ma recette', input: '.pdf', steps: [], createdAt: 42, lastUsedAt: 42 });
    expect(recipe.id).toBeTruthy();
    expect(createRecipe('Autre', '.pdf').id).not.toBe(recipe.id);
  });
});

describe('validateRecipe', () => {
  it('refuse une recette sans étape', () => {
    expect(validateRecipe(recipeOf('.pdf', []))).toEqual([{ stepIndex: -1, message: 'Ajoutez au moins une étape.' }]);
  });

  it('accepte pdf → compresser → pdf-jpg', () => {
    const recipe = recipeOf('.pdf', [
      { toolId: 'compresser', options: {} },
      { toolId: 'pdf-jpg', options: {} },
    ]);
    expect(validateRecipe(recipe)).toEqual([]);
  });

  it('refuse compresser après pdf-jpg (format .jpg refusé)', () => {
    const recipe = recipeOf('.pdf', [
      { toolId: 'pdf-jpg', options: {} },
      { toolId: 'compresser', options: {} },
    ]);
    const issues = validateRecipe(recipe);
    expect(issues).toHaveLength(1);
    expect(issues[0].stepIndex).toBe(1);
  });

  it('signale un outil inconnu ou non automatisable à son index', () => {
    const recipe = recipeOf('.pdf', [
      { toolId: 'compresser', options: {} },
      { toolId: 'editeur-pdf', options: {} },
      { toolId: 'outil-inexistant', options: {} },
    ]);
    const indexes = validateRecipe(recipe).map((issue) => issue.stepIndex);
    expect(indexes).toContain(1);
    expect(indexes).toContain(2);
  });

  it("signale l'étape qui suit un outil sans `produces`", () => {
    const withoutProduces = Object.keys(toolConfigs).find(
      (id) => toolConfigs[id].available && !toolConfigs[id].noInput && !PRODUCES[id]
        && toolConfigs[id].accept === '.pdf',
    );
    expect(withoutProduces).toBeDefined();
    const recipe = recipeOf('.pdf', [
      { toolId: withoutProduces!, options: {} },
      { toolId: 'compresser', options: {} },
    ]);
    expect(validateRecipe(recipe).some((issue) => issue.stepIndex === 1)).toBe(true);
  });

  it('exige une option requise non sensible', () => {
    const missing = recipeOf('.pdf', [{ toolId: 'extraire-pages', options: { pages: '  ' } }]);
    expect(validateRecipe(missing).map((issue) => issue.stepIndex)).toEqual([0]);
    const absent = recipeOf('.pdf', [{ toolId: 'extraire-pages', options: {} }]);
    expect(validateRecipe(absent).map((issue) => issue.stepIndex)).toEqual([0]);
    const filled = recipeOf('.pdf', [{ toolId: 'extraire-pages', options: { pages: '1-3' } }]);
    expect(validateRecipe(filled)).toEqual([]);
  });

  it('ne signale pas une option requise sensible manquante (demandée au lancement)', () => {
    expect(validateRecipe(recipeOf('.pdf', [{ toolId: 'proteger', options: {} }]))).toEqual([]);
  });
});

describe('stepInputExtension / stepCandidates', () => {
  const steps = [
    { toolId: 'compresser', options: {} },
    { toolId: 'pdf-jpg', options: { format: 'jpg' } },
    { toolId: 'compresser', options: {} },
  ];

  it("renvoie l'extension de départ pour l'étape 0 puis la sortie de l'étape précédente", () => {
    const recipe = recipeOf('.pdf', steps);
    expect(stepInputExtension(recipe, 0)).toBe('.pdf');
    expect(stepInputExtension(recipe, 1)).toBe('.pdf');
    expect(stepInputExtension(recipe, 2)).toBe('.jpg');
  });

  it("suit le réglage `format` de pdf-jpg", () => {
    const recipe = recipeOf('.pdf', steps);
    const png = { ...recipe, steps: recipe.steps.map((s, i) => (i === 1 ? { ...s, options: { format: 'png' } } : s)) };
    expect(stepInputExtension(png, 2)).toBe('.png');
  });

  it('renvoie null quand elle est inconnue, et aucun candidat', () => {
    const recipe = recipeOf('.pdf', [{ toolId: 'outil-inexistant', options: {} }, { toolId: 'compresser', options: {} }]);
    expect(stepInputExtension(recipe, 1)).toBeNull();
    expect(stepCandidates(recipe, 1)).toEqual([]);
  });

  it('liste les outils qui acceptent l\'extension entrante', () => {
    const recipe = recipeOf('.pdf', steps);
    const ids = stepCandidates(recipe, 2).map((tool) => tool.id);
    expect(ids).not.toContain('compresser');
    expect(stepCandidates(recipe, 0).map((tool) => tool.id)).toContain('compresser');
  });
});

describe('storableOptions', () => {
  it('retire les options sensibles et les clés inconnues', () => {
    const stored = storableOptions('proteger', { password: 'x', ownerPassword: 'y', allowPrint: 'non', inconnue: 'z' });
    expect(stored).not.toHaveProperty('password');
    expect(stored).not.toHaveProperty('ownerPassword');
    expect(stored).not.toHaveProperty('inconnue');
    expect(stored).toHaveProperty('allowPrint', 'non');
  });

  it('retire les options marquées sensibles', () => {
    expect(storableOptions('censurer', { searchText: 'secret' })).toEqual({});
  });
});

describe('sensitiveFields', () => {
  it('liste censurer puis proteger dans l\'ordre des étapes', () => {
    const recipe = recipeOf('.pdf', [
      { toolId: 'censurer', options: {} },
      { toolId: 'proteger', options: {} },
    ]);
    const fields = sensitiveFields(recipe).map((field) => [field.stepIndex, field.option.key]);
    expect(fields[0]).toEqual([0, 'searchText']);
    expect(fields[1]).toEqual([1, 'password']);
  });
});
