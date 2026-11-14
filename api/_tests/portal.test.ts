// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { issueLicenceKey } from '../_lib/tokens.js';
import portal from '../portal.js';
import {
  CUSTOMER_ID,
  FAKE_SECRET_KEY,
  NOW,
  ORIGIN,
  SUBSCRIPTION_ID,
  clearEnv,
  configureEnv,
  makeKeys,
  mockStripe,
  post,
  readJson,
  stripeError,
} from './helpers.js';

const keys = makeKeys();
const PATH = '/api/portal';
const PORTAL_URL = 'https://billing.stripe.com/p/session/test_exemple';
const licenceKey = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW }, keys.privateKey);

function mockPortal() {
  return mockStripe(() => ({ body: { id: 'bps_exemple', url: PORTAL_URL } }));
}

beforeEach(() => {
  clearEnv();
  configureEnv(keys);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/portal', () => {
  it('ouvre une session du portail client pour le client de la licence', async () => {
    const calls = mockPortal();
    const response = await portal.fetch(post(PATH, { licenceKey }));
    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ url: PORTAL_URL });
    expect(response.headers.get('cache-control')).toBe('no-store');

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: 'POST',
      path: '/v1/billing_portal/sessions',
      authorization: `Bearer ${FAKE_SECRET_KEY}`,
      contentType: 'application/x-www-form-urlencoded',
      params: { customer: CUSTOMER_ID, return_url: `${ORIGIN}/premium`, locale: 'fr' },
    });
  });

  it('répond invalid_licence (401) pour une clé qui n’est pas authentique, sans appeler Stripe', async () => {
    const calls = mockPortal();
    const foreign = issueLicenceKey({ sub: SUBSCRIPTION_ID, cus: CUSTOMER_ID, now: NOW }, makeKeys().privateKey);
    for (const candidate of [foreign, licenceKey.replace(/^DS1/, 'DE1')]) {
      const response = await portal.fetch(post(PATH, { licenceKey: candidate }));
      expect(response.status).toBe(401);
      expect((await readJson(response)).code).toBe('invalid_licence');
    }
    expect(calls).toHaveLength(0);
  });

  it('répond inactive (403) si le client n’existe plus chez Stripe', async () => {
    mockStripe(() => stripeError(404, 'resource_missing', 'No such customer: secret-detail'));
    const response = await portal.fetch(post(PATH, { licenceKey }));
    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).code).toBe('inactive');
    expect(text).not.toContain('secret-detail');
  });

  it('répond server_error si le portail n’est pas activé ou si Stripe échoue', async () => {
    mockStripe(() => stripeError(400, '', 'No configuration provided'));
    const response = await portal.fetch(post(PATH, { licenceKey }));
    expect(response.status).toBe(502);
    expect((await readJson(response)).code).toBe('server_error');
  });

  it('répond not_configured (503) sans appeler Stripe', async () => {
    clearEnv();
    const calls = mockPortal();
    const response = await portal.fetch(post(PATH, { licenceKey }));
    expect(response.status).toBe(503);
    expect((await readJson(response)).code).toBe('not_configured');
    expect(calls).toHaveLength(0);
  });

  it('refuse une origine étrangère et les autres méthodes', async () => {
    const calls = mockPortal();
    const foreign = await portal.fetch(post(PATH, { licenceKey }, { origin: 'https://evil.example' }));
    expect(foreign.status).toBe(403);
    const get = await portal.fetch(post(PATH, null, { method: 'GET' }));
    expect(get.status).toBe(405);
    expect(calls).toHaveLength(0);
  });

  it('refuse un corps invalide', async () => {
    const calls = mockPortal();
    const bodies: unknown[] = [{}, { licenceKey: 12 }, { licenceKey, sessionId: 'cs_test_abcdefgh' }, { licenceKey: 'DS1.a.b' }, null];
    for (const body of bodies) {
      const response = await portal.fetch(post(PATH, body));
      expect(response.status).toBe(400);
      expect((await readJson(response)).code).toBe('invalid_request');
    }
    expect(calls).toHaveLength(0);
  });
});
