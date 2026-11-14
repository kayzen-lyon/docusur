// Client Stripe minimal : API REST appelée avec `fetch`, corps
// `application/x-www-form-urlencoded`, sans dépendance npm.
//
// Les réponses de Stripe sont des données externes : seuls les champs utiles
// sont lus, et leur type est vérifié avant usage.

import type { BillingPlan } from '../../src/lib/premium/plans.js';
import { isRecord } from './validate.js';

const API_BASE = 'https://api.stripe.com/v1';
const TIMEOUT_MS = 10_000;

/** Étiquette posée sur les abonnements créés par DocuSûr, pour les reconnaître. */
export const APP_TAG = 'docusur';
/** Métadonnée de l'abonnement où l'éditeur retrouve la clé de licence du client. */
export const LICENCE_METADATA_KEY = 'docusur_licence_key';

/** Échec d'un appel Stripe. Ne porte ni message ni identifiant : rien à fuiter. */
export class StripeError extends Error {
  readonly status: number;
  readonly type: string;
  readonly code: string;

  constructor(status: number, type: string, code: string) {
    super(`stripe ${status} ${type} ${code}`.trim());
    this.name = 'StripeError';
    this.status = status;
    this.type = type;
    this.code = code;
  }

  /** L'objet demandé n'existe pas (ou plus) chez Stripe. */
  get notFound(): boolean {
    return this.status === 404 || this.code === 'resource_missing';
  }
}

export interface SubscriptionInfo {
  id: string;
  customer: string;
  status: string;
  /** Fin de la période payée, en secondes Unix (`null` si Stripe ne la donne pas). */
  periodEnd: number | null;
  plan: BillingPlan;
  metadata: Readonly<Record<string, string>>;
}

export interface CheckoutSessionInfo {
  mode: string;
  status: string;
  paymentStatus: string;
  subscription: SubscriptionInfo | null;
}

type Params = Readonly<Record<string, string>>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Identifiant d'un objet Stripe, qu'il soit donné seul ou sous forme développée. */
function idOf(value: unknown): string {
  return isRecord(value) ? text(value.id) : text(value);
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

async function call(secretKey: string, method: 'GET' | 'POST', path: string, params: Params = {}): Promise<Record<string, unknown>> {
  const encoded = new URLSearchParams(params).toString();
  const url = method === 'GET' && encoded ? `${API_BASE}${path}?${encoded}` : `${API_BASE}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: method === 'POST' ? encoded : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Panne réseau ou délai dépassé : l'erreur d'origine n'est pas propagée.
    throw new StripeError(0, 'network', '');
  }
  const payload = parseJson(await response.text());
  if (!response.ok || !isRecord(payload)) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
    throw new StripeError(response.status, text(error.type) || 'unknown', text(error.code));
  }
  return payload;
}

function periodEndOf(subscription: Record<string, unknown>, firstItem: Record<string, unknown>): number | null {
  // Selon la version de l'API Stripe, la fin de période est portée par
  // l'abonnement ou par chacune de ses lignes.
  const value = subscription.current_period_end ?? firstItem.current_period_end;
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : null;
}

function metadataOf(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

function toSubscription(raw: unknown): SubscriptionInfo | null {
  if (!isRecord(raw) || !text(raw.id)) return null;
  const items = isRecord(raw.items) && Array.isArray(raw.items.data) ? raw.items.data : [];
  const firstItem: Record<string, unknown> = isRecord(items[0]) ? items[0] : {};
  const price = isRecord(firstItem.price) ? firstItem.price : {};
  const recurring = isRecord(price.recurring) ? price.recurring : {};
  return {
    id: text(raw.id),
    customer: idOf(raw.customer),
    status: text(raw.status),
    periodEnd: periodEndOf(raw, firstItem),
    plan: recurring.interval === 'year' ? 'yearly' : 'monthly',
    metadata: metadataOf(raw.metadata),
  };
}

function httpsUrl(value: unknown): string {
  const url = text(value);
  if (!url.startsWith('https://')) throw new StripeError(502, 'unexpected_response', '');
  return url;
}

export async function createCheckoutSession(
  secretKey: string,
  input: { priceId: string; siteOrigin: string },
): Promise<string> {
  const session = await call(secretKey, 'POST', '/checkout/sessions', {
    mode: 'subscription',
    'line_items[0][price]': input.priceId,
    'line_items[0][quantity]': '1',
    success_url: `${input.siteOrigin}/premium/activation?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.siteOrigin}/tarifs`,
    locale: 'fr',
    'subscription_data[metadata][app]': APP_TAG,
  });
  return httpsUrl(session.url);
}

export async function retrieveCheckoutSession(secretKey: string, sessionId: string): Promise<CheckoutSessionInfo> {
  const session = await call(secretKey, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    'expand[]': 'subscription',
  });
  return {
    mode: text(session.mode),
    status: text(session.status),
    paymentStatus: text(session.payment_status),
    subscription: toSubscription(session.subscription),
  };
}

export async function retrieveSubscription(secretKey: string, subscriptionId: string): Promise<SubscriptionInfo> {
  const raw = await call(secretKey, 'GET', `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  const subscription = toSubscription(raw);
  if (!subscription) throw new StripeError(502, 'unexpected_response', '');
  return subscription;
}

/** Inscrit la clé de licence dans les métadonnées de l'abonnement Stripe. */
export async function storeLicenceKey(secretKey: string, subscriptionId: string, licenceKey: string): Promise<void> {
  await call(secretKey, 'POST', `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    [`metadata[${LICENCE_METADATA_KEY}]`]: licenceKey,
  });
}

export async function createPortalSession(
  secretKey: string,
  input: { customer: string; returnUrl: string },
): Promise<string> {
  const session = await call(secretKey, 'POST', '/billing_portal/sessions', {
    customer: input.customer,
    return_url: input.returnUrl,
    locale: 'fr',
  });
  return httpsUrl(session.url);
}
