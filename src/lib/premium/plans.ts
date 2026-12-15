// Offres de DocuSûr : source unique des prix, des plafonds et des outils
// réservés. Modèle repris d'iLovePDF : tous les outils restent utilisables
// gratuitement avec un « traitement limité » ; Premium lève les plafonds et
// ouvre l'OCR et le traitement de gros volumes.
//
// Tant que l'offre n'est pas activée (variable VITE_PREMIUM_ENABLED absente),
// aucun plafond de l'offre gratuite ne s'applique : le site se comporte comme
// avant, avec les seules limites techniques.

export type PlanId = 'free' | 'premium';
export type BillingPlan = 'monthly' | 'yearly';

const MB = 1024 * 1024;

export interface PlanLimits {
  /** Taille maximale d'un fichier, en octets. */
  maxFileBytes: number;
  /** Taille cumulée maximale des fichiers d'une opération, en octets. */
  maxTotalBytes: number;
  /** Nombre maximal de fichiers par opération (le plafond propre à l'outil s'applique aussi). */
  maxFilesPerTask: number;
}

/** Limites techniques du navigateur : elles valent pour Premium et quand l'offre est désactivée. */
export const TECHNICAL_LIMITS: PlanLimits = {
  maxFileBytes: 300 * MB,
  maxTotalBytes: 600 * MB,
  maxFilesPerTask: 100,
};

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    maxFileBytes: 50 * MB,
    maxTotalBytes: 100 * MB,
    maxFilesPerTask: 10,
  },
  premium: TECHNICAL_LIMITS,
};

/** Plafonds des automatisations (recettes enregistrées, fichiers par lancement). */
export const AUTOMATION_LIMITS: Record<PlanId, { maxRecipes: number; maxFilesPerRun: number }> = {
  free: { maxRecipes: 1, maxFilesPerRun: 3 },
  premium: { maxRecipes: Infinity, maxFilesPerRun: TECHNICAL_LIMITS.maxFilesPerTask },
};

/**
 * Outils réservés à Premium (identifiants de src/constants/tools.ts).
 * Comme chez iLovePDF, seule la reconnaissance de texte (OCR) est réservée.
 */
export const PREMIUM_ONLY_TOOLS: readonly string[] = ['ocr'];

/** Prix en euros. TVA non applicable, art. L. 233-3 du CIBS. */
export const PRICES: Record<BillingPlan, { amount: number; label: string; perMonth: number }> = {
  monthly: { amount: 7, label: '7 € par mois', perMonth: 7 },
  yearly: { amount: 48, label: '48 € par an', perMonth: 4 },
};

/** L'offre Premium est-elle ouverte à la vente sur ce déploiement ? */
export function isPremiumEnabled(): boolean {
  return import.meta.env?.VITE_PREMIUM_ENABLED === 'true';
}

export function isPremiumOnlyTool(toolId: string): boolean {
  return PREMIUM_ONLY_TOOLS.includes(toolId);
}

/** Plafonds à appliquer selon l'état de l'offre et de la licence. */
export function effectiveLimits(options: { enabled: boolean; premium: boolean }): PlanLimits {
  if (!options.enabled || options.premium) return TECHNICAL_LIMITS;
  return PLAN_LIMITS.free;
}
