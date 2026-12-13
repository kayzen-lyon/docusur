import { useCallback, useEffect, useRef, useState } from 'react';
import { STORAGE_KEY, loadRecipes, parseRecipeFile, saveRecipes } from '@/lib/automations/storage';
import type { Recipe } from '@/lib/automations/types';

const SAVE_FAILED = "Impossible d'enregistrer vos automatisations : le stockage de ce navigateur est plein ou bloqué.";

export interface UseRecipes {
  recipes: Recipe[];
  /** Avertissement de lecture, ou échec du dernier enregistrement. */
  warning: string | null;
  save(recipe: Recipe): void;
  remove(id: string): void;
  markUsed(id: string): void;
  /** Importe le texte d'un fichier ; renvoie un message d'erreur, ou `null` si tout va bien. */
  importText(text: string): string | null;
}

/** Recettes enregistrées, tenues à jour entre onglets (événement `storage`). */
export function useRecipes(): UseRecipes {
  const [initial] = useState(loadRecipes);
  const [recipes, setRecipes] = useState<Recipe[]>(initial.recipes);
  const [loadWarning, setLoadWarning] = useState<string | null>(initial.warning);
  const [saveError, setSaveError] = useState<string | null>(null);
  const current = useRef(recipes);
  current.current = recipes;

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== STORAGE_KEY) return;
      const next = loadRecipes();
      setRecipes(next.recipes);
      setLoadWarning(next.warning);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const commit = useCallback((next: Recipe[]): boolean => {
    try {
      saveRecipes(next);
    } catch {
      setSaveError(SAVE_FAILED);
      return false;
    }
    setSaveError(null);
    setLoadWarning(null);
    setRecipes(next);
    return true;
  }, []);

  const save = useCallback(
    (recipe: Recipe) => {
      const list = current.current;
      const exists = list.some((r) => r.id === recipe.id);
      commit(exists ? list.map((r) => (r.id === recipe.id ? recipe : r)) : [...list, recipe]);
    },
    [commit],
  );

  const remove = useCallback((id: string) => commit(current.current.filter((r) => r.id !== id)), [commit]);

  const markUsed = useCallback(
    (id: string) => commit(current.current.map((r) => (r.id === id ? { ...r, lastUsedAt: Date.now() } : r))),
    [commit],
  );

  const importText = useCallback(
    (text: string): string | null => {
      const parsed = parseRecipeFile(text);
      if ('error' in parsed) return parsed.error;
      return commit([...current.current, parsed.recipe]) ? null : SAVE_FAILED;
    },
    [commit],
  );

  return { recipes, warning: saveError ?? loadWarning, save, remove, markUsed, importText };
}
