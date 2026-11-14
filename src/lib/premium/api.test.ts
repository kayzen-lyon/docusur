import { describe, expect, it, vi } from 'vitest';
import {
  PremiumApiError,
  codeFromResponse,
  errorCodeOf,
  fetchLicence,
  openPortal,
  postApi,
  premiumErrorMessage,
  safeRedirectUrl,
  startCheckout,
  type PremiumErrorCode,
} from './api';
import { jsonResponse } from './test-helpers';

const asFetch = (fn: unknown) => fn as typeof fetch;

async function codeOf(promise: Promise<unknown>): Promise<PremiumErrorCode | 'aucune erreur'> {
  try {
    await promise;
    return 'aucune erreur';
  } catch (error) {
    expect(error).toBeInstanceOf(PremiumApiError);
    return errorCodeOf(error);
  }
}

describe('messages', () => {
  it('dit que le paiement n\'est pas encore ouvert quand Stripe n\'est pas configuré', () => {
    expect(premiumErrorMessage('not_configured')).toBe("Le paiement n'est pas encore ouvert.");
  });

  it('a un message français pour chaque code', () => {
    const codes: PremiumErrorCode[] = [
      'invalid_request', 'invalid_licence', 'not_paid', 'inactive', 'not_configured', 'rate_limited', 'server_error', 'network', 'bad_response',
    ];
    const messages = codes.map(premiumErrorMessage);
    expect(new Set(messages).size).toBe(codes.length);
    for (const message of messages) expect(message).toMatch(/[.…]$/);
    expect(premiumErrorMessage('inconnu' as PremiumErrorCode)).toBe(premiumErrorMessage('server_error'));
  });

  it('déduit le code d\'une réponse en échec', () => {
    expect(codeFromResponse(403, { error: 'x', code: 'inactive' })).toBe('inactive');
    expect(codeFromResponse(404, null)).toBe('not_configured');
    expect(codeFromResponse(429, '<html>')).toBe('rate_limited');
    expect(codeFromResponse(500, { code: 'autre' })).toBe('server_error');
    expect(errorCodeOf(new Error('x'))).toBe('server_error');
  });
});

describe('postApi', () => {
  it('envoie du JSON en POST, sans cache, et rend le corps', async () => {
    const fetcher = vi.fn(async () => jsonResponse(200, { url: 'https://checkout.stripe.com/c/pay/x' }));
    expect(await startCheckout('yearly', asFetch(fetcher))).toBe('https://checkout.stripe.com/c/pay/x');
    const [route, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(route).toBe('/api/checkout');
    expect(init).toMatchObject({ method: 'POST', cache: 'no-store', credentials: 'same-origin' });
    expect(JSON.parse(String(init.body))).toEqual({ plan: 'yearly' });
  });

  it('traduit une panne réseau, un refus du serveur et une réponse illisible', async () => {
    expect(await codeOf(postApi('/api/checkout', {}, asFetch(async () => { throw new TypeError('offline'); })))).toBe('network');
    expect(await codeOf(postApi('/api/checkout', {}, asFetch(async () => jsonResponse(503, { error: 'x', code: 'not_configured' }))))).toBe('not_configured');
    expect(await codeOf(postApi('/api/checkout', {}, asFetch(async () => jsonResponse(404, null))))).toBe('not_configured');
    const html = { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } };
    expect(await codeOf(postApi('/api/checkout', {}, asFetch(async () => html)))).toBe('bad_response');
  });
});

describe('réponses', () => {
  it("n'accepte qu'une adresse HTTPS absolue pour la redirection", () => {
    expect(safeRedirectUrl('https://billing.stripe.com/p/session/x')).toBe('https://billing.stripe.com/p/session/x');
    for (const bad of ['javascript:alert(1)', 'http://example.com', '/premium', '', undefined, 12]) {
      expect(() => safeRedirectUrl(bad)).toThrow(PremiumApiError);
    }
  });

  it('refuse une réponse de paiement ou de portail sans adresse valide', async () => {
    expect(await codeOf(startCheckout('monthly', asFetch(async () => jsonResponse(200, {}))))).toBe('bad_response');
    expect(await codeOf(openPortal('DS1.a.b', asFetch(async () => jsonResponse(200, { url: 'javascript:void(0)' }))))).toBe('bad_response');
  });

  it("n'envoie au portail que la clé de licence", async () => {
    const fetcher = vi.fn(async () => jsonResponse(200, { url: 'https://billing.stripe.com/p/session/x' }));
    await openPortal('DS1.a.b', asFetch(fetcher));
    const [route, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(route).toBe('/api/portal');
    expect(JSON.parse(String(init.body))).toEqual({ licenceKey: 'DS1.a.b' });
  });

  it('exige licenceKey et token dans la réponse de licence', async () => {
    expect(await fetchLicence({ licenceKey: 'DS1.a.b' }, asFetch(async () => jsonResponse(200, { licenceKey: 'DS1.a.b', token: 'DE1.a.b' }))))
      .toEqual({ licenceKey: 'DS1.a.b', token: 'DE1.a.b' });
    expect(await codeOf(fetchLicence({ licenceKey: 'DS1.a.b' }, asFetch(async () => jsonResponse(200, { licenceKey: 'DS1.a.b' }))))).toBe('bad_response');
  });
});
