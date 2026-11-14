// Favoris et outils récemment utilisés.
//
// Seuls des identifiants d'outils (« fusionner », « compresser »…) sont
// enregistrés dans le localStorage du navigateur : jamais un nom de fichier,
// jamais un contenu. Sans stockage disponible (navigation privée stricte),
// les préférences valent pour la session en cours.

export const FAVORITES_KEY = 'docusur:favoris';
export const RECENTS_KEY = 'docusur:recents';
export const MAX_RECENTS = 8;
const MAX_FAVORITES = 100;

// ───────────────────────── Fonctions pures ─────────────────────────

/** Lit une liste d'identifiants enregistrée ; tout ce qui est invalide est écarté. */
export function parseIdList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 80);
    return Array.from(new Set(ids)).slice(0, MAX_FAVORITES);
  } catch {
    return [];
  }
}

/** Ajoute l'identifiant s'il est absent, le retire sinon. Ne modifie pas la liste reçue. */
export function toggleId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

/** Place l'identifiant en tête, sans doublon, en gardant au plus `max` entrées. */
export function pushRecentId(list: readonly string[], id: string, max = MAX_RECENTS): string[] {
  return [id, ...list.filter((item) => item !== id)].slice(0, max);
}

// ───────────────────────── Magasin ─────────────────────────

type Listener = () => void;

interface PrefsState {
  favorites: string[];
  recents: string[];
}

const listeners = new Set<Listener>();
let state: PrefsState | null = null;

function read(key: string): string[] {
  try {
    return parseIdList(window.localStorage.getItem(key));
  } catch {
    return [];
  }
}

function write(key: string, list: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Stockage refusé ou plein : la préférence reste valable pour la session.
  }
}

function current(): PrefsState {
  if (!state) state = { favorites: read(FAVORITES_KEY), recents: read(RECENTS_KEY) };
  return state;
}

function update(next: PrefsState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== FAVORITES_KEY && event.key !== RECENTS_KEY) return;
  update({ favorites: read(FAVORITES_KEY), recents: read(RECENTS_KEY) });
}

/** Abonnement (compatible `useSyncExternalStore`). Suit aussi les autres onglets. */
export function subscribeToolPrefs(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export function getFavorites(): string[] {
  return current().favorites;
}

export function getRecents(): string[] {
  return current().recents;
}

export function toggleFavorite(id: string): boolean {
  const favorites = toggleId(current().favorites, id);
  write(FAVORITES_KEY, favorites);
  update({ ...current(), favorites });
  return favorites.includes(id);
}

export function recordToolUse(id: string) {
  const recents = pushRecentId(current().recents, id);
  write(RECENTS_KEY, recents);
  update({ ...current(), recents });
}

export function clearRecents() {
  write(RECENTS_KEY, []);
  update({ ...current(), recents: [] });
}

/** Oublie l'état en mémoire (tests). */
export function resetToolPrefsCache() {
  state = null;
}
