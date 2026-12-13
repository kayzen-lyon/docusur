import { describe, expect, it } from 'vitest';
import { canCreateRecipe, lockedRecipeIds, recipeRunBlock } from './limits';
import { AUTOMATION_LIMITS, TECHNICAL_LIMITS } from '@/lib/premium/plans';
import type { Recipe } from './types';

const OFF = { enabled: false, premium: false };
const FREE = { enabled: true, premium: false };
const PREMIUM = { enabled: true, premium: true };

function recipe(id: string, createdAt: number, lastUsedAt: number, toolId = 'compresser'): Recipe {
  return { id, name: id, input: '.pdf', steps: [{ toolId, options: {} }], createdAt, lastUsedAt };
}

const files = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `f${i}.pdf`, size: 1000 }));

describe('plafonds des automatisations', () => {
  it('définit les chiffres dans plans.ts', () => {
    expect(AUTOMATION_LIMITS.free).toEqual({ maxRecipes: 1, maxFilesPerRun: 3 });
    expect(AUTOMATION_LIMITS.premium).toEqual({ maxRecipes: Infinity, maxFilesPerRun: TECHNICAL_LIMITS.maxFilesPerTask });
  });

  it('offre désactivée : rien de verrouillé, création et 10 fichiers permis', () => {
    const recipes = [1, 2, 3, 4, 5].map((n) => recipe(`r${n}`, n, n));
    expect(lockedRecipeIds(recipes, OFF).size).toBe(0);
    expect(canCreateRecipe(recipes, OFF)).toBeNull();
    expect(recipeRunBlock(recipes[0], files(10), OFF, new Set())).toBeNull();
  });

  it('gratuit avec 3 recettes : seule la plus récemment utilisée est déverrouillée', () => {
    const recipes = [recipe('a', 1, 10), recipe('b', 2, 30), recipe('c', 3, 20)];
    const locked = lockedRecipeIds(recipes, FREE);
    expect([...locked].sort()).toEqual(['a', 'c']);
    expect(canCreateRecipe(recipes, FREE)?.kind).toBe('automation-limit');
  });

  it('égalité de lastUsedAt : la plus récemment créée gagne', () => {
    const locked = lockedRecipeIds([recipe('a', 1, 5), recipe('b', 2, 5)], FREE);
    expect([...locked]).toEqual(['a']);
  });

  it('gratuit : une recette importée (lastUsedAt = 0) est verrouillée face à une utilisée, déverrouillée seule', () => {
    const used = recipe('used', 1, 50);
    const imported = recipe('imp', 100, 0);
    expect([...lockedRecipeIds([used, imported], FREE)]).toEqual(['imp']);
    expect(lockedRecipeIds([imported], FREE).size).toBe(0);
  });

  it('gratuit : aucune création bloquée sans recette, bloquée dès une', () => {
    expect(canCreateRecipe([], FREE)).toBeNull();
    expect(canCreateRecipe([recipe('a', 1, 1)], FREE)?.kind).toBe('automation-limit');
  });

  it('gratuit : recette verrouillée refusée en premier', () => {
    const r = recipe('a', 1, 1);
    const block = recipeRunBlock(r, files(10), FREE, new Set(['a']));
    expect(block?.kind).toBe('automation-locked');
    expect(block?.title).toBe('Automatisation réservée à Premium');
  });

  it('gratuit : 4 fichiers bloqués par le plafond d\'automatisation', () => {
    const r = recipe('a', 1, 1);
    const block = recipeRunBlock(r, files(4), FREE, new Set());
    expect(block?.kind).toBe('file-count');
    expect(block?.message).toContain('3 fichiers');
    expect(block?.message).toContain('automatisation');
    expect(recipeRunBlock(r, files(3), FREE, new Set())).toBeNull();
  });

  it('gratuit : une étape OCR est un outil Premium, avec son nom', () => {
    const r = recipe('a', 1, 1, 'ocr');
    const block = recipeRunBlock(r, files(1), FREE, new Set());
    expect(block?.kind).toBe('premium-tool');
    expect(block?.message).toContain('OCR PDF');
  });

  it('premium : rien de verrouillé, 4 fichiers acceptés', () => {
    const recipes = [recipe('a', 1, 1), recipe('b', 2, 2)];
    expect(lockedRecipeIds(recipes, PREMIUM).size).toBe(0);
    expect(canCreateRecipe(recipes, PREMIUM)).toBeNull();
    expect(recipeRunBlock(recipes[0], files(4), PREMIUM, new Set())).toBeNull();
    expect(recipeRunBlock(recipe('o', 1, 1, 'ocr'), files(4), PREMIUM, new Set())).toBeNull();
  });
});
