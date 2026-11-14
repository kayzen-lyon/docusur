import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LICENCE_STORAGE_KEY } from './contract';
import { readStoredLicence, writeStoredLicence } from './licence';
import {
  activatePremium,
  getPremiumSnapshot,
  removePremiumLicence,
  resetPremiumStore,
  subscribePremium,
} from './store';
import { installMemoryStorage } from '@/lib/ux/test-fixtures';
import { entitlement, generateTestKeys, jsonResponse, signEntitlement, type TestKeys } from './test-helpers';

const KEY = 'DS1.abc.def';
const now = () => Math.floor(Date.now() / 1000);

let keys: TestKeys;

beforeAll(async () => {
  keys = await generateTestKeys();
});

let storage: Storage;

beforeEach(() => {
  storage = installMemoryStorage();
  resetPremiumStore();
});

afterEach(() => {
  resetPremiumStore();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function enablePremium() {
  vi.stubEnv('VITE_PREMIUM_ENABLED', 'true');
  vi.stubEnv('VITE_LICENCE_PUBLIC_KEY', keys.publicKey);
}

/** S'abonne et attend que la vérification initiale soit terminée. */
async function settle(listener = vi.fn()) {
  const unsubscribe = subscribePremium(listener);
  await vi.waitFor(() => expect(getPremiumSnapshot().loading).toBe(false));
  return { listener, unsubscribe };
}

describe('drapeau absent', () => {
  it("rend un état figé, sans lire le stockage ni appeler le réseau", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    window.localStorage.setItem(LICENCE_STORAGE_KEY, JSON.stringify({ licenceKey: KEY, token: 'DE1.a.b' }));
    const getItem = vi.spyOn(storage, 'getItem');

    const listener = vi.fn();
    const unsubscribe = subscribePremium(listener);
    const snapshot = getPremiumSnapshot();
    await Promise.resolve();

    expect(snapshot).toEqual({ enabled: false, premium: false, plan: null, expiresAt: null, loading: false, licenceKey: null });
    expect(getPremiumSnapshot()).toBe(snapshot);
    expect(getItem).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});

describe('drapeau activé', () => {
  it('sans licence : offre gratuite, après une courte vérification', async () => {
    enablePremium();
    expect(getPremiumSnapshot()).toMatchObject({ enabled: true, loading: true, premium: false });
    const { listener } = await settle();
    expect(getPremiumSnapshot()).toEqual({ enabled: true, premium: false, plan: null, expiresAt: null, loading: false, licenceKey: null });
    expect(listener).toHaveBeenCalled();
  });

  it('reconnaît une licence valide sans appel réseau quand le jeton est récent', async () => {
    enablePremium();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const payload = entitlement(now(), { plan: 'yearly' });
    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, payload) });

    await settle();
    expect(getPremiumSnapshot()).toEqual({
      enabled: true, premium: true, plan: 'yearly', expiresAt: payload.exp * 1000, loading: false, licenceKey: KEY,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('retire la licence quand le renouvellement répond « inactive »', async () => {
    enablePremium();
    const fetchSpy = vi.fn(async () => jsonResponse(403, { error: 'Abonnement résilié.', code: 'inactive' }));
    vi.stubGlobal('fetch', fetchSpy);
    const old = entitlement(now() - 2 * 24 * 3600, { exp: now() + 3600 });
    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, old) });

    subscribePremium(vi.fn());
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(getPremiumSnapshot()).toMatchObject({ premium: false, licenceKey: null, loading: false }));
    expect(readStoredLicence()).toBeNull();
  });

  it('garde Premium quand le renouvellement échoue pour une raison passagère', async () => {
    enablePremium();
    const fetchSpy = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', fetchSpy);
    const old = entitlement(now() - 2 * 24 * 3600, { exp: now() + 3600 });
    const stored = { licenceKey: KEY, token: await signEntitlement(keys, old) };
    writeStoredLicence(stored);

    await settle();
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(getPremiumSnapshot()).toMatchObject({ premium: true, licenceKey: KEY });
    expect(readStoredLicence()).toEqual(stored);
  });

  it('remplace un jeton expiré quand le serveur confirme que l\'abonnement est actif', async () => {
    enablePremium();
    const fresh = await signEntitlement(keys, entitlement(now()));
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { licenceKey: KEY, token: fresh })));
    const expired = entitlement(now() - 20 * 24 * 3600, { exp: now() - 60 });
    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, expired) });

    subscribePremium(vi.fn());
    await vi.waitFor(() => expect(getPremiumSnapshot()).toMatchObject({ premium: true, loading: false }));
    expect(readStoredLicence()).toEqual({ licenceKey: KEY, token: fresh });
  });

  it('active puis retire une licence, en prévenant les abonnés', async () => {
    enablePremium();
    const token = await signEntitlement(keys, entitlement(now()));
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { licenceKey: KEY, token })));
    const { listener } = await settle();
    listener.mockClear();

    const result = await activatePremium({ licenceKey: KEY });
    expect(result.ok).toBe(true);
    expect(getPremiumSnapshot()).toMatchObject({ premium: true, plan: 'monthly', licenceKey: KEY });
    expect(listener).toHaveBeenCalled();

    await removePremiumLicence();
    expect(getPremiumSnapshot()).toMatchObject({ premium: false, licenceKey: null });
    expect(window.localStorage.getItem(LICENCE_STORAGE_KEY)).toBeNull();
  });

  it("suit une licence ajoutée dans un autre onglet", async () => {
    enablePremium();
    vi.stubGlobal('fetch', vi.fn());
    await settle();
    expect(getPremiumSnapshot().premium).toBe(false);

    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, entitlement(now())) });
    window.dispatchEvent(new StorageEvent('storage', { key: LICENCE_STORAGE_KEY }));
    await vi.waitFor(() => expect(getPremiumSnapshot().premium).toBe(true));
  });
});
