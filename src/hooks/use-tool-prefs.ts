import { useSyncExternalStore } from "react";
import { getFavorites, getRecents, subscribeToolPrefs } from "@/lib/ux/tool-prefs";

/** Identifiants des outils favoris, tenus à jour entre composants et entre onglets. */
export function useFavorites(): string[] {
  return useSyncExternalStore(subscribeToolPrefs, getFavorites, getFavorites);
}

/** Identifiants des outils récemment utilisés, du plus récent au plus ancien. */
export function useRecents(): string[] {
  return useSyncExternalStore(subscribeToolPrefs, getRecents, getRecents);
}
