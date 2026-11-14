// Enveloppe commune des routes /api. Ordre des contrôles : méthode, origine,
// débit, configuration, corps. Toute erreur imprévue devient `server_error`
// sans détail ; rien de secret n'est écrit dans les journaux.

import { loadConfig, type PremiumConfig } from './config.js';
import { ApiError, allowedOrigin, clientId, errorResponse, readJsonBody } from './http.js';
import { createRateLimiter } from './rateLimit.js';
import { StripeError } from './stripe.js';

export interface RouteContext<Body> {
  config: PremiumConfig;
  body: Body;
  /** Origine vérifiée de l'appelant : base des adresses de retour. */
  siteOrigin: string;
  /** Heure de la requête, en secondes Unix. */
  now: number;
}

export interface RouteOptions<Body> {
  name: string;
  /** Requêtes acceptées par minute et par client, sur une même instance. */
  maxPerMinute: number;
  /** Valide le corps ; renvoie `null` s'il n'est pas conforme au contrat. */
  parse(body: unknown): Body | null;
  handle(context: RouteContext<Body>): Promise<Response>;
}

export type FetchHandler = (request: Request) => Promise<Response>;

function logFailure(route: string, error: unknown): void {
  // Uniquement des codes : ni message libre, ni identifiant, ni secret.
  if (error instanceof StripeError) {
    console.error(`[premium] ${route} : échec Stripe (statut ${error.status}, ${error.type} ${error.code})`);
    return;
  }
  const kind = error instanceof Error ? error.name : typeof error;
  console.error(`[premium] ${route} : erreur interne (${kind})`);
}

function toErrorResponse(route: string, error: unknown): Response {
  if (error instanceof ApiError) return errorResponse(error);
  logFailure(route, error);
  return errorResponse(new ApiError('server_error', error instanceof StripeError ? 502 : 500));
}

export function createHandler<Body>(options: RouteOptions<Body>): FetchHandler {
  const limiter = createRateLimiter(options.maxPerMinute);

  return async function handler(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return errorResponse(new ApiError('invalid_request', 405), { Allow: 'POST' });
    }
    const siteOrigin = allowedOrigin(request);
    if (!siteOrigin) return errorResponse(new ApiError('invalid_request', 403));

    const retryAfter = limiter.hit(clientId(request), Date.now());
    if (retryAfter > 0) {
      return errorResponse(new ApiError('rate_limited'), { 'Retry-After': String(retryAfter) });
    }

    const config = loadConfig();
    if (!config) return errorResponse(new ApiError('not_configured'));

    try {
      const body = options.parse(await readJsonBody(request));
      if (body === null) throw new ApiError('invalid_request');
      return await options.handle({ config, body, siteOrigin, now: Math.floor(Date.now() / 1000) });
    } catch (error) {
      return toErrorResponse(options.name, error);
    }
  };
}
