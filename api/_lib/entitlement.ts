// Du statut d'un abonnement Stripe au droit d'usage signé.

import {
  ENTITLEMENT_GRACE_SECONDS,
  ENTITLEMENT_MAX_SECONDS,
  type LicenceResponse,
} from '../../src/lib/premium/contract.js';
import type { SigningKeys } from './tokens.js';
import { issueEntitlement } from './tokens.js';
import { ApiError } from './http.js';
import type { SubscriptionInfo } from './stripe.js';

/** Seuls ces statuts Stripe ouvrent droit à Premium. */
const ACTIVE_STATUSES: readonly string[] = ['active', 'trialing'];

/**
 * Fin de validité du droit d'usage :
 * min(fin de période payée + délai de grâce, maintenant + durée maximale).
 * Si Stripe ne donne pas de fin de période, seul le délai de grâce est accordé.
 */
export function entitlementExpiry(periodEnd: number | null, now: number): number {
  const paidUntil = periodEnd ?? now;
  return Math.min(paidUntil + ENTITLEMENT_GRACE_SECONDS, now + ENTITLEMENT_MAX_SECONDS);
}

/** Lève `inactive` si l'abonnement n'ouvre pas (ou plus) droit à Premium. */
export function assertActive(subscription: SubscriptionInfo, now: number): void {
  const expired = entitlementExpiry(subscription.periodEnd, now) <= now;
  if (!ACTIVE_STATUSES.includes(subscription.status) || expired) throw new ApiError('inactive');
}

export function buildLicenceResponse(
  subscription: SubscriptionInfo,
  licenceKey: string,
  keys: SigningKeys,
  now: number,
): LicenceResponse {
  const token = issueEntitlement(
    { sub: subscription.id, plan: subscription.plan, now, exp: entitlementExpiry(subscription.periodEnd, now) },
    keys.privateKey,
  );
  return { licenceKey, token };
}
