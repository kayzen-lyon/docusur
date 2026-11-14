// POST /api/licence → { licenceKey, token }
//
//   { sessionId }  : retour de paiement. La session doit être réglée et son
//                    abonnement actif ; la clé de licence est alors émise.
//   { licenceKey } : renouvellement du droit d'usage, ou activation sur un
//                    autre appareil. La signature de la clé est vérifiée, puis
//                    l'état de l'abonnement est relu chez Stripe.

import type { LicenceRequest } from '../src/lib/premium/contract.js';
import type { PremiumConfig } from './_lib/config.js';
import { assertActive, buildLicenceResponse } from './_lib/entitlement.js';
import { createHandler, type RouteContext } from './_lib/handler.js';
import { ApiError, jsonResponse } from './_lib/http.js';
import {
  APP_TAG,
  LICENCE_METADATA_KEY,
  StripeError,
  retrieveCheckoutSession,
  retrieveSubscription,
  storeLicenceKey,
  type SubscriptionInfo,
} from './_lib/stripe.js';
import { issueLicenceKey, verifyLicenceKey } from './_lib/tokens.js';
import { CUSTOMER_ID_PATTERN, SUBSCRIPTION_ID_PATTERN, parseLicenceBody } from './_lib/validate.js';

/** États de paiement d'une session réglée (le second : essai gratuit ou remise totale). */
const PAID_STATUSES: readonly string[] = ['paid', 'no_payment_required'];

/** Exécute un appel Stripe ; un objet introuvable devient l'erreur de contrat indiquée. */
async function orWhenMissing<T>(code: 'invalid_request' | 'inactive', request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof StripeError && error.notFound) throw new ApiError(code);
    throw error;
  }
}

/**
 * Renvoie la clé déjà inscrite sur l'abonnement si elle est valide, sinon en
 * émet une et l'inscrit dans les métadonnées Stripe : recharger la page
 * d'activation redonne ainsi la même clé.
 */
async function licenceKeyFor(subscription: SubscriptionInfo, config: PremiumConfig, now: number): Promise<string> {
  const stored = subscription.metadata[LICENCE_METADATA_KEY];
  const known = stored ? verifyLicenceKey(stored, config.keys.publicKey) : null;
  if (stored && known?.sub === subscription.id && known.cus === subscription.customer) return stored;

  const licenceKey = issueLicenceKey({ sub: subscription.id, cus: subscription.customer, now }, config.keys.privateKey);
  try {
    await storeLicenceKey(config.stripeSecretKey, subscription.id, licenceKey);
  } catch (error) {
    // Le client a payé : il reçoit sa clé même si la copie chez Stripe échoue.
    const status = error instanceof StripeError ? error.status : 0;
    console.error(`[premium] licence : clé non inscrite dans les métadonnées Stripe (statut ${status})`);
  }
  return licenceKey;
}

async function fromSession(sessionId: string, { config, now }: RouteContext<LicenceRequest>): Promise<Response> {
  const session = await orWhenMissing('invalid_request', () => retrieveCheckoutSession(config.stripeSecretKey, sessionId));
  const subscription = session.subscription;
  if (session.status !== 'complete' || !PAID_STATUSES.includes(session.paymentStatus)) throw new ApiError('not_paid');
  // Une session d'un autre produit du même compte Stripe n'ouvre aucun droit.
  const isOurs =
    session.mode === 'subscription' &&
    subscription !== null &&
    subscription.metadata.app === APP_TAG &&
    SUBSCRIPTION_ID_PATTERN.test(subscription.id) &&
    CUSTOMER_ID_PATTERN.test(subscription.customer);
  if (!isOurs || !subscription) throw new ApiError('invalid_request');

  assertActive(subscription, now);
  const licenceKey = await licenceKeyFor(subscription, config, now);
  return jsonResponse(buildLicenceResponse(subscription, licenceKey, config.keys, now));
}

async function fromLicenceKey(licenceKey: string, { config, now }: RouteContext<LicenceRequest>): Promise<Response> {
  const licence = verifyLicenceKey(licenceKey, config.keys.publicKey);
  if (!licence) throw new ApiError('invalid_licence');

  const subscription = await orWhenMissing('inactive', () => retrieveSubscription(config.stripeSecretKey, licence.sub));
  if (subscription.id !== licence.sub || subscription.customer !== licence.cus) throw new ApiError('invalid_licence');

  assertActive(subscription, now);
  return jsonResponse(buildLicenceResponse(subscription, licenceKey, config.keys, now));
}

const handler = createHandler<LicenceRequest>({
  name: 'licence',
  maxPerMinute: 20,
  parse: parseLicenceBody,
  handle(context) {
    const { body } = context;
    return 'sessionId' in body ? fromSession(body.sessionId, context) : fromLicenceKey(body.licenceKey, context);
  },
});

export default { fetch: handler };
