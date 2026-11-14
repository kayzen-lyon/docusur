import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FAVORITES_KEY, MAX_RECENTS, RECENTS_KEY, clearRecents, getFavorites, getRecents, parseIdList, pushRecentId,
  recordToolUse, resetToolPrefsCache, subscribeToolPrefs, toggleFavorite, toggleId,
} from './tool-prefs';
import { installMemoryStorage } from './test-fixtures';

beforeEach(() => {
  installMemoryStorage();
  resetToolPrefsCache();
});

describe('fonctions pures', () => {
  it('parseIdList écarte tout ce qui n’est pas une liste d’identifiants', () => {
    expect(parseIdList(null)).toEqual([]);
    expect(parseIdList('pas du json')).toEqual([]);
    expect(parseIdList('{"a":1}')).toEqual([]);
    expect(parseIdList('["fusionner", 3, "", null, "fusionner", "ocr"]')).toEqual(['fusionner', 'ocr']);
  });
  it('toggleId ajoute puis retire, sans modifier la liste reçue', () => {
    const list = ['a'];
    expect(toggleId(list, 'b')).toEqual(['a', 'b']);
    expect(toggleId(list, 'a')).toEqual([]);
    expect(list).toEqual(['a']);
  });
  it('pushRecentId place en tête, dédoublonne et plafonne', () => {
    expect(pushRecentId(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    const many = Array.from({ length: 20 }, (_, i) => `t${i}`);
    const result = pushRecentId(many, 'nouveau');
    expect(result).toHaveLength(MAX_RECENTS);
    expect(result[0]).toBe('nouveau');
  });
});

describe('magasin', () => {
  it('enregistre les favoris dans le localStorage et prévient les abonnés', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToolPrefs(listener);
    expect(toggleFavorite('fusionner')).toBe(true);
    expect(getFavorites()).toEqual(['fusionner']);
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_KEY) ?? '[]')).toEqual(['fusionner']);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(toggleFavorite('fusionner')).toBe(false);
    expect(getFavorites()).toEqual([]);
    unsubscribe();
    toggleFavorite('ocr');
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it('garde la même référence tant que rien ne change (useSyncExternalStore)', () => {
    toggleFavorite('ocr');
    expect(getFavorites()).toBe(getFavorites());
    expect(getRecents()).toBe(getRecents());
  });
  it('tient les récents à jour et sait les effacer', () => {
    recordToolUse('compresser');
    recordToolUse('fusionner');
    recordToolUse('compresser');
    expect(getRecents()).toEqual(['compresser', 'fusionner']);
    expect(JSON.parse(window.localStorage.getItem(RECENTS_KEY) ?? '[]')).toEqual(['compresser', 'fusionner']);
    clearRecents();
    expect(getRecents()).toEqual([]);
  });
  it('relit un état déjà présent et ignore un contenu corrompu', () => {
    window.localStorage.setItem(FAVORITES_KEY, '["signer"]');
    window.localStorage.setItem(RECENTS_KEY, '{corrompu');
    resetToolPrefsCache();
    expect(getFavorites()).toEqual(['signer']);
    expect(getRecents()).toEqual([]);
  });
  it('n’écrit que des identifiants d’outils', () => {
    toggleFavorite('proteger');
    recordToolUse('proteger');
    const storage = window.localStorage;
    const stored = Array.from({ length: storage.length }, (_, index) => storage.getItem(storage.key(index) ?? ''));
    expect(stored).toEqual(['["proteger"]', '["proteger"]']);
  });
});
