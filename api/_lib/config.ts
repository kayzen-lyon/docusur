// Configuration du service Premium. Les secrets ne viennent QUE des variables
// d'environnement ; tant qu'il en manque une, le service reste inactif
// (réponse `not_configured`, HTTP 503).

import type { BillingPlan } from '../../src/lib/premium/plans.js';
import { loadSigningKeys, type SigningKeys } from './tokens.js';

export type Env = Readonly<Record<string, string | undefined>>;

export interface PremiumConfig {
  stripeSecretKey: string;
  prices: Readonly<Record<BillingPlan, string>>;
  keys: SigningKeys;
}

/** Clé secrète (sk_) ou clé restreinte (rk_), en mode test ou réel. */
const SECRET_KEY_PATTERN = /^(sk|rk)_(test|live)_[A-Za-z0-9]{10,250}$/;
const PRICE_ID_PATTERN = /^price_[A-Za-z0-9]{8,96}$/;

function read(env: Env, name: string, pattern: RegExp): string | null {
  const value = (env[name] ?? '').trim();
  return pattern.test(value) ? value : null;
}

/**
 * Renvoie la configuration complète, ou `null` si une variable manque ou est
 * mal formée. Seuls les NOMS des variables fautives sont journalisés, jamais
 * leur valeur.
 */
export function loadConfig(env: Env = process.env): PremiumConfig | null {
  const stripeSecretKey = read(env, 'STRIPE_SECRET_KEY', SECRET_KEY_PATTERN);
  const monthly = read(env, 'STRIPE_PRICE_MONTHLY', PRICE_ID_PATTERN);
  const yearly = read(env, 'STRIPE_PRICE_YEARLY', PRICE_ID_PATTERN);
  const keys = loadSigningKeys(env.LICENCE_PRIVATE_KEY ?? '');

  if (stripeSecretKey && monthly && yearly && keys) {
    return { stripeSecretKey, prices: { monthly, yearly }, keys };
  }

  const missing = [
    stripeSecretKey ? null : 'STRIPE_SECRET_KEY',
    monthly ? null : 'STRIPE_PRICE_MONTHLY',
    yearly ? null : 'STRIPE_PRICE_YEARLY',
    keys ? null : 'LICENCE_PRIVATE_KEY',
  ].filter((name) => name !== null);
  console.warn(`[premium] service inactif, variables absentes ou invalides : ${missing.join(', ')}`);
  return null;
}
