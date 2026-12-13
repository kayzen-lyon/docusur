// Licence Premium côté navigateur : vérification du droit d'usage signé,
// stockage local, activation et renouvellement.
//
// Le droit d'usage est un jeton court signé par le serveur (ECDSA P-256 /
// SHA-256). Il est vérifié ici avec WebCrypto et la clé publique
// VITE_LICENCE_PUBLIC_KEY : aucun appel réseau n'est nécessaire, la licence
// reste donc valable hors ligne jusqu'à sa date de fin (`exp`).
//
// Ce contrôle protège l'offre contre l'erreur et la simple curiosité, pas
// contre un utilisateur qui modifierait le code exécuté dans son navigateur :
// c'est la limite de tout traitement 100 % local, et elle est assumée.

import { PremiumApiError, fetchLicence, premiumErrorMessage, type Fetcher, type PremiumErrorCode } from './api';
import {
  ENTITLEMENT_PREFIX,
  ENTITLEMENT_REFRESH_AFTER_SECONDS,
  LICENCE_KEY_PREFIX,
  LICENCE_STORAGE_KEY,
  type EntitlementPayload,
  type LicenceRequest,
} from './contract';
import type { BillingPlan } from './plans';

// ───────────────────────── Encodages ─────────────────────────

function binaryToBytes(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Octets d'un segment base64url, ou `null` s'il est mal formé. */
export function base64UrlToBytes(segment: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return binaryToBytes(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)));
  } catch {
    return null;
  }
}

/** Octets d'une clé SPKI en base64 (espaces et sauts de ligne tolérés). */
function spkiToBytes(spki: string): Uint8Array | null {
  const compact = spki.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!compact || !/^[A-Za-z0-9+/]+$/.test(compact)) return null;
  try {
    return binaryToBytes(atob(compact + '='.repeat((4 - (compact.length % 4)) % 4)));
  } catch {
    return null;
  }
}

// ───────────────────────── Vérification ─────────────────────────

export type TokenFailure =
  | 'no_key' // clé publique absente ou illisible : rien ne peut être vérifié
  | 'malformed'
  | 'bad_prefix'
  | 'bad_signature'
  | 'wrong_type'
  | 'expired';

export type EntitlementCheck =
  | { ok: true; payload: EntitlementPayload }
  | { ok: false; reason: TokenFailure };

export interface VerifyOptions {
  /** Clé publique SPKI en base64 ; par défaut VITE_LICENCE_PUBLIC_KEY. */
  publicKey?: string;
  /** Date courante en secondes Unix (tests). */
  now?: number;
}

export function configuredPublicKey(): string {
  const value: unknown = import.meta.env?.VITE_LICENCE_PUBLIC_KEY;
  return typeof value === 'string' ? value.trim() : '';
}

export const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const importedKeys = new Map<string, Promise<CryptoKey | null>>();

function importPublicKey(spki: string): Promise<CryptoKey | null> {
  const cached = importedKeys.get(spki);
  if (cached) return cached;
  const bytes = spkiToBytes(spki);
  const subtle = globalThis.crypto?.subtle;
  const pending: Promise<CryptoKey | null> = !bytes || !subtle
    ? Promise.resolve(null)
    : subtle
        .importKey('spki', bytes as BufferSource, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
        .catch(() => null);
  importedKeys.set(spki, pending);
  return pending;
}

function isBillingPlan(value: unknown): value is BillingPlan {
  return value === 'monthly' || value === 'yearly';
}

function parseEntitlement(bytes: Uint8Array): EntitlementPayload | 'malformed' | 'wrong_type' {
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return 'malformed';
  }
  if (typeof data !== 'object' || data === null) return 'malformed';
  const payload = data as Partial<EntitlementPayload>;
  if (payload.typ !== 'entitlement') return 'wrong_type';
  const valid = payload.v === 1
    && typeof payload.sub === 'string'
    && isBillingPlan(payload.plan)
    && Number.isFinite(payload.iat)
    && Number.isFinite(payload.exp);
  return valid ? (payload as EntitlementPayload) : 'malformed';
}

/**
 * Vérifie un droit d'usage : forme, préfixe, signature, type, puis date de
 * fin. La signature est contrôlée avant que le contenu soit lu : un jeton
 * altéré n'est jamais interprété.
 */
export async function verifyEntitlement(token: string, options: VerifyOptions = {}): Promise<EntitlementCheck> {
  const fail = (reason: TokenFailure): EntitlementCheck => ({ ok: false, reason });
  const parts = typeof token === 'string' ? token.trim().split('.') : [];
  if (parts.length !== 3) return fail('malformed');
  const [prefix, body, signature] = parts;
  if (prefix !== ENTITLEMENT_PREFIX) return fail('bad_prefix');
  const bodyBytes = base64UrlToBytes(body);
  const signatureBytes = base64UrlToBytes(signature);
  if (!bodyBytes || !signatureBytes) return fail('malformed');

  const key = await importPublicKey(options.publicKey ?? configuredPublicKey());
  if (!key) return fail('no_key');

  let genuine: boolean;
  try {
    // La signature porte sur les octets UTF-8 du segment base64url, pas sur le JSON décodé.
    genuine = await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      signatureBytes as BufferSource,
      new TextEncoder().encode(body) as BufferSource,
    );
  } catch {
    genuine = false;
  }
  if (!genuine) return fail('bad_signature');

  const payload = parseEntitlement(bodyBytes);
  if (typeof payload === 'string') return fail(payload);
  if ((options.now ?? nowSeconds()) >= payload.exp) return fail('expired');
  return { ok: true, payload };
}

// ───────────────────────── Clé de licence saisie ─────────────────────────

/** Retire les espaces et sauts de ligne d'une clé collée depuis un fichier ou un courriel. */
export function normalizeLicenceKey(input: string): string {
  return input.replace(/\s+/g, '');
}

/** Contrôle de forme uniquement : seul le serveur sait si la clé est valide. */
export function looksLikeLicenceKey(key: string): boolean {
  const parts = key.split('.');
  return parts.length === 3 && parts[0] === LICENCE_KEY_PREFIX && parts.slice(1).every((part) => /^[A-Za-z0-9_-]+$/.test(part));
}

/** Identifiant de session de paiement Stripe : « cs_ » suivi de lettres, chiffres ou « _ ». */
export function isCheckoutSessionId(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^cs_[A-Za-z0-9_]{8,250}$/.test(value);
}

// ───────────────────────── Stockage local ─────────────────────────

export interface StoredLicence {
  licenceKey: string;
  token: string;
}

// Sans stockage disponible (navigation privée stricte), la licence vaut pour l'onglet.
let memoryLicence: StoredLicence | null = null;

export function parseStoredLicence(raw: string | null | undefined): StoredLicence | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const { licenceKey, token } = data as Partial<StoredLicence>;
    if (typeof licenceKey !== 'string' || !licenceKey || typeof token !== 'string' || !token) return null;
    return { licenceKey, token };
  } catch {
    return null;
  }
}

export function readStoredLicence(): StoredLicence | null {
  try {
    return parseStoredLicence(window.localStorage.getItem(LICENCE_STORAGE_KEY));
  } catch {
    return memoryLicence;
  }
}

export function writeStoredLicence(licence: StoredLicence): void {
  const clean: StoredLicence = { licenceKey: licence.licenceKey, token: licence.token };
  try {
    window.localStorage.setItem(LICENCE_STORAGE_KEY, JSON.stringify(clean));
    memoryLicence = null;
  } catch {
    memoryLicence = clean;
  }
}

export function clearStoredLicence(): void {
  memoryLicence = null;
  try {
    window.localStorage.removeItem(LICENCE_STORAGE_KEY);
  } catch {
    // Stockage inaccessible : il n'y avait rien à retirer.
  }
}

// ───────────────────────── Activation ─────────────────────────

export interface LicenceDeps extends VerifyOptions {
  fetcher?: Fetcher;
  /** Faux si l'appareil est hors ligne ; par défaut `navigator.onLine`. */
  online?: boolean;
}

export type ActivationErrorCode = PremiumErrorCode | 'invalid_token';

export type ActivationResult =
  | { ok: true; licence: StoredLicence; payload: EntitlementPayload }
  | { ok: false; code: ActivationErrorCode; message: string };

function invalidTokenMessage(reason: TokenFailure): string {
  if (reason === 'no_key') {
    return "La vérification des licences n'est pas configurée sur ce site : la licence ne peut pas être activée pour le moment.";
  }
  return "La licence reçue n'a pas pu être vérifiée sur cet appareil. Contrôlez la date et l'heure de l'appareil, puis réessayez.";
}

/** Demande une licence au serveur et vérifie le jeton reçu ; n'écrit rien. */
async function requestVerifiedLicence(request: LicenceRequest, deps: LicenceDeps): Promise<ActivationResult> {
  let licence: StoredLicence;
  try {
    licence = await fetchLicence(request, deps.fetcher);
  } catch (error) {
    const code: PremiumErrorCode = error instanceof PremiumApiError ? error.code : 'server_error';
    return { ok: false, code, message: premiumErrorMessage(code) };
  }
  const check = await verifyEntitlement(licence.token, deps);
  if (check.ok === false) return { ok: false, code: 'invalid_token', message: invalidTokenMessage(check.reason) };
  return { ok: true, licence, payload: check.payload };
}

/**
 * Active Premium sur cet appareil, depuis une session de paiement (retour de
 * Stripe) ou une clé saisie. La licence n'est enregistrée que si le jeton
 * reçu est authentique ; en cas d'échec, la licence déjà présente est conservée.
 */
export async function activateLicence(request: LicenceRequest, deps: LicenceDeps = {}): Promise<ActivationResult> {
  const result = await requestVerifiedLicence(request, deps);
  if (result.ok === true) writeStoredLicence(result.licence);
  return result;
}

// ───────────────────────── Renouvellement ─────────────────────────

/** Vrai quand le jeton est assez ancien pour tenter un renouvellement silencieux. */
export function shouldRefresh(payload: Pick<EntitlementPayload, 'iat'>, now: number = nowSeconds()): boolean {
  return now - payload.iat >= ENTITLEMENT_REFRESH_AFTER_SECONDS;
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export type RefreshOutcome =
  | 'offline' // aucun appel : le jeton en place reste valable jusqu'à `exp`
  | 'refreshed'
  | 'revoked' // le serveur a répondu que l'abonnement n'existe plus : licence retirée
  | 'failed'; // panne passagère : la licence est conservée

/**
 * Renouvelle le droit d'usage à partir de la clé de licence. Seules les
 * réponses `inactive` et `invalid_licence` retirent la licence locale ; une
 * erreur réseau ou une panne du serveur ne fait jamais perdre une licence valide.
 */
export async function refreshLicence(stored: StoredLicence, deps: LicenceDeps = {}): Promise<RefreshOutcome> {
  if (!(deps.online ?? isOnline())) return 'offline';
  const result = await requestVerifiedLicence({ licenceKey: stored.licenceKey }, deps);
  // Entre-temps, la licence a pu être retirée ou remplacée (autre onglet) : on n'écrase rien.
  if (readStoredLicence()?.licenceKey !== stored.licenceKey) return 'failed';
  // `=== true` : sans `strictNullChecks`, un simple test de vérité ne distingue pas les deux formes.
  if (result.ok === true) {
    writeStoredLicence(result.licence);
    return 'refreshed';
  }
  if (result.code === 'inactive' || result.code === 'invalid_licence') {
    clearStoredLicence();
    return 'revoked';
  }
  return 'failed';
}

// ───────────────────────── État ─────────────────────────

export interface LicenceStatus {
  premium: boolean;
  plan: BillingPlan | null;
  /** Fin de validité du droit d'usage, en millisecondes Unix. */
  expiresAt: number | null;
  /** Clé enregistrée sur l'appareil, même si le droit d'usage n'est plus valable. */
  licenceKey: string | null;
  failure: TokenFailure | null;
  /** Un renouvellement en ligne est à tenter. */
  refreshDue: boolean;
}

export const NO_LICENCE: LicenceStatus = {
  premium: false, plan: null, expiresAt: null, licenceKey: null, failure: null, refreshDue: false,
};

/** État de la licence enregistrée, sans aucun appel réseau. */
export async function evaluateLicence(options: VerifyOptions = {}): Promise<LicenceStatus> {
  const stored = readStoredLicence();
  if (!stored) return NO_LICENCE;
  const check = await verifyEntitlement(stored.token, options);
  if (check.ok === false) {
    // Jeton expiré ou illisible : la clé permet peut-être d'en obtenir un neuf.
    return { ...NO_LICENCE, licenceKey: stored.licenceKey, failure: check.reason, refreshDue: check.reason !== 'no_key' };
  }
  return {
    premium: true,
    plan: check.payload.plan,
    expiresAt: check.payload.exp * 1000,
    licenceKey: stored.licenceKey,
    failure: null,
    refreshDue: shouldRefresh(check.payload, options.now),
  };
}
