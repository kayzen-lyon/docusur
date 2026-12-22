import { useCallback, useEffect, useRef, useState } from 'react';
import { STORAGE_KEY, describeMerge, loadRecipes, mergeRecipes, parseRecipesFile, saveRecipes } from '@/lib/automations/storage';
import type { Recipe } from '@/lib/automations/types';

export const READ_ONLY_MESSAGE =
  "Vos automatisations enregistrées n'ont pas pu être lues : rien ne sera modifié pour ne pas les écraser.";

const SAVE_FAILED = "Impossible d'enregistrer vos automatisations : le stockage de ce navigateur est plein ou bloqué.";

export interface UseRecipes {
  recipes: Recipe[];
  /** Avertissement de lecture, ou échec du dernier enregistrement. */
  warning: string | null;
  /** Vrai quand le stockage était illisible : toute écriture est refusée jusqu'à `reset`. */
  readOnly: boolean;
  /** Chaque écriture renvoie un message d'erreur, ou `null` si elle a réussi. */
  save(recipe: Recipe): string | null;
  remove(id: string): string | null;
  markUsed(id: string): string | null;
  /**
   * Importe le texte d'un fichier : une recette exportée seule, ou la
   * sauvegarde de toutes les recettes d'un autre appareil. Rien n'est écrasé.
   */
  importText(text: string): { error: string } | { message: string };
  /** Efface les données illisibles et lève la lecture seule. */
  reset(): void;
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

  const readOnly = loadWarning !== null;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  const commit = useCallback((next: Recipe[]): string | null => {
    if (readOnlyRef.current) return READ_ONLY_MESSAGE;
    try {
      saveRecipes(next);
    } catch {
      setSaveError(SAVE_FAILED);
      return SAVE_FAILED;
    }
    setSaveError(null);
    setRecipes(next);
    return null;
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      setSaveError(SAVE_FAILED);
      return;
    }
    setSaveError(null);
    setRecipes([]);
    setLoadWarning(null);
  }, []);

  const save = useCallback(
    (recipe: Recipe) => {
      const list = current.current;
      const exists = list.some((r) => r.id === recipe.id);
      return commit(exists ? list.map((r) => (r.id === recipe.id ? recipe : r)) : [...list, recipe]);
    },
    [commit],
  );

  const remove = useCallback((id: string) => commit(current.current.filter((r) => r.id !== id)), [commit]);

  const markUsed = useCallback(
    (id: string) => commit(current.current.map((r) => (r.id === id ? { ...r, lastUsedAt: Date.now() } : r))),
    [commit],
  );

  const importText = useCallback(
    (text: string): { error: string } | { message: string } => {
      const parsed = parseRecipesFile(text);
      if ('error' in parsed) return parsed;
      const { recipes: merged, report } = mergeRecipes(current.current, parsed.recipes);
      const error = commit(merged);
      return error ? { error } : { message: describeMerge(report) };
    },
    [commit],
  );

  return { recipes, warning: saveError ?? loadWarning, readOnly, save, remove, markUsed, importText, reset };
}
