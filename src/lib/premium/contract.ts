// Contrat entre l'application (navigateur) et les fonctions /api (fonctions Premium).
// Ce fichier ne contient que des types et des constantes : il est importé
// des deux côtés et ne doit dépendre ni du DOM ni de Node.
//
// Principe : pas de compte, pas de base de données. Stripe est la seule
// source de vérité sur les abonnements.
//
// 1. POST /api/checkout { plan }            → { url } (page de paiement Stripe)
// 2. Retour sur /premium/activation?session_id=…
//    POST /api/licence { sessionId }        → { licenceKey, token }
// 3. Renouvellement périodique, ou activation sur un autre appareil :
//    POST /api/licence { licenceKey }       → { licenceKey, token }
// 4. POST /api/portal { licenceKey }        → { url } (portail client Stripe)
//
// Signature : ECDSA P-256 / SHA-256, signature brute r||s (64 octets, format
// IEEE P1363, celui de WebCrypto). Le serveur signe avec la clé privée
// LICENCE_PRIVATE_KEY (PKCS#8, base64) ; le navigateur vérifie, y compris hors
// ligne, avec la clé publique VITE_LICENCE_PUBLIC_KEY (SPKI, base64).
//
// Jeton signé : PREFIXE + '.' + base64url(JSON du contenu) + '.' + base64url(signature)
// La signature porte sur les octets UTF-8 du segment base64url du contenu.

import type { BillingPlan } from './plans.js';

export const LICENCE_KEY_PREFIX = 'DS1';
export const ENTITLEMENT_PREFIX = 'DE1';

/** Clé de licence : durable, remise au client, identifie son abonnement Stripe. */
export interface LicenceKeyPayload {
  v: 1;
  typ: 'licence';
  /** Identifiant de l'abonnement Stripe (sub_…). */
  sub: string;
  /** Identifiant du client Stripe (cus_…). */
  cus: string;
  /** Date d'émission, en secondes Unix. */
  iat: number;
}

/** Droit d'usage : courte durée, renouvelé tant que l'abonnement est actif. */
export interface EntitlementPayload {
  v: 1;
  typ: 'entitlement';
  sub: string;
  plan: BillingPlan;
  iat: number;
  /** Fin de validité, en secondes Unix. */
  exp: number;
}

/** Durée maximale d'un droit d'usage : au-delà, l'appareil doit revérifier en ligne. */
export const ENTITLEMENT_MAX_SECONDS = 14 * 24 * 3600;
/** Délai de grâce après la fin de période payée (retard de prélèvement). */
export const ENTITLEMENT_GRACE_SECONDS = 2 * 24 * 3600;
/** Âge à partir duquel l'application tente un renouvellement silencieux. */
export const ENTITLEMENT_REFRESH_AFTER_SECONDS = 24 * 3600;

export interface CheckoutRequest {
  plan: BillingPlan;
}
export interface CheckoutResponse {
  url: string;
}

export type LicenceRequest = { sessionId: string } | { licenceKey: string };
export interface LicenceResponse {
  licenceKey: string;
  token: string;
}

export interface PortalRequest {
  licenceKey: string;
}
export interface PortalResponse {
  url: string;
}

export type ApiErrorCode =
  | 'invalid_request' // corps mal formé ou champ manquant
  | 'invalid_licence' // clé de licence illisible ou signature fausse
  | 'not_paid' // session de paiement non réglée
  | 'inactive' // abonnement résilié, impayé ou expiré
  | 'not_configured' // variables d'environnement Stripe absentes
  | 'rate_limited'
  | 'server_error';

export interface ApiErrorResponse {
  error: string; // message en français, affichable tel quel
  code: ApiErrorCode;
}

export const API_ROUTES = {
  checkout: '/api/checkout',
  licence: '/api/licence',
  portal: '/api/portal',
} as const;

/** Clé de stockage local de la licence sur l'appareil. */
export const LICENCE_STORAGE_KEY = 'docusur:licence';
