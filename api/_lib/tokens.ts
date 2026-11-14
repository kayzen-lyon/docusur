// Jetons signés de l'offre Premium (format défini dans src/lib/premium/contract.ts).
//
//   PREFIXE + '.' + base64url(JSON du contenu) + '.' + base64url(signature)
//
// Signature ECDSA P-256 / SHA-256 au format brut r||s (64 octets, IEEE P1363) :
// c'est le format de WebCrypto, que le navigateur utilise pour vérifier. La
// signature porte sur les octets UTF-8 du segment base64url du contenu.

import { createPrivateKey, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import {
  ENTITLEMENT_PREFIX,
  LICENCE_KEY_PREFIX,
  type EntitlementPayload,
  type LicenceKeyPayload,
} from '../../src/lib/premium/contract.js';
import type { BillingPlan } from '../../src/lib/premium/plans.js';
import {
  CUSTOMER_ID_PATTERN,
  MAX_TOKEN_LENGTH,
  SUBSCRIPTION_ID_PATTERN,
  TOKEN_SHAPE,
  isRecord,
} from './validate.js';

const SIGNATURE_BYTES = 64;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

export interface SigningKeys {
  privateKey: KeyObject;
  publicKey: KeyObject;
}

/**
 * Lit la clé privée (PKCS#8, base64) et en déduit la clé publique.
 * Renvoie `null` si la valeur n'est pas une clé ECDSA P-256 valide.
 */
export function loadSigningKeys(pkcs8Base64: string): SigningKeys | null {
  const compact = pkcs8Base64.replace(/\s+/g, '');
  if (!BASE64_PATTERN.test(compact)) return null;
  try {
    const privateKey = createPrivateKey({ key: Buffer.from(compact, 'base64'), format: 'der', type: 'pkcs8' });
    const isP256 = privateKey.asymmetricKeyType === 'ec' && privateKey.asymmetricKeyDetails?.namedCurve === 'prime256v1';
    return isP256 ? { privateKey, publicKey: createPublicKey(privateKey) } : null;
  } catch {
    // Valeur illisible : traitée comme une configuration absente, sans détail.
    return null;
  }
}

export function signToken(prefix: string, payload: object, privateKey: KeyObject): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = sign('sha256', Buffer.from(body, 'utf8'), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${prefix}.${body}.${signature.toString('base64url')}`;
}

/**
 * Vérifie le préfixe et la signature d'un jeton, puis renvoie son contenu
 * décodé (non typé : à valider par l'appelant). `null` si le jeton est
 * malformé, porte un autre préfixe ou si la signature est fausse.
 */
export function verifyToken(prefix: string, token: unknown, publicKey: KeyObject): unknown {
  if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH || !TOKEN_SHAPE.test(token)) return null;
  const [tokenPrefix, body, encodedSignature] = token.split('.');
  if (tokenPrefix !== prefix) return null;
  const signature = Buffer.from(encodedSignature, 'base64url');
  // Refuse les encodages non canoniques d'une même signature.
  if (signature.length !== SIGNATURE_BYTES || signature.toString('base64url') !== encodedSignature) return null;
  try {
    const valid = verify('sha256', Buffer.from(body, 'utf8'), { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature);
    return valid ? (JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as unknown) : null;
  } catch {
    return null;
  }
}

function isUnixSeconds(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/** Vérifie une clé de licence (préfixe DS1, signature, forme du contenu). */
export function verifyLicenceKey(token: unknown, publicKey: KeyObject): LicenceKeyPayload | null {
  const payload = verifyToken(LICENCE_KEY_PREFIX, token, publicKey);
  if (!isRecord(payload) || payload.v !== 1 || payload.typ !== 'licence') return null;
  const { sub, cus, iat } = payload;
  if (typeof sub !== 'string' || !SUBSCRIPTION_ID_PATTERN.test(sub)) return null;
  if (typeof cus !== 'string' || !CUSTOMER_ID_PATTERN.test(cus)) return null;
  if (!isUnixSeconds(iat)) return null;
  return { v: 1, typ: 'licence', sub, cus, iat };
}

export function issueLicenceKey(input: { sub: string; cus: string; now: number }, privateKey: KeyObject): string {
  const payload: LicenceKeyPayload = { v: 1, typ: 'licence', sub: input.sub, cus: input.cus, iat: input.now };
  return signToken(LICENCE_KEY_PREFIX, payload, privateKey);
}

export function issueEntitlement(
  input: { sub: string; plan: BillingPlan; now: number; exp: number },
  privateKey: KeyObject,
): string {
  const payload: EntitlementPayload = {
    v: 1,
    typ: 'entitlement',
    sub: input.sub,
    plan: input.plan,
    iat: input.now,
    exp: input.exp,
  };
  return signToken(ENTITLEMENT_PREFIX, payload, privateKey);
}
