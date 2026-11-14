import { generateKeyPairSync, sign } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTITLEMENT_REFRESH_AFTER_SECONDS, LICENCE_KEY_PREFIX, LICENCE_STORAGE_KEY } from './contract';
import {
  activateLicence,
  base64UrlToBytes,
  clearStoredLicence,
  evaluateLicence,
  isCheckoutSessionId,
  looksLikeLicenceKey,
  normalizeLicenceKey,
  parseStoredLicence,
  readStoredLicence,
  refreshLicence,
  shouldRefresh,
  verifyEntitlement,
  writeStoredLicence,
} from './licence';
import { installMemoryStorage } from '@/lib/ux/test-fixtures';
import { entitlement, generateTestKeys, jsonResponse, signEntitlement, signToken, type TestKeys } from './test-helpers';

const NOW = 1_800_000_000;
const KEY = `${LICENCE_KEY_PREFIX}.abc.def`;

let keys: TestKeys;
let otherKeys: TestKeys;

beforeAll(async () => {
  keys = await generateTestKeys();
  otherKeys = await generateTestKeys();
});

beforeEach(() => {
  installMemoryStorage();
});

const verify = (token: string, publicKey = keys.publicKey) => verifyEntitlement(token, { publicKey, now: NOW });

describe('verifyEntitlement', () => {
  it('accepte un jeton authentique et rend son contenu', async () => {
    const token = await signEntitlement(keys, entitlement(NOW, { plan: 'yearly' }));
    const check = await verify(token);
    expect(check).toEqual({ ok: true, payload: entitlement(NOW, { plan: 'yearly' }) });
  });

  it('accepte un jeton signé comme le fait le serveur (node:crypto, signature IEEE P1363)', async () => {
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
    const body = Buffer.from(JSON.stringify(entitlement(NOW)), 'utf8').toString('base64url');
    const signature = sign('sha256', Buffer.from(body, 'utf8'), { key: pair.privateKey, dsaEncoding: 'ieee-p1363' });
    const token = `DE1.${body}.${signature.toString('base64url')}`;
    expect(await verify(token, publicKey)).toEqual({ ok: true, payload: entitlement(NOW) });
    expect(await verify(token)).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('refuse un jeton expiré, y compris à la seconde de fin', async () => {
    const past = await signEntitlement(keys, entitlement(NOW - 7200, { exp: NOW - 1 }));
    const edge = await signEntitlement(keys, entitlement(NOW - 7200, { exp: NOW }));
    expect(await verify(past)).toEqual({ ok: false, reason: 'expired' });
    expect(await verify(edge)).toEqual({ ok: false, reason: 'expired' });
  });

  it('refuse un jeton dont le contenu a été altéré', async () => {
    const token = await signEntitlement(keys, entitlement(NOW));
    const [prefix, , signature] = token.split('.');
    const forged = await signEntitlement(otherKeys, entitlement(NOW, { exp: NOW + 10 * 365 * 24 * 3600 }));
    const altered = `${prefix}.${forged.split('.')[1]}.${signature}`;
    expect(await verify(altered)).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('refuse un jeton signé par une autre clé', async () => {
    const token = await signEntitlement(otherKeys, entitlement(NOW));
    expect(await verify(token)).toEqual({ ok: false, reason: 'bad_signature' });
    expect(await verify(token, otherKeys.publicKey)).toMatchObject({ ok: true });
  });

  it('refuse un mauvais préfixe, même correctement signé', async () => {
    const token = await signToken(LICENCE_KEY_PREFIX, entitlement(NOW), keys.privateKey);
    expect(await verify(token)).toEqual({ ok: false, reason: 'bad_prefix' });
  });

  it("refuse un jeton signé qui n'est pas un droit d'usage", async () => {
    const licence = await signToken('DE1', { v: 1, typ: 'licence', sub: 'sub_x', cus: 'cus_x', iat: NOW }, keys.privateKey);
    const incomplete = await signToken('DE1', { v: 1, typ: 'entitlement', sub: 'sub_x', plan: 'weekly', iat: NOW, exp: NOW + 60 }, keys.privateKey);
    expect(await verify(licence)).toEqual({ ok: false, reason: 'wrong_type' });
    expect(await verify(incomplete)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('refuse une chaîne mal formée', async () => {
    for (const token of ['', 'DE1.abc', 'DE1.a.b.c', 'DE1.***.abc', 'DE1..']) {
      expect(await verify(token)).toEqual({ ok: false, reason: 'malformed' });
    }
  });

  it('ne valide rien sans clé publique lisible', async () => {
    const token = await signEntitlement(keys, entitlement(NOW));
    expect(await verify(token, '')).toEqual({ ok: false, reason: 'no_key' });
    expect(await verify(token, 'pas-une-cle')).toEqual({ ok: false, reason: 'no_key' });
  });

  it('décode le base64url et rejette les caractères interdits', () => {
    expect(Array.from(base64UrlToBytes('SGk') ?? [])).toEqual([72, 105]);
    expect(base64UrlToBytes('SG k')).toBeNull();
    expect(base64UrlToBytes('')).toBeNull();
  });
});

describe('saisie', () => {
  it("nettoie une clé collée et contrôle sa forme sans la juger valide", () => {
    expect(normalizeLicenceKey(` ${KEY.slice(0, 5)}\n${KEY.slice(5)} `)).toBe(KEY);
    expect(looksLikeLicenceKey(KEY)).toBe(true);
    expect(looksLikeLicenceKey('DE1.abc.def')).toBe(false);
    expect(looksLikeLicenceKey('DS1.abc')).toBe(false);
    expect(looksLikeLicenceKey('bonjour')).toBe(false);
  });

  it('reconnaît un identifiant de session de paiement', () => {
    expect(isCheckoutSessionId('cs_test_a1B2c3D4e5')).toBe(true);
    expect(isCheckoutSessionId('cs_')).toBe(false);
    expect(isCheckoutSessionId('sub_123456789')).toBe(false);
    expect(isCheckoutSessionId('cs_test_<script>')).toBe(false);
    expect(isCheckoutSessionId(null)).toBe(false);
  });
});

describe('stockage local', () => {
  it('enregistre, relit et retire { licenceKey, token }', () => {
    expect(readStoredLicence()).toBeNull();
    writeStoredLicence({ licenceKey: KEY, token: 'DE1.a.b' });
    expect(JSON.parse(window.localStorage.getItem(LICENCE_STORAGE_KEY) ?? '')).toEqual({ licenceKey: KEY, token: 'DE1.a.b' });
    expect(readStoredLicence()).toEqual({ licenceKey: KEY, token: 'DE1.a.b' });
    clearStoredLicence();
    expect(readStoredLicence()).toBeNull();
  });

  it('écarte un contenu illisible ou incomplet', () => {
    expect(parseStoredLicence(null)).toBeNull();
    expect(parseStoredLicence('{')).toBeNull();
    expect(parseStoredLicence('[]')).toBeNull();
    expect(parseStoredLicence(JSON.stringify({ licenceKey: KEY }))).toBeNull();
    expect(parseStoredLicence(JSON.stringify({ licenceKey: 1, token: 'x' }))).toBeNull();
  });
});

describe('activateLicence', () => {
  it("active depuis une session de paiement et n'envoie que l'identifiant de session", async () => {
    const token = await signEntitlement(keys, entitlement(NOW));
    const fetcher = vi.fn(async () => jsonResponse(200, { licenceKey: KEY, token }));
    const result = await activateLicence({ sessionId: 'cs_test_12345678' }, { fetcher, publicKey: keys.publicKey, now: NOW });
    expect(result).toMatchObject({ ok: true, licence: { licenceKey: KEY, token } });
    expect(readStoredLicence()).toEqual({ licenceKey: KEY, token });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [route, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(route).toBe('/api/licence');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ sessionId: 'cs_test_12345678' });
  });

  it("n'enregistre pas une licence dont le jeton n'est pas authentique", async () => {
    const token = await signEntitlement(otherKeys, entitlement(NOW));
    const fetcher = vi.fn(async () => jsonResponse(200, { licenceKey: KEY, token }));
    const result = await activateLicence({ licenceKey: KEY }, { fetcher, publicKey: keys.publicKey, now: NOW });
    expect(result).toMatchObject({ ok: false, code: 'invalid_token' });
    expect(readStoredLicence()).toBeNull();
  });

  it('rend un message français sur erreur réseau et conserve la licence en place', async () => {
    const existing = { licenceKey: KEY, token: await signEntitlement(keys, entitlement(NOW)) };
    writeStoredLicence(existing);
    const fetcher = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    const result = await activateLicence({ licenceKey: 'DS1.autre.cle' }, { fetcher, publicKey: keys.publicKey, now: NOW });
    expect(result).toMatchObject({ ok: false, code: 'network' });
    expect(result.ok === false && result.message).toMatch(/Connexion impossible/);
    expect(readStoredLicence()).toEqual(existing);
  });

  it("relaie le refus du serveur avec son code", async () => {
    const fetcher = vi.fn(async () => jsonResponse(402, { error: 'Session non réglée.', code: 'not_paid' }));
    const result = await activateLicence({ sessionId: 'cs_test_12345678' }, { fetcher, publicKey: keys.publicKey, now: NOW });
    expect(result).toMatchObject({ ok: false, code: 'not_paid' });
    expect(readStoredLicence()).toBeNull();
  });
});

describe('refreshLicence', () => {
  const deps = (fetcher: typeof fetch, online = true) => ({ fetcher, publicKey: keys.publicKey, now: NOW, online });

  async function storeLicence(payload = entitlement(NOW - 2 * 24 * 3600, { exp: NOW + 3600 })) {
    const stored = { licenceKey: KEY, token: await signEntitlement(keys, payload) };
    writeStoredLicence(stored);
    return stored;
  }

  it("ne fait aucun appel hors ligne : la licence reste en place", async () => {
    const stored = await storeLicence();
    const fetcher = vi.fn();
    expect(await refreshLicence(stored, deps(fetcher as unknown as typeof fetch, false))).toBe('offline');
    expect(fetcher).not.toHaveBeenCalled();
    expect(readStoredLicence()).toEqual(stored);
  });

  it('remplace le jeton quand le serveur en délivre un nouveau', async () => {
    const stored = await storeLicence();
    const fresh = await signEntitlement(keys, entitlement(NOW, { exp: NOW + 14 * 24 * 3600 }));
    const fetcher = vi.fn(async () => jsonResponse(200, { licenceKey: KEY, token: fresh }));
    expect(await refreshLicence(stored, deps(fetcher as unknown as typeof fetch))).toBe('refreshed');
    expect(readStoredLicence()).toEqual({ licenceKey: KEY, token: fresh });
    expect(JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ licenceKey: KEY });
  });

  it.each(['inactive', 'invalid_licence'] as const)('retire la licence locale si le serveur répond %s', async (code) => {
    const stored = await storeLicence();
    const fetcher = vi.fn(async () => jsonResponse(403, { error: 'Refusé.', code }));
    expect(await refreshLicence(stored, deps(fetcher as unknown as typeof fetch))).toBe('revoked');
    expect(readStoredLicence()).toBeNull();
  });

  it('conserve la licence sur panne du serveur, limitation de débit ou erreur réseau', async () => {
    const stored = await storeLicence();
    const failures = [
      vi.fn(async () => jsonResponse(500, { error: 'Panne.', code: 'server_error' })),
      vi.fn(async () => jsonResponse(429, { error: 'Trop de demandes.', code: 'rate_limited' })),
      vi.fn(async () => jsonResponse(503, null)),
      vi.fn(async () => { throw new TypeError('Failed to fetch'); }),
    ];
    for (const fetcher of failures) {
      expect(await refreshLicence(stored, deps(fetcher as unknown as typeof fetch))).toBe('failed');
      expect(readStoredLicence()).toEqual(stored);
    }
  });

  it("n'écrase pas une licence remplacée pendant l'appel", async () => {
    const stored = await storeLicence();
    const replacement = { licenceKey: 'DS1.autre.cle', token: 'DE1.x.y' };
    const fetcher = vi.fn(async () => {
      writeStoredLicence(replacement);
      return jsonResponse(403, { error: 'Refusé.', code: 'inactive' });
    });
    expect(await refreshLicence(stored, deps(fetcher as unknown as typeof fetch))).toBe('failed');
    expect(readStoredLicence()).toEqual(replacement);
  });
});

describe('état de la licence', () => {
  it('demande un renouvellement à partir du délai prévu au contrat', () => {
    expect(shouldRefresh({ iat: NOW }, NOW)).toBe(false);
    expect(shouldRefresh({ iat: NOW - ENTITLEMENT_REFRESH_AFTER_SECONDS + 1 }, NOW)).toBe(false);
    expect(shouldRefresh({ iat: NOW - ENTITLEMENT_REFRESH_AFTER_SECONDS }, NOW)).toBe(true);
  });

  it('sans licence enregistrée : offre gratuite, rien à renouveler', async () => {
    expect(await evaluateLicence({ publicKey: keys.publicKey, now: NOW })).toMatchObject({
      premium: false, licenceKey: null, refreshDue: false,
    });
  });

  it("reste Premium hors ligne jusqu'à la date de fin, sans appel réseau", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const payload = entitlement(NOW - 5 * 24 * 3600, { plan: 'yearly', exp: NOW + 60 });
    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, payload) });

    const before = await evaluateLicence({ publicKey: keys.publicKey, now: NOW });
    expect(before).toMatchObject({ premium: true, plan: 'yearly', expiresAt: (NOW + 60) * 1000, licenceKey: KEY, refreshDue: true });

    const after = await evaluateLicence({ publicKey: keys.publicKey, now: NOW + 60 });
    expect(after).toMatchObject({ premium: false, failure: 'expired', licenceKey: KEY, refreshDue: true });
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('un jeton récent ne demande pas de renouvellement', async () => {
    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, entitlement(NOW)) });
    expect(await evaluateLicence({ publicKey: keys.publicKey, now: NOW + 60 })).toMatchObject({ premium: true, refreshDue: false });
  });

  it("sans clé publique, la licence n'est ni validée ni renouvelée", async () => {
    writeStoredLicence({ licenceKey: KEY, token: await signEntitlement(keys, entitlement(NOW)) });
    expect(await evaluateLicence({ publicKey: '', now: NOW })).toMatchObject({ premium: false, failure: 'no_key', refreshDue: false });
  });
});
