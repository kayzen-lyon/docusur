import { beforeEach, describe, expect, it } from 'vitest';
import { createRecipe } from './recipe';
import { STORAGE_KEY, exportRecipe, loadRecipes, parseRecipeFile, saveRecipes } from './storage';
import type { Recipe } from './types';

function recipeOf(name: string, steps: Recipe['steps']): Recipe {
  return { ...createRecipe(name, '.pdf', 1000), steps };
}

beforeEach(() => localStorage.clear());

describe('saveRecipes / loadRecipes', () => {
  it('conserve nom, étapes et options neutres, et retire le mot de passe', () => {
    const recipe = recipeOf('Protéger', [
      { toolId: 'compresser', options: { level: 'leger' } },
      { toolId: 'proteger', options: { password: 'secret', inconnue: 1 } },
    ]);
    saveRecipes([recipe]);
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain('secret');

    const { recipes, warning } = loadRecipes();
    expect(warning).toBeNull();
    expect(recipes).toHaveLength(1);
    expect(recipes[0].name).toBe('Protéger');
    expect(recipes[0].steps.map((s) => s.toolId)).toEqual(['compresser', 'proteger']);
    expect(recipes[0].steps[0].options).toEqual({ level: 'leger' });
    expect(recipes[0].steps[1].options).toEqual({});
  });

  it('renvoie une liste vide sans avertissement quand rien n\'est stocké', () => {
    expect(loadRecipes()).toEqual({ recipes: [], warning: null });
  });

  it('JSON illisible : liste vide, avertissement, valeur intacte', () => {
    localStorage.setItem(STORAGE_KEY, '{pas du json');
    const { recipes, warning } = loadRecipes();
    expect(recipes).toEqual([]);
    expect(warning).not.toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{pas du json');
  });

  it('version 2 : liste vide, avertissement « version plus récente », valeur intacte', () => {
    const raw = JSON.stringify({ version: 2, recipes: [] });
    localStorage.setItem(STORAGE_KEY, raw);
    const { recipes, warning } = loadRecipes();
    expect(recipes).toEqual([]);
    expect(warning).toContain('créées avec une version plus récente');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });
});

describe('exportRecipe', () => {
  it('nomme le fichier en minuscules sans accents, avec des tirets', () => {
    const { filename, blob } = exportRecipe(recipeOf('Préparer pour envoi', []));
    expect(filename).toBe('preparer-pour-envoi.docusur.json');
    expect(blob.type).toContain('json');
  });

  it('utilise « automatisation » quand le nom ne donne rien', () => {
    expect(exportRecipe(recipeOf('???', [])).filename).toBe('automatisation.docusur.json');
  });
});

describe('parseRecipeFile', () => {
  async function exported(recipe: Recipe): Promise<string> {
    return exportRecipe(recipe).blob.text();
  }

  it('importe avec un nouvel id, createdAt = now et lastUsedAt = 0', async () => {
    const original = recipeOf('Compresser', [{ toolId: 'compresser', options: {} }]);
    const result = parseRecipeFile(await exported(original), 5000);
    expect('recipe' in result).toBe(true);
    if ('recipe' in result) {
      expect(result.recipe.id).not.toBe(original.id);
      expect(result.recipe).toMatchObject({ name: 'Compresser', createdAt: 5000, lastUsedAt: 0 });
    }
  });

  it('retire un mot de passe ajouté à la main (Review Focus 2)', async () => {
    const withSecret = JSON.stringify({
      version: 1,
      recipes: [{ ...recipeOf('P', []), steps: [{ toolId: 'proteger', options: { password: 'secret' } }] }],
    });
    const result = parseRecipeFile(withSecret);
    if (!('recipe' in result)) throw new Error(result.error);
    expect(JSON.stringify(result.recipe)).not.toContain('secret');
  });

  it('refuse un outil inconnu en nommant son identifiant', () => {
    const text = JSON.stringify({
      version: 1,
      recipes: [{ ...recipeOf('X', []), steps: [{ toolId: 'outil-fantome', options: {} }] }],
    });
    const result = parseRecipeFile(text);
    expect('error' in result && result.error).toContain('outil-fantome');
  });

  it('refuse un texte qui n\'est pas du JSON', () => {
    expect('error' in parseRecipeFile('pas du json')).toBe(true);
  });

  it('refuse une autre version ou une forme invalide', () => {
    expect('error' in parseRecipeFile(JSON.stringify({ version: 2, recipes: [] }))).toBe(true);
    expect('error' in parseRecipeFile(JSON.stringify({ version: 1, recipes: [] }))).toBe(true);
  });

  const importing = (steps: unknown[]) =>
    parseRecipeFile(JSON.stringify({ version: 1, recipes: [{ ...recipeOf('X', []), steps }] }));

  it("refuse un outil connu mais non automatisable (signature, scanner, éditeur…)", () => {
    for (const toolId of ['signature-manuscrite', 'scanner-camera', 'editeur-pdf', 'filigrane-image', 'qr-code']) {
      const result = importing([{ toolId, options: {} }]);
      expect('error' in result && result.error).toContain(toolId);
    }
  });

  it('ne garde que les réglages valides (choix, bornes, types)', () => {
    const result = importing([
      { toolId: 'compresser', options: { level: 'inexistant' } },
      { toolId: 'filigrane', options: { text: 'DRAFT', repeat: 'mosaique', opacity: 500, angle: { x: 1 }, rotation: true } },
      { toolId: 'filigrane', options: { text: 42, opacity: 40 } },
    ]);
    if (!('recipe' in result)) throw new Error(result.error);
    const [a, b, c] = result.recipe.steps;
    expect(a.options).toEqual({});
    expect(b.options).toEqual({ text: 'DRAFT', repeat: 'mosaique' });
    expect(c.options).toEqual({ opacity: 40 });
  });
});
