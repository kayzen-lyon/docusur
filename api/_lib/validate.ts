// Validation stricte des corps de requête : seuls les champs prévus par le
// contrat sont acceptés, avec leur type, leur longueur et leur motif.

import type {
  CheckoutRequest,
  LicenceRequest,
  PortalRequest,
} from '../../src/lib/premium/contract.js';

/** Identifiants Stripe : préfixe connu, puis lettres et chiffres uniquement. */
export const SESSION_ID_PATTERN = /^cs_(test|live)_[A-Za-z0-9]{8,200}$/;
export const SUBSCRIPTION_ID_PATTERN = /^sub_[A-Za-z0-9]{8,96}$/;
export const CUSTOMER_ID_PATTERN = /^cus_[A-Za-z0-9]{8,96}$/;

/** Longueur maximale d'un jeton signé (une clé de licence mesure environ 220 caractères). */
export const MAX_TOKEN_LENGTH = 600;
/** Forme d'un jeton : PREFIXE.contenu.signature, en base64url. */
export const TOKEN_SHAPE = /^[A-Z0-9]{3}\.[A-Za-z0-9_-]{16,480}\.[A-Za-z0-9_-]{86}$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Vrai si `value` est un objet portant exactement les clés attendues, sans aucune autre. */
function hasExactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

function isLicenceKeyShape(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_TOKEN_LENGTH && TOKEN_SHAPE.test(value);
}

export function parseCheckoutBody(body: unknown): CheckoutRequest | null {
  if (!hasExactKeys(body, ['plan'])) return null;
  const { plan } = body;
  return plan === 'monthly' || plan === 'yearly' ? { plan } : null;
}

export function parseLicenceBody(body: unknown): LicenceRequest | null {
  if (hasExactKeys(body, ['sessionId'])) {
    const { sessionId } = body;
    return typeof sessionId === 'string' && SESSION_ID_PATTERN.test(sessionId) ? { sessionId } : null;
  }
  if (hasExactKeys(body, ['licenceKey'])) {
    const { licenceKey } = body;
    return isLicenceKeyShape(licenceKey) ? { licenceKey } : null;
  }
  return null;
}

export function parsePortalBody(body: unknown): PortalRequest | null {
  if (!hasExactKeys(body, ['licenceKey'])) return null;
  const { licenceKey } = body;
  return isLicenceKeyShape(licenceKey) ? { licenceKey } : null;
}
