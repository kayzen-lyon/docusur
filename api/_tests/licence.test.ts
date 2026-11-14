// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTITLEMENT_GRACE_SECONDS, ENTITLEMENT_MAX_SECONDS } from '../../src/lib/premium/contract.js';
import { issueLicenceKey, verifyLicenceKey } from '../_lib/tokens.js';
import licence from '../licence.js';
import {
  CUSTOMER_ID,
  DAY,
  FAKE_SECRET_KEY,
  NOW,
  SESSION_ID,
  SUBSCRIPTION_ID,
  clearEnv,
  configureEnv,
  decodePayload,
  makeKeys,
  mockStripe,
  post,
  readJson,
  stripeError,
  subscriptionObject,
  verifyWithWebCrypto,
  type StripeReply,
  type SubscriptionOverrides,
} from './helpers.js';

const keys = makeKeys();
const PATH = '/api/licence';
const SESSION_PATH = `/v1/checkout/sessions/${SESSION_ID}`;
const SUBSCRIPTION_PATH = `/v1/subscriptions/${SUBSCRIPTION_ID}`;

interface SessionOverrides {
  status?: string;
  paymentStatus?: string;
  mode?: string;
  subscription?: SubscriptionOverrides | null;
  /** Réponse de Stripe à l'écriture des métadonnées. */
  metadataReply?: StripeReply;
}

/** Faux Stripe pour le retour de paiement : lecture de la session, puis écriture des métadonnées. */
function mockSession(overrides: SessionOverrides = {}) {
  return mockStripe((call) => {
    if (call.method === 'POST') return overrides.metadataReply ?? { body: subscriptionObject() };
    return {
      body: {
        id: SESSION_ID,
        mode: overrides.mode ?? 'subscription',
        status: overrides.status ?? 'complete',
        payment_status: overrides.paymentStatus ?? 'paid',
        customer: CUSTOMER_ID,
        subscription: overrides.subscription === null ? null : subscriptionObject(overrides.subscription ?? {}),
      },
    };
  });
}

function mockSubscription(overrides: SubscriptionOverrides = {}) {
  return mockStripe(() => ({ body: subscriptionObject(overrides) }));
}

function validKey(sub = SUBSCRIPTION_ID, cus = CUSTOMER_ID): string {
  return issueLicenceKey({ sub, cus, now: NOW - 30 * DAY }, keys.privateKey);
}

async function expectError(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  expect((await readJson(response)).code).toBe(code);
  expect(response.headers.get('cache-control')).toBe('no-store');
}

beforeEach(() => {
  clearEnv();
  configureEnv(keys);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW * 1000);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/licence { sessionId } — retour de paiement', () => {
  it('émet la clé de licence et le droit d’usage quand la session est payée', async () => {
    const calls = mockSession();
    const response = await licence.fetch(post(PATH, { sessionId: SESSION_ID }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await readJson(response);
    const licenceKey = String(body.licenceKey);
    const token = String(body.token);
    expect(Object.keys(body).sort()).toEqual(['licenceKey', 'token']);

    expect(verifyLicenceKey(licenceKey, keys.publicKey)).toEqual({
      v: 1,
      typ: 'licence',
      sub: SUBSCRIPTION_ID,
      cus: CUSTOMER_ID,
      iat: NOW,
    });
    expect(token.startsWith('DE1.')).toBe(true);
    expect(decodePayload(token)).toEqual({
      v: 1,
      typ: 'entitlement',
      sub: SUBSCRIPTION_ID,
      plan: 'monthly',
      iat: NOW,
      exp: NOW + 10 * DAY + ENTITLEMENT_GRACE_SECONDS,
    });
    // Ce que fera le navigateur avec VITE_LICENCE_PUBLIC_KEY.
    expect(await verifyWithWebCrypto(licenceKey, keys.spki)).toBe(true);
    expect(await verifyWithWebCrypto(token, keys.spki)).toBe(true);

    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({ method: 'GET', path: SESSION_PATH, params: { 'expand[]': 'subscription' } });
    expect(calls[0].authorization).toBe(`Bearer ${FAKE_SECRET_KEY}`);
    // La clé est inscrite dans les métadonnées de l'abonnement.
    expect(calls[1]).toMatchObject({
      method: 'POST',
      path: SUBSCRIPTION_PATH,
      params: { 'metadata[docusur_licence_key]': licenceKey },
    });
  });

  it('plafonne le droit d’usage à 14 jours pour un abonnement annuel', async () => {
    mockSession({ subscription: { interval: 'year', periodEnd: NOW + 365 * DAY } });
    const body = await readJson(await licence.fetch(post(PATH, { sessionId: SESSION_ID })));
    const payload = decodePayload(String(body.token));
    expect(payload.plan).toBe('yearly');
    expect(payload.exp).toBe(NOW + ENTITLEMENT_MAX_SECONDS);
  });

  it('accepte une période d’essai et un paiement non requis', async () => {
    mockSession({ paymentStatus: 'no_payment_required', subscription: { status: 'trialing' } });
    const response = await licence.fetch(post(PATH, { sessionId: SESSION_ID }));
    expect(response.status).toBe(200);
  });

  it('lit la fin de période sur la ligne d’abonnement (API Stripe récente)', async () => {
    mockSession({ subscription: { periodOnItem: true, periodEnd: NOW + 5 * DAY } });
    const body = await readJson(await licence.fetch(post(PATH, { sessionId: SESSION_ID })));
    expect(decodePayload(String(body.token)).exp).toBe(NOW + 5 * DAY + ENTITLEMENT_GRACE_SECONDS);
  });

  it('redonne la clé déjà inscrite chez Stripe, sans la réécrire', async () => {
    const stored = validKey();
    const calls = mockSession({ subscription: { metadata: { app: 'docusur', docusur_licence_key: stored } } });
    const body = await readJson(await licence.fetch(post(PATH, { sessionId: SESSION_ID })));
    expect(body.licenceKey).toBe(stored);
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0);
  });

  it('remplace une clé inscrite qui ne serait pas authentique', async () => {
    const foreign = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW }, makeKeys().privateKey);
    const calls = mockSession({ subscription: { metadata: { app: 'docusur', docusur_licence_key: foreign } } });
    const body = await readJson(await licence.fetch(post(PATH, { sessionId: SESSION_ID })));
    expect(body.licenceKey).not.toBe(foreign);
    expect(verifyLicenceKey(body.licenceKey, keys.publicKey)).not.toBeNull();
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('remet la clé au client même si son inscription chez Stripe échoue', async () => {
    mockSession({ metadataReply: stripeError(500, 'api_error') });
    const response = await licence.fetch(post(PATH, { sessionId: SESSION_ID }));
    expect(response.status).toBe(200);
    expect(verifyLicenceKey((await readJson(response)).licenceKey, keys.publicKey)).not.toBeNull();
  });

  it('répond not_paid (402) si la session n’est pas réglée', async () => {
    const unpaid = mockSession({ paymentStatus: 'unpaid' });
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 402, 'not_paid');
    expect(unpaid.filter((call) => call.method === 'POST')).toHaveLength(0);

    mockSession({ status: 'open', paymentStatus: 'unpaid', subscription: null });
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 402, 'not_paid');

    mockSession({ status: 'expired', paymentStatus: 'unpaid', subscription: null });
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 402, 'not_paid');
  });

  it('répond inactive (403) si l’abonnement a été résilié ou est impayé', async () => {
    for (const status of ['canceled', 'past_due', 'unpaid', 'incomplete', 'incomplete_expired', 'paused']) {
      const calls = mockSession({ subscription: { status } });
      await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 403, 'inactive');
      expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0);
    }
  });

  it('refuse une session qui ne vient pas de DocuSûr', async () => {
    mockSession({ subscription: { metadata: {} } });
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 400, 'invalid_request');

    mockSession({ mode: 'payment', subscription: null });
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 400, 'invalid_request');
  });

  it('refuse une session inconnue de Stripe, sans détail', async () => {
    mockStripe(() => stripeError(404, 'resource_missing', 'No such checkout.session: secret-detail'));
    const response = await licence.fetch(post(PATH, { sessionId: SESSION_ID }));
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text).code).toBe('invalid_request');
    expect(text).not.toContain('secret-detail');
  });

  it('répond server_error quand Stripe est en panne', async () => {
    mockStripe(() => stripeError(503, 'api_error'));
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 502, 'server_error');
  });
});

describe('POST /api/licence { licenceKey } — renouvellement', () => {
  it('renouvelle le droit d’usage et redonne la même clé', async () => {
    const licenceKey = validKey();
    const calls = mockSubscription({ periodEnd: NOW + 3 * DAY });
    const response = await licence.fetch(post(PATH, { licenceKey }));
    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(body.licenceKey).toBe(licenceKey);
    expect(decodePayload(String(body.token))).toEqual({
      v: 1,
      typ: 'entitlement',
      sub: SUBSCRIPTION_ID,
      plan: 'monthly',
      iat: NOW,
      exp: NOW + 3 * DAY + ENTITLEMENT_GRACE_SECONDS,
    });
    expect(await verifyWithWebCrypto(String(body.token), keys.spki)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'GET', path: SUBSCRIPTION_PATH });
  });

  it('accorde le délai de grâce pendant un retard de prélèvement', async () => {
    // Période échue depuis un jour, abonnement encore « active » chez Stripe.
    mockSubscription({ periodEnd: NOW - DAY });
    const body = await readJson(await licence.fetch(post(PATH, { licenceKey: validKey() })));
    expect(decodePayload(String(body.token)).exp).toBe(NOW - DAY + ENTITLEMENT_GRACE_SECONDS);
  });

  it('répond inactive (403) une fois le délai de grâce dépassé', async () => {
    mockSubscription({ periodEnd: NOW - 3 * DAY });
    await expectError(await licence.fetch(post(PATH, { licenceKey: validKey() })), 403, 'inactive');
  });

  it('répond inactive (403) si l’abonnement est résilié, impayé ou supprimé', async () => {
    for (const status of ['canceled', 'past_due', 'unpaid', 'incomplete_expired', 'paused', '']) {
      mockSubscription({ status });
      await expectError(await licence.fetch(post(PATH, { licenceKey: validKey() })), 403, 'inactive');
    }
    mockStripe(() => stripeError(404, 'resource_missing'));
    await expectError(await licence.fetch(post(PATH, { licenceKey: validKey() })), 403, 'inactive');
  });

  it('répond invalid_licence (401) pour une clé altérée ou étrangère, sans appeler Stripe', async () => {
    const calls = mockSubscription();
    const licenceKey = validKey();
    const [prefix, body, signature] = licenceKey.split('.');
    const altered = `${prefix}.${body.slice(0, -2)}${body.endsWith('AA') ? 'BB' : 'AA'}.${signature}`;
    const foreign = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW }, makeKeys().privateKey);
    const wrongPrefix = licenceKey.replace(/^DS1/, 'DE1');

    for (const candidate of [altered, foreign, wrongPrefix]) {
      await expectError(await licence.fetch(post(PATH, { licenceKey: candidate })), 401, 'invalid_licence');
    }
    expect(calls).toHaveLength(0);
  });

  it('refuse une clé dont le client ne correspond pas à l’abonnement', async () => {
    mockSubscription({ customer: 'cus_Autre0000000' });
    await expectError(await licence.fetch(post(PATH, { licenceKey: validKey() })), 401, 'invalid_licence');
  });
});

describe('POST /api/licence — contrôles communs', () => {
  it('refuse un corps invalide', async () => {
    const calls = mockSession();
    const bodies: unknown[] = [
      {},
      { sessionId: SESSION_ID, licenceKey: validKey() },
      { sessionId: SESSION_ID, extra: 1 },
      { sessionId: 'sub_1QabcdEFGHijkl' },
      { sessionId: 'cs_test_../../customers' },
      { sessionId: `cs_test_${'a'.repeat(300)}` },
      { sessionId: 42 },
      { licenceKey: 'DS1.court.court' },
      { licenceKey: `DS1.${'A'.repeat(2000)}.${'A'.repeat(86)}` },
      { licenceKey: null },
      [],
    ];
    for (const body of bodies) {
      await expectError(await licence.fetch(post(PATH, body)), 400, 'invalid_request');
    }
    expect(calls).toHaveLength(0);
  });

  it('répond not_configured (503) sans appeler Stripe', async () => {
    clearEnv();
    const calls = mockSession();
    await expectError(await licence.fetch(post(PATH, { sessionId: SESSION_ID })), 503, 'not_configured');
    await expectError(await licence.fetch(post(PATH, { licenceKey: validKey() })), 503, 'not_configured');
    expect(calls).toHaveLength(0);
  });

  it('refuse une origine étrangère et les autres méthodes', async () => {
    const calls = mockSession();
    const foreign = await licence.fetch(post(PATH, { sessionId: SESSION_ID }, { origin: 'https://evil.example' }));
    await expectError(foreign, 403, 'invalid_request');
    await expectError(await licence.fetch(post(PATH, null, { method: 'GET' })), 405, 'invalid_request');
    expect(calls).toHaveLength(0);
  });

  it('limite le débit par client (20 demandes par minute)', async () => {
    mockSubscription();
    const headers = { 'x-real-ip': '198.51.100.20' };
    const licenceKey = validKey();
    for (let index = 0; index < 20; index += 1) {
      expect((await licence.fetch(post(PATH, { licenceKey }, { headers }))).status).toBe(200);
    }
    await expectError(await licence.fetch(post(PATH, { licenceKey }, { headers })), 429, 'rate_limited');
  });
});
