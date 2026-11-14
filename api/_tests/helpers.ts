// Outils partagés par les tests des routes /api : paire de clés jetable,
// variables d'environnement factices, requêtes, et faux Stripe (aucun appel
// réseau réel).

import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { vi } from 'vitest';

export const ORIGIN = 'https://docusur.kayzen-lyon.com';
/** Heure figée des tests, en secondes Unix. */
export const NOW = 1_800_000_000;
export const DAY = 24 * 3600;

export const SESSION_ID = 'cs_test_a1B2c3D4e5F6g7H8i9J0';
export const SUBSCRIPTION_ID = 'sub_1QabcdEFGHijkl';
export const CUSTOMER_ID = 'cus_Qabcdef123456';
export const PRICE_MONTHLY = 'price_1Qmonthly0001';
export const PRICE_YEARLY = 'price_1Qyearly00001';
// Valeur factice, assemblée ici pour ne ressembler à aucun vrai secret.
export const FAKE_SECRET_KEY = ['sk', 'test', 'factice0123456789'].join('_');

export interface TestKeys {
  privateKey: KeyObject;
  publicKey: KeyObject;
  /** Clé privée PKCS#8 en base64 : la valeur de LICENCE_PRIVATE_KEY. */
  pkcs8: string;
  /** Clé publique SPKI en base64 : la valeur de VITE_LICENCE_PUBLIC_KEY. */
  spki: string;
}

export function makeKeys(curve = 'prime256v1'): TestKeys {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: curve });
  return {
    privateKey,
    publicKey,
    pkcs8: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    spki: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
  };
}

/** Pose une configuration complète ; `vi.unstubAllEnvs()` la retire. */
export function configureEnv(keys: TestKeys): void {
  vi.stubEnv('STRIPE_SECRET_KEY', FAKE_SECRET_KEY);
  vi.stubEnv('STRIPE_PRICE_MONTHLY', PRICE_MONTHLY);
  vi.stubEnv('STRIPE_PRICE_YEARLY', PRICE_YEARLY);
  vi.stubEnv('LICENCE_PRIVATE_KEY', keys.pkcs8);
}

/** Retire toute configuration, y compris celle de la machine qui lance les tests. */
export function clearEnv(): void {
  for (const name of ['STRIPE_SECRET_KEY', 'STRIPE_PRICE_MONTHLY', 'STRIPE_PRICE_YEARLY', 'LICENCE_PRIVATE_KEY']) {
    vi.stubEnv(name, '');
  }
  for (const name of ['VERCEL_ENV', 'VERCEL_URL', 'VERCEL_BRANCH_URL']) vi.stubEnv(name, '');
}

let requestCounter = 0;

/** Chaque requête vient d'une adresse différente, pour ne pas déclencher la limitation de débit. */
function nextClientAddress(): string {
  requestCounter += 1;
  return `203.0.113.${requestCounter % 250}:${requestCounter}`;
}

export interface PostOptions {
  origin?: string | null;
  headers?: Record<string, string>;
  method?: string;
  /** Corps brut, à la place du JSON de `body`. */
  raw?: string;
  url?: string;
}

export function post(path: string, body: unknown, options: PostOptions = {}): Request {
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  const method = options.method ?? 'POST';
  const headers = {
    'content-type': 'application/json',
    'x-real-ip': nextClientAddress(),
    ...(origin ? { origin } : {}),
    ...options.headers,
  };
  const payload = method === 'POST' ? (options.raw ?? JSON.stringify(body)) : undefined;
  return new Request(options.url ?? `${ORIGIN}${path}`, { method, headers, body: payload });
}

export interface StripeCall {
  method: string;
  path: string;
  params: Record<string, string>;
  authorization: string;
  contentType: string;
}

export interface StripeReply {
  status?: number;
  body: unknown;
}

/** Remplace `fetch` par un faux Stripe et renvoie la liste des appels reçus. */
export function mockStripe(reply: (call: StripeCall) => StripeReply): StripeCall[] {
  const calls: StripeCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const headers = new Headers(init.headers);
      const encoded = typeof init.body === 'string' ? init.body : url.search;
      const call: StripeCall = {
        method: init.method ?? 'GET',
        path: url.pathname,
        params: Object.fromEntries(new URLSearchParams(encoded)),
        authorization: headers.get('authorization') ?? '',
        contentType: headers.get('content-type') ?? '',
      };
      calls.push(call);
      if (url.origin !== 'https://api.stripe.com') throw new Error('appel réseau inattendu');
      const { status = 200, body } = reply(call);
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }),
  );
  return calls;
}

export function stripeError(status: number, code: string, message = 'No such object: secret-detail'): StripeReply {
  return { status, body: { error: { type: 'invalid_request_error', code, message } } };
}

export interface SubscriptionOverrides {
  status?: string;
  periodEnd?: number | null;
  interval?: 'month' | 'year';
  metadata?: Record<string, string>;
  customer?: string;
  /** Place la fin de période sur la ligne d'abonnement (versions récentes de l'API). */
  periodOnItem?: boolean;
}

export function subscriptionObject(overrides: SubscriptionOverrides = {}): Record<string, unknown> {
  const periodEnd = overrides.periodEnd === undefined ? NOW + 10 * DAY : overrides.periodEnd;
  const period = periodEnd === null ? {} : { current_period_end: periodEnd };
  return {
    id: SUBSCRIPTION_ID,
    object: 'subscription',
    customer: overrides.customer ?? CUSTOMER_ID,
    status: overrides.status ?? 'active',
    metadata: overrides.metadata ?? { app: 'docusur' },
    ...(overrides.periodOnItem ? {} : period),
    items: {
      data: [
        {
          ...(overrides.periodOnItem ? period : {}),
          price: { id: PRICE_MONTHLY, recurring: { interval: overrides.interval ?? 'month' } },
        },
      ],
    },
  };
}

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

/** Décode le contenu d'un jeton signé, sans vérifier sa signature. */
export function decodePayload(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>;
}

/**
 * Vérifie un jeton exactement comme le fera le navigateur : WebCrypto,
 * ECDSA P-256 / SHA-256, clé publique importée au format SPKI.
 */
export async function verifyWithWebCrypto(token: string, spkiBase64: string): Promise<boolean> {
  const [, body, signature] = token.split('.');
  const key = await crypto.subtle.importKey(
    'spki',
    Buffer.from(spkiBase64, 'base64'),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    Buffer.from(signature, 'base64url'),
    new TextEncoder().encode(body),
  );
}
