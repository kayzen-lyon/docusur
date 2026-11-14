// Magasin de l'état Premium, compatible `useSyncExternalStore`.
//
// Drapeau absent : l'état est figé (offre désactivée), rien n'est lu dans le
// stockage local et aucun appel réseau n'est émis.
// Drapeau activé : la licence enregistrée est vérifiée localement, renouvelée
// en ligne quand elle a plus d'un jour, et suivie entre onglets (événement
// `storage`).

import { LICENCE_STORAGE_KEY, type LicenceRequest } from './contract';
import {
  activateLicence,
  clearStoredLicence,
  evaluateLicence,
  readStoredLicence,
  refreshLicence,
  type ActivationResult,
  type LicenceStatus,
} from './licence';
import { isPremiumEnabled, type BillingPlan } from './plans';

export interface PremiumSnapshot {
  /** L'offre Premium est-elle ouverte sur ce déploiement ? */
  enabled: boolean;
  /** Un droit d'usage valide est-il présent sur cet appareil ? */
  premium: boolean;
  plan: BillingPlan | null;
  /** Fin de validité du droit d'usage, en millisecondes Unix. */
  expiresAt: number | null;
  /** Vrai tant que la licence enregistrée n'a pas été vérifiée. */
  loading: boolean;
  /** Clé enregistrée sur l'appareil (présente même si le droit d'usage a expiré). */
  licenceKey: string | null;
}

const DISABLED: PremiumSnapshot = {
  enabled: false, premium: false, plan: null, expiresAt: null, loading: false, licenceKey: null,
};
const LOADING: PremiumSnapshot = { ...DISABLED, enabled: true, loading: true };

/** Délai minimal entre deux tentatives de renouvellement qui ont échoué. */
const REFRESH_RETRY_MS = 10 * 60 * 1000;
/** `setTimeout` ne dépasse pas 2^31 − 1 ms. */
const MAX_TIMER_MS = 2_147_000_000;

type Listener = () => void;

const listeners = new Set<Listener>();
let state: PremiumSnapshot = LOADING;
let generation = 0;
let started = false;
let lastRefreshAttempt = 0;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

function publish(next: PremiumSnapshot): void {
  const same = next.premium === state.premium && next.plan === state.plan && next.expiresAt === state.expiresAt
    && next.loading === state.loading && next.licenceKey === state.licenceKey;
  if (same) return;
  state = next;
  listeners.forEach((listener) => listener());
}

function toSnapshot(status: LicenceStatus): PremiumSnapshot {
  return {
    enabled: true,
    premium: status.premium,
    plan: status.plan,
    expiresAt: status.expiresAt,
    loading: false,
    licenceKey: status.licenceKey,
  };
}

/** À l'échéance du droit d'usage, l'état est recalculé sans attendre une action. */
function scheduleExpiry(expiresAt: number | null): void {
  if (expiryTimer !== undefined) clearTimeout(expiryTimer);
  expiryTimer = undefined;
  if (expiresAt === null) return;
  const delay = expiresAt - Date.now() + 1000;
  if (delay > 0 && delay < MAX_TIMER_MS) expiryTimer = setTimeout(() => void sync(), delay);
}

async function tryRefresh(): Promise<boolean> {
  const stored = readStoredLicence();
  if (!stored || Date.now() - lastRefreshAttempt < REFRESH_RETRY_MS) return false;
  const outcome = await refreshLicence(stored);
  // Hors ligne, aucune tentative n'a eu lieu : on réessaiera dès le retour du réseau.
  if (outcome !== 'offline') lastRefreshAttempt = Date.now();
  return outcome === 'refreshed' || outcome === 'revoked';
}

/** Relit et vérifie la licence enregistrée, puis tente au besoin un renouvellement. */
async function sync(allowRefresh = true): Promise<void> {
  if (!isPremiumEnabled()) return;
  const run = ++generation;
  try {
    const status = await evaluateLicence();
    if (run !== generation) return;
    publish(toSnapshot(status));
    scheduleExpiry(status.expiresAt);
    if (allowRefresh && status.refreshDue && (await tryRefresh())) await sync(false);
  } catch {
    // Vérification impossible (WebCrypto indisponible…) : l'offre gratuite s'applique.
    if (run === generation) publish({ ...LOADING, loading: false });
  }
}

function onStorage(event: StorageEvent): void {
  if (event.key === null || event.key === LICENCE_STORAGE_KEY) void sync();
}

function onOnline(): void {
  void sync();
}

function onVisible(): void {
  if (document.visibilityState === 'visible') void sync();
}

function start(): void {
  if (started || !isPremiumEnabled() || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('storage', onStorage);
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  void sync();
}

function stop(): void {
  if (!started) return;
  started = false;
  window.removeEventListener('storage', onStorage);
  window.removeEventListener('online', onOnline);
  document.removeEventListener('visibilitychange', onVisible);
  if (expiryTimer !== undefined) clearTimeout(expiryTimer);
  expiryTimer = undefined;
}

/** Abonnement (compatible `useSyncExternalStore`). Suit aussi les autres onglets. */
export function subscribePremium(listener: Listener): () => void {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

export function getPremiumSnapshot(): PremiumSnapshot {
  return isPremiumEnabled() ? state : DISABLED;
}

export function getPremiumServerSnapshot(): PremiumSnapshot {
  return isPremiumEnabled() ? LOADING : DISABLED;
}

/** Active Premium (retour de paiement ou clé saisie) puis met l'état à jour. */
export async function activatePremium(request: LicenceRequest): Promise<ActivationResult> {
  const result = await activateLicence(request);
  if (result.ok) {
    lastRefreshAttempt = Date.now();
    await sync(false);
  }
  return result;
}

/** Retire la licence de cet appareil. L'abonnement lui-même n'est pas résilié. */
export async function removePremiumLicence(): Promise<void> {
  clearStoredLicence();
  await sync(false);
}

/** Force une nouvelle vérification (page « Espace Premium »). */
export function refreshPremiumState(): Promise<void> {
  lastRefreshAttempt = 0;
  return sync();
}

/** Oublie l'état en mémoire (tests). */
export function resetPremiumStore(): void {
  stop();
  listeners.clear();
  generation += 1;
  lastRefreshAttempt = 0;
  state = LOADING;
}
