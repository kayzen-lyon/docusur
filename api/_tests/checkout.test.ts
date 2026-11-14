// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import checkout from '../checkout.js';
import {
  FAKE_SECRET_KEY,
  ORIGIN,
  PRICE_MONTHLY,
  PRICE_YEARLY,
  clearEnv,
  configureEnv,
  makeKeys,
  mockStripe,
  post,
  readJson,
  stripeError,
} from './helpers.js';

const keys = makeKeys();
const CHECKOUT_URL = 'https://checkout.stripe.com/c/pay/cs_test_exemple';
const PATH = '/api/checkout';

function mockCheckout() {
  return mockStripe(() => ({ body: { id: 'cs_test_exemple', url: CHECKOUT_URL } }));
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

describe('POST /api/checkout', () => {
  it('crée une session d’abonnement mensuel et renvoie son adresse', async () => {
    const calls = mockCheckout();
    const response = await checkout.fetch(post(PATH, { plan: 'monthly' }));

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ url: CHECKOUT_URL });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toContain('application/json');

    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].path).toBe('/v1/checkout/sessions');
    expect(calls[0].authorization).toBe(`Bearer ${FAKE_SECRET_KEY}`);
    expect(calls[0].contentType).toBe('application/x-www-form-urlencoded');
    expect(calls[0].params).toEqual({
      mode: 'subscription',
      'line_items[0][price]': PRICE_MONTHLY,
      'line_items[0][quantity]': '1',
      success_url: `${ORIGIN}/premium/activation?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${ORIGIN}/tarifs`,
      locale: 'fr',
      'subscription_data[metadata][app]': 'docusur',
    });
  });

  it('utilise le prix annuel pour l’offre annuelle', async () => {
    const calls = mockCheckout();
    const response = await checkout.fetch(post(PATH, { plan: 'yearly' }));
    expect(response.status).toBe(200);
    expect(calls[0].params['line_items[0][price]']).toBe(PRICE_YEARLY);
  });

  it('répond not_configured (503) sans appeler Stripe tant qu’une variable manque', async () => {
    for (const missing of ['STRIPE_SECRET_KEY', 'STRIPE_PRICE_MONTHLY', 'STRIPE_PRICE_YEARLY', 'LICENCE_PRIVATE_KEY']) {
      configureEnv(keys);
      vi.stubEnv(missing, '');
      const calls = mockCheckout();
      const response = await checkout.fetch(post(PATH, { plan: 'monthly' }));
      expect(response.status).toBe(503);
      expect((await readJson(response)).code).toBe('not_configured');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(calls).toHaveLength(0);
    }
  });

  it('traite une variable mal formée comme absente, sans en journaliser la valeur', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('STRIPE_SECRET_KEY', 'valeur-secrete-mal-formee');
    const response = await checkout.fetch(post(PATH, { plan: 'monthly' }));
    expect(response.status).toBe(503);
    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('STRIPE_SECRET_KEY');
    expect(logged).not.toContain('valeur-secrete-mal-formee');
  });

  it('refuse toute autre méthode que POST', async () => {
    const calls = mockCheckout();
    for (const method of ['GET', 'PUT', 'DELETE', 'OPTIONS']) {
      const response = await checkout.fetch(post(PATH, null, { method }));
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('POST');
      expect((await readJson(response)).code).toBe('invalid_request');
    }
    expect(calls).toHaveLength(0);
  });

  it('refuse une origine étrangère ou absente', async () => {
    const calls = mockCheckout();
    const refused = [
      'https://evil.example',
      'https://docusur.kayzen-lyon.com.evil.example',
      'http://docusur.kayzen-lyon.com',
      'https://docusur-evil.vercel.app',
      'null',
      null,
    ];
    for (const origin of refused) {
      const response = await checkout.fetch(post(PATH, { plan: 'monthly' }, { origin }));
      expect(response.status).toBe(403);
      expect((await readJson(response)).code).toBe('invalid_request');
    }
    expect(calls).toHaveLength(0);
  });

  it('accepte localhost et l’aperçu Vercel du déploiement, hors production', async () => {
    const calls = mockCheckout();
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('VERCEL_URL', 'docusur-abc123-kayzen.vercel.app');

    const local = await checkout.fetch(post(PATH, { plan: 'monthly' }, { origin: 'http://localhost:8080' }));
    expect(local.status).toBe(200);
    expect(calls[0].params.cancel_url).toBe('http://localhost:8080/tarifs');

    const preview = 'https://docusur-abc123-kayzen.vercel.app';
    const fromPreview = await checkout.fetch(post(PATH, { plan: 'monthly' }, { origin: preview }));
    expect(fromPreview.status).toBe(200);
    expect(calls[1].params.success_url).toBe(`${preview}/premium/activation?session_id={CHECKOUT_SESSION_ID}`);

    // Autre alias du même aperçu : l'origine est celle de la requête elle-même.
    const alias = 'https://docusur-git-premium-kayzen.vercel.app';
    const sameOrigin = await checkout.fetch(post(PATH, { plan: 'monthly' }, { origin: alias, url: `${alias}${PATH}` }));
    expect(sameOrigin.status).toBe(200);

    const other = await checkout.fetch(post(PATH, { plan: 'monthly' }, { origin: 'https://autre-projet.vercel.app' }));
    expect(other.status).toBe(403);
  });

  it('n’accepte que le site officiel sur un déploiement de production', async () => {
    mockCheckout();
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_URL', 'docusur-abc123-kayzen.vercel.app');
    const refused = ['http://localhost:8080', 'https://docusur-abc123-kayzen.vercel.app'];
    for (const origin of refused) {
      const response = await checkout.fetch(post(PATH, { plan: 'monthly' }, { origin, url: `${origin}${PATH}` }));
      expect(response.status).toBe(403);
    }
    expect((await checkout.fetch(post(PATH, { plan: 'monthly' }))).status).toBe(200);
  });

  it('refuse un corps invalide', async () => {
    const calls = mockCheckout();
    const bodies: unknown[] = [
      {},
      { plan: 'lifetime' },
      { plan: 7 },
      { plan: 'monthly', extra: true },
      { plan: ['monthly'] },
      ['monthly'],
      'monthly',
      null,
    ];
    for (const body of bodies) {
      const response = await checkout.fetch(post(PATH, body));
      expect(response.status).toBe(400);
      expect((await readJson(response)).code).toBe('invalid_request');
    }
    const notJson = await checkout.fetch(post(PATH, null, { raw: '{plan: monthly' }));
    expect(notJson.status).toBe(400);
    const empty = await checkout.fetch(post(PATH, null, { raw: '' }));
    expect(empty.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('refuse un corps qui n’est pas annoncé en JSON, ou trop volumineux', async () => {
    const calls = mockCheckout();
    const form = await checkout.fetch(
      post(PATH, null, { raw: 'plan=monthly', headers: { 'content-type': 'application/x-www-form-urlencoded' } }),
    );
    expect(form.status).toBe(415);
    const plain = await checkout.fetch(post(PATH, { plan: 'monthly' }, { headers: { 'content-type': 'text/plain' } }));
    expect(plain.status).toBe(415);

    const huge = await checkout.fetch(post(PATH, { plan: 'monthly', filler: 'x'.repeat(8 * 1024) }));
    expect(huge.status).toBe(413);
    expect((await readJson(huge)).code).toBe('invalid_request');
    expect(calls).toHaveLength(0);
  });

  it('répond server_error sans détail quand Stripe échoue', async () => {
    mockStripe(() => stripeError(400, 'parameter_invalid', 'No such price: price_secret_detail'));
    const response = await checkout.fetch(post(PATH, { plan: 'monthly' }));
    expect(response.status).toBe(502);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      error: 'Service momentanément indisponible. Réessayez plus tard.',
      code: 'server_error',
    });
    expect(text).not.toContain('price_secret_detail');
  });

  it('répond server_error si Stripe est injoignable, sans journaliser de secret', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error(`connexion refusée pour ${FAKE_SECRET_KEY}`)));
    const response = await checkout.fetch(post(PATH, { plan: 'monthly' }));
    expect(response.status).toBe(502);
    expect((await readJson(response)).code).toBe('server_error');
    expect(error.mock.calls.flat().join(' ')).not.toContain(FAKE_SECRET_KEY);
  });

  it('refuse une adresse de paiement qui ne serait pas en HTTPS', async () => {
    mockStripe(() => ({ body: { url: 'javascript:alert(1)' } }));
    const response = await checkout.fetch(post(PATH, { plan: 'monthly' }));
    expect(response.status).toBe(502);
  });

  it('limite le débit par client (10 demandes par minute)', async () => {
    mockCheckout();
    const headers = { 'x-real-ip': '198.51.100.7' };
    for (let index = 0; index < 10; index += 1) {
      const response = await checkout.fetch(post(PATH, { plan: 'monthly' }, { headers }));
      expect(response.status).toBe(200);
    }
    const blocked = await checkout.fetch(post(PATH, { plan: 'monthly' }, { headers }));
    expect(blocked.status).toBe(429);
    expect((await readJson(blocked)).code).toBe('rate_limited');
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);

    // Un autre client n'est pas affecté.
    const other = await checkout.fetch(post(PATH, { plan: 'monthly' }, { headers: { 'x-real-ip': '198.51.100.8' } }));
    expect(other.status).toBe(200);
  });
});
