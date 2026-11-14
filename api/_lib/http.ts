// Utilitaires HTTP communs aux routes /api : réponses JSON, erreurs du
// contrat, contrôle de l'origine, lecture bornée du corps.

import type { ApiErrorCode, ApiErrorResponse } from '../../src/lib/premium/contract.js';
import type { Env } from './config.js';

export const PRODUCTION_ORIGIN = 'https://docusur.kayzen-lyon.com';
/** Taille maximale d'un corps de requête : une clé de licence tient en moins de 1 Ko. */
export const MAX_BODY_BYTES = 4 * 1024;

const LOCAL_ORIGIN_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/** Messages affichables tels quels par l'application : aucun détail interne. */
const MESSAGES: Record<ApiErrorCode, string> = {
  invalid_request: 'Requête invalide.',
  invalid_licence: 'Clé de licence invalide.',
  not_paid: "Le paiement n'a pas été confirmé.",
  inactive: "L'abonnement n'est plus actif.",
  not_configured: "L'offre Premium n'est pas encore disponible.",
  rate_limited: 'Trop de demandes. Réessayez dans une minute.',
  server_error: 'Service momentanément indisponible. Réessayez plus tard.',
};

const DEFAULT_STATUS: Record<ApiErrorCode, number> = {
  invalid_request: 400,
  invalid_licence: 401,
  not_paid: 402,
  inactive: 403,
  not_configured: 503,
  rate_limited: 429,
  server_error: 500,
};

/** Erreur prévue par le contrat : elle devient telle quelle la réponse HTTP. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, status: number = DEFAULT_STATUS[code]) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

const BASE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...extraHeaders } });
}

export function errorResponse(error: ApiError, extraHeaders: Record<string, string> = {}): Response {
  const body: ApiErrorResponse = { error: MESSAGES[error.code], code: error.code };
  return jsonResponse(body, error.status, extraHeaders);
}

function requestHost(request: Request): string | null {
  try {
    return new URL(request.url).host;
  } catch {
    return null;
  }
}

/**
 * Renvoie l'origine de l'appelant si elle est autorisée, sinon `null`.
 *
 * - Le site de production est toujours accepté.
 * - Sur un déploiement de PRODUCTION, rien d'autre n'est accepté.
 * - Ailleurs (aperçu Vercel, `vercel dev`) : les adresses `*.vercel.app` du
 *   déploiement lui-même, et `localhost`.
 *
 * L'origine retenue sert aussi de base aux adresses de retour de Stripe :
 * elle ne doit jamais pouvoir désigner un site tiers.
 */
export function allowedOrigin(request: Request, env: Env = process.env): string | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  if (origin === PRODUCTION_ORIGIN) return origin;
  if (env.VERCEL_ENV === 'production') return null;

  const host = requestHost(request);
  const previewHosts = [env.VERCEL_URL, env.VERCEL_BRANCH_URL, host].filter(
    (candidate): candidate is string => typeof candidate === 'string' && candidate.endsWith('.vercel.app'),
  );
  if (previewHosts.some((candidate) => origin === `https://${candidate}`)) return origin;
  return LOCAL_ORIGIN_PATTERN.test(origin) ? origin : null;
}

/** Adresse du client vue par Vercel ; sert uniquement à la limitation de débit. */
export function clientId(request: Request): string {
  const realIp = request.headers.get('x-real-ip');
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0];
  return (realIp ?? forwarded ?? 'inconnu').trim().slice(0, 64);
}

async function readLimitedText(request: Request, maxBytes: number): Promise<string> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ApiError('invalid_request', 413);
    }
    chunks.push(value);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new ApiError('invalid_request');
  }
}

/** Lit un corps JSON de quelques Ko au plus. Lève `invalid_request` sinon. */
export async function readJsonBody(request: Request, maxBytes: number = MAX_BODY_BYTES): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(contentType)) throw new ApiError('invalid_request', 415);

  const declared = Number(request.headers.get('content-length') ?? '0');
  if (!Number.isFinite(declared) || declared > maxBytes) throw new ApiError('invalid_request', 413);

  const text = await readLimitedText(request, maxBytes);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError('invalid_request');
  }
}
