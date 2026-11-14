// Client des fonctions /api (voir contract.ts). Seules trois informations
// partent vers le serveur : la formule choisie, l'identifiant de la session
// de paiement et la clé de licence. Jamais un fichier, jamais un nom de fichier.

import {
  API_ROUTES,
  type ApiErrorCode,
  type CheckoutRequest,
  type LicenceRequest,
  type LicenceResponse,
  type PortalRequest,
} from './contract';
import type { BillingPlan } from './plans';

/** Codes du contrat, plus deux cas propres au navigateur. */
export type PremiumErrorCode = ApiErrorCode | 'network' | 'bad_response';

const MESSAGES: Record<PremiumErrorCode, string> = {
  invalid_request: "La demande n'a pas été comprise par le service de licence. Rechargez la page puis réessayez.",
  invalid_licence: "Cette clé de licence n'est pas reconnue. Vérifiez qu'elle est complète, sans espace ni retour à la ligne.",
  not_paid: "Le paiement n'a pas été confirmé. Si vous venez de payer, patientez un instant puis réessayez.",
  inactive: "Cet abonnement n'est plus actif : il a été résilié, est impayé ou est arrivé à échéance.",
  not_configured: "Le paiement n'est pas encore ouvert.",
  rate_limited: 'Trop de demandes en peu de temps. Patientez une minute puis réessayez.',
  server_error: 'Le service de licence a rencontré une erreur. Réessayez dans quelques minutes.',
  network: 'Connexion impossible au service de licence. Vérifiez votre connexion à Internet puis réessayez.',
  bad_response: 'Le service de licence a renvoyé une réponse inattendue. Réessayez dans quelques minutes.',
};

const API_CODES: readonly ApiErrorCode[] = [
  'invalid_request', 'invalid_licence', 'not_paid', 'inactive', 'not_configured', 'rate_limited', 'server_error',
];

/** Message français, affichable tel quel, pour un code d'erreur. */
export function premiumErrorMessage(code: PremiumErrorCode): string {
  return MESSAGES[code] ?? MESSAGES.server_error;
}

export class PremiumApiError extends Error {
  readonly code: PremiumErrorCode;

  constructor(code: PremiumErrorCode) {
    super(premiumErrorMessage(code));
    this.name = 'PremiumApiError';
    this.code = code;
  }
}

/** Code d'une erreur quelconque : tout ce qui n'est pas reconnu est une panne du service. */
export function errorCodeOf(error: unknown): PremiumErrorCode {
  return error instanceof PremiumApiError ? error.code : 'server_error';
}

function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_CODES as readonly string[]).includes(value);
}

function field(data: unknown, key: string): unknown {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[key] : undefined;
}

/**
 * Code d'une réponse en échec. Une fonction absente (404 sans corps reconnu)
 * signifie que la vente n'est pas déployée : même message que `not_configured`.
 */
export function codeFromResponse(status: number, data: unknown): PremiumErrorCode {
  const code = field(data, 'code');
  if (isApiErrorCode(code)) return code;
  if (status === 404) return 'not_configured';
  if (status === 429) return 'rate_limited';
  return 'server_error';
}

export type Fetcher = typeof fetch;

/** POST JSON vers une route /api ; lève toujours une `PremiumApiError`. */
export async function postApi(route: string, body: unknown, fetcher: Fetcher = fetch): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw new PremiumApiError('network');
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) throw new PremiumApiError(codeFromResponse(response.status, data));
  if (data === null) throw new PremiumApiError('bad_response');
  return data;
}

/** N'accepte qu'une adresse HTTPS absolue : c'est vers elle que l'onglet est redirigé. */
export function safeRedirectUrl(value: unknown): string {
  if (typeof value !== 'string') throw new PremiumApiError('bad_response');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PremiumApiError('bad_response');
  }
  if (url.protocol !== 'https:') throw new PremiumApiError('bad_response');
  return url.toString();
}

/** Adresse de la page de paiement Stripe pour la formule choisie. */
export async function startCheckout(plan: BillingPlan, fetcher?: Fetcher): Promise<string> {
  const request: CheckoutRequest = { plan };
  return safeRedirectUrl(field(await postApi(API_ROUTES.checkout, request, fetcher), 'url'));
}

/** Adresse du portail client Stripe (moyen de paiement, factures, résiliation). */
export async function openPortal(licenceKey: string, fetcher?: Fetcher): Promise<string> {
  const request: PortalRequest = { licenceKey };
  return safeRedirectUrl(field(await postApi(API_ROUTES.portal, request, fetcher), 'url'));
}

/** Clé de licence et droit d'usage, depuis une session de paiement ou une clé. */
export async function fetchLicence(request: LicenceRequest, fetcher?: Fetcher): Promise<LicenceResponse> {
  const data = await postApi(API_ROUTES.licence, request, fetcher);
  const licenceKey = field(data, 'licenceKey');
  const token = field(data, 'token');
  if (typeof licenceKey !== 'string' || !licenceKey || typeof token !== 'string' || !token) {
    throw new PremiumApiError('bad_response');
  }
  return { licenceKey, token };
}
