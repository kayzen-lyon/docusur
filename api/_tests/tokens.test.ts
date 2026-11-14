// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ENTITLEMENT_GRACE_SECONDS,
  ENTITLEMENT_MAX_SECONDS,
  ENTITLEMENT_PREFIX,
  LICENCE_KEY_PREFIX,
} from '../../src/lib/premium/contract.js';
import { entitlementExpiry } from '../_lib/entitlement.js';
import {
  issueEntitlement,
  issueLicenceKey,
  loadSigningKeys,
  signToken,
  verifyLicenceKey,
  verifyToken,
} from '../_lib/tokens.js';
import { CUSTOMER_ID, DAY, NOW, SUBSCRIPTION_ID, decodePayload, makeKeys, verifyWithWebCrypto } from './helpers.js';

const keys = makeKeys();
const otherKeys = makeKeys();
const licenceKey = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW }, keys.privateKey);

/** Remplace un caractère du segment indiqué par un autre caractère base64url. */
function alter(token: string, segment: 1 | 2, index = 5): string {
  const parts = token.split('.');
  const original = parts[segment][index];
  const replaced = parts[segment].slice(0, index) + (original === 'A' ? 'B' : 'A') + parts[segment].slice(index + 1);
  return parts.map((part, position) => (position === segment ? replaced : part)).join('.');
}

describe('clés de signature', () => {
  it('lit une clé privée PKCS#8 P-256 et en déduit la clé publique', () => {
    const loaded = loadSigningKeys(keys.pkcs8);
    expect(loaded).not.toBeNull();
    const derived = loaded?.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
    expect(derived).toBe(keys.spki);
  });

  it('tolère les retours à la ligne collés avec la valeur', () => {
    expect(loadSigningKeys(`${keys.pkcs8.slice(0, 40)}\n${keys.pkcs8.slice(40)}\n`)).not.toBeNull();
  });

  it('refuse une valeur vide, illisible, ou une clé qui n’est pas en P-256', () => {
    expect(loadSigningKeys('')).toBeNull();
    expect(loadSigningKeys('pas du base64 !')).toBeNull();
    expect(loadSigningKeys(Buffer.from('ceci n’est pas une clé').toString('base64'))).toBeNull();
    expect(loadSigningKeys(makeKeys('secp384r1').pkcs8)).toBeNull();
    // Une clé publique à la place de la clé privée.
    expect(loadSigningKeys(keys.spki)).toBeNull();
  });
});

describe('format des jetons', () => {
  it('produit PREFIXE.contenu.signature avec une signature brute de 64 octets', () => {
    const [prefix, body, signature] = licenceKey.split('.');
    expect(prefix).toBe(LICENCE_KEY_PREFIX);
    expect(prefix).toBe('DS1');
    expect(Buffer.from(signature, 'base64url')).toHaveLength(64);
    expect(JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))).toEqual({
      v: 1,
      typ: 'licence',
      sub: SUBSCRIPTION_ID,
      cus: CUSTOMER_ID,
      iat: NOW,
    });
    expect(licenceKey).toMatch(/^DS1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{86}$/);
    // La clé doit tenir dans une métadonnée Stripe (500 caractères au plus).
    expect(licenceKey.length).toBeLessThan(500);
  });

  it('émet un droit d’usage préfixé DE1 avec le contenu du contrat', () => {
    const token = issueEntitlement({ sub: SUBSCRIPTION_ID, plan: 'yearly', now: NOW, exp: NOW + DAY }, keys.privateKey);
    expect(token.startsWith(`${ENTITLEMENT_PREFIX}.`)).toBe(true);
    expect(token.startsWith('DE1.')).toBe(true);
    expect(decodePayload(token)).toEqual({
      v: 1,
      typ: 'entitlement',
      sub: SUBSCRIPTION_ID,
      plan: 'yearly',
      iat: NOW,
      exp: NOW + DAY,
    });
  });
});

describe('vérification', () => {
  it('accepte une clé de licence authentique', () => {
    expect(verifyLicenceKey(licenceKey, keys.publicKey)).toEqual({
      v: 1,
      typ: 'licence',
      sub: SUBSCRIPTION_ID,
      cus: CUSTOMER_ID,
      iat: NOW,
    });
  });

  it('refuse un contenu altéré', () => {
    expect(verifyLicenceKey(alter(licenceKey, 1), keys.publicKey)).toBeNull();
  });

  it('refuse un contenu remplacé par un autre, même bien formé', () => {
    const forged = Buffer.from(
      JSON.stringify({ v: 1, typ: 'licence', sub: 'sub_AUTRE0000000', cus: CUSTOMER_ID, iat: NOW }),
    ).toString('base64url');
    const [prefix, , signature] = licenceKey.split('.');
    expect(verifyLicenceKey(`${prefix}.${forged}.${signature}`, keys.publicKey)).toBeNull();
  });

  it('refuse une signature altérée', () => {
    expect(verifyLicenceKey(alter(licenceKey, 2), keys.publicKey)).toBeNull();
    expect(verifyLicenceKey(alter(licenceKey, 2, 80), keys.publicKey)).toBeNull();
  });

  it('refuse un mauvais préfixe', () => {
    // Même contenu et même signature, préfixe changé.
    expect(verifyLicenceKey(licenceKey.replace(/^DS1/, 'DE1'), keys.publicKey)).toBeNull();
    expect(verifyLicenceKey(licenceKey.replace(/^DS1/, 'DS2'), keys.publicKey)).toBeNull();
    // Un droit d'usage authentique n'est pas une clé de licence.
    const entitlement = issueEntitlement({ sub: SUBSCRIPTION_ID, plan: 'monthly', now: NOW, exp: NOW + DAY }, keys.privateKey);
    expect(verifyLicenceKey(entitlement, keys.publicKey)).toBeNull();
    expect(verifyToken(ENTITLEMENT_PREFIX, entitlement, keys.publicKey)).not.toBeNull();
    expect(verifyToken(ENTITLEMENT_PREFIX, licenceKey, keys.publicKey)).toBeNull();
  });

  it('refuse une clé signée par une autre clé privée', () => {
    expect(verifyLicenceKey(licenceKey, otherKeys.publicKey)).toBeNull();
    const foreign = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW }, otherKeys.privateKey);
    expect(verifyLicenceKey(foreign, keys.publicKey)).toBeNull();
  });

  it('refuse les jetons malformés', () => {
    const [prefix, body, signature] = licenceKey.split('.');
    const malformed: unknown[] = [
      '',
      'DS1',
      `${prefix}.${body}`,
      `${prefix}.${body}.${signature}.${signature}`,
      `${prefix}.${body}.${signature.slice(0, 80)}`,
      `${prefix}.${body}.${signature}=`,
      `${prefix}.${body} .${signature}`,
      `${prefix}.${'A'.repeat(700)}.${signature}`,
      null,
      undefined,
      42,
      { licenceKey },
    ];
    for (const token of malformed) expect(verifyLicenceKey(token, keys.publicKey)).toBeNull();
  });

  it('refuse un contenu authentique mais qui n’a pas la forme d’une clé de licence', () => {
    const base = { v: 1, typ: 'licence', sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, iat: NOW };
    const invalid: object[] = [
      { ...base, v: 2 },
      { ...base, typ: 'entitlement' },
      { ...base, sub: 'cus_pasunabonnement' },
      { ...base, sub: 'sub_../../customers' },
      { ...base, cus: 'sub_pasunclient00' },
      { ...base, iat: '1800000000' },
      { ...base, iat: -1 },
      ['pas', 'un', 'objet', 'du', 'tout'],
    ];
    for (const payload of invalid) {
      const token = signToken(LICENCE_KEY_PREFIX, payload, keys.privateKey);
      expect(verifyToken(LICENCE_KEY_PREFIX, token, keys.publicKey)).not.toBeNull();
      expect(verifyLicenceKey(token, keys.publicKey)).toBeNull();
    }
  });
});

describe('compatibilité avec le navigateur (WebCrypto)', () => {
  it('valide une clé de licence et un droit d’usage signés par le serveur', async () => {
    const entitlement = issueEntitlement({ sub: SUBSCRIPTION_ID, plan: 'monthly', now: NOW, exp: NOW + DAY }, keys.privateKey);
    expect(await verifyWithWebCrypto(licenceKey, keys.spki)).toBe(true);
    expect(await verifyWithWebCrypto(entitlement, keys.spki)).toBe(true);
  });

  it('reste valide sur de nombreuses signatures (r ou s commençant par des zéros)', async () => {
    for (let index = 0; index < 40; index += 1) {
      const token = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW + index }, keys.privateKey);
      expect(Buffer.from(token.split('.')[2], 'base64url')).toHaveLength(64);
      expect(await verifyWithWebCrypto(token, keys.spki)).toBe(true);
    }
  });

  it('rejette un jeton altéré ou signé par une autre clé', async () => {
    expect(await verifyWithWebCrypto(alter(licenceKey, 1), keys.spki)).toBe(false);
    expect(await verifyWithWebCrypto(alter(licenceKey, 2), keys.spki)).toBe(false);
    expect(await verifyWithWebCrypto(licenceKey, otherKeys.spki)).toBe(false);
  });
});

describe('durée du droit d’usage', () => {
  it('s’arrête à la fin de période payée plus le délai de grâce', () => {
    expect(entitlementExpiry(NOW + 3 * DAY, NOW)).toBe(NOW + 3 * DAY + ENTITLEMENT_GRACE_SECONDS);
  });

  it('est plafonnée à la durée maximale quand la période payée est longue', () => {
    expect(entitlementExpiry(NOW + 300 * DAY, NOW)).toBe(NOW + ENTITLEMENT_MAX_SECONDS);
  });

  it('n’accorde que le délai de grâce si la fin de période est inconnue', () => {
    expect(entitlementExpiry(null, NOW)).toBe(NOW + ENTITLEMENT_GRACE_SECONDS);
  });
});
