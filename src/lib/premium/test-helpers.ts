// Outils de test : paire de clés ECDSA P-256 et jetons signés comme le fait
// le serveur (voir contract.ts). Ce fichier n'est importé que par les tests.

import { ENTITLEMENT_PREFIX, type EntitlementPayload } from './contract';

export interface TestKeys {
  privateKey: CryptoKey;
  /** Clé publique SPKI en base64, au format de VITE_LICENCE_PUBLIC_KEY. */
  publicKey: string;
}

function toBinary(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return binary;
}

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(toBinary(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function generateTestKeys(): Promise<TestKeys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey: btoa(toBinary(spki)) };
}

/** PREFIXE.base64url(JSON).base64url(signature r||s), signature sur le segment base64url. */
export async function signToken(prefix: string, payload: unknown, privateKey: CryptoKey): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, new TextEncoder().encode(body));
  return `${prefix}.${body}.${toBase64Url(new Uint8Array(signature))}`;
}

export function entitlement(now: number, overrides: Partial<EntitlementPayload> = {}): EntitlementPayload {
  return { v: 1, typ: 'entitlement', sub: 'sub_test', plan: 'monthly', iat: now, exp: now + 3600, ...overrides };
}

export function signEntitlement(keys: TestKeys, payload: EntitlementPayload): Promise<string> {
  return signToken(ENTITLEMENT_PREFIX, payload, keys.privateKey);
}

/** Réponse HTTP minimale pour simuler une fonction /api. */
export function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}
