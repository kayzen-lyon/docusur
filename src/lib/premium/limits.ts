// Plafonds de l'offre gratuite appliqués à une opération, et messages affichés
// quand l'un d'eux bloque. Fonctions pures : tous les chiffres viennent de
// plans.ts, aucun n'est recopié ici.

import { formatFileSize } from '@/lib/pdf/download';
import { PLAN_LIMITS, TECHNICAL_LIMITS, effectiveLimits, isPremiumOnlyTool, type PlanLimits } from './plans';

export interface PlanState {
  enabled: boolean;
  premium: boolean;
}

export type PlanBlockKind =
  | 'premium-tool'
  | 'file-count'
  | 'file-size'
  | 'total-size'
  | 'automation-locked'
  | 'automation-limit';

export interface PlanBlock {
  kind: PlanBlockKind;
  title: string;
  message: string;
}

type SizedFile = { name: string; size: number };

/** Vrai quand ce sont les plafonds de l'offre gratuite qui s'appliquent. */
export function isFreePlan(state: PlanState): boolean {
  return state.enabled && !state.premium;
}

function premiumToolBlock(toolName?: string): PlanBlock {
  const subject = toolName ? `L'outil « ${toolName} »` : 'Cet outil';
  return {
    kind: 'premium-tool',
    title: 'Outil réservé à Premium',
    message: `${subject} fait partie de l'offre Premium. Tous les autres outils restent utilisables gratuitement, dans la limite des plafonds de l'offre gratuite.`,
  };
}

function fileCountBlock(count: number, free: PlanLimits): PlanBlock {
  const extra = count - free.maxFilesPerTask;
  return {
    kind: 'file-count',
    title: "Plafond de l'offre gratuite atteint",
    message: `L'offre gratuite accepte jusqu'à ${free.maxFilesPerTask} fichiers par opération : vous en avez ajouté ${count}. Retirez-en ${extra}, ou passez à Premium pour lever ce plafond.`,
  };
}

function fileSizeBlock(file: SizedFile, free: PlanLimits): PlanBlock {
  return {
    kind: 'file-size',
    title: "Plafond de l'offre gratuite atteint",
    message: `L'offre gratuite accepte jusqu'à ${formatFileSize(free.maxFileBytes)} par fichier : « ${file.name} » pèse ${formatFileSize(file.size)}. Premium accepte jusqu'à ${formatFileSize(TECHNICAL_LIMITS.maxFileBytes)} par fichier.`,
  };
}

function totalSizeBlock(total: number, free: PlanLimits): PlanBlock {
  return {
    kind: 'total-size',
    title: "Plafond de l'offre gratuite atteint",
    message: `L'offre gratuite accepte jusqu'à ${formatFileSize(free.maxTotalBytes)} au total par opération : vos fichiers pèsent ${formatFileSize(total)}. Premium accepte jusqu'à ${formatFileSize(TECHNICAL_LIMITS.maxTotalBytes)}.`,
  };
}

/**
 * Plafond de l'offre gratuite qui empêche de lancer l'opération, ou `null`.
 *
 * Rend `null` quand l'offre est désactivée ou la licence active, et aussi
 * quand un fichier dépasse les limites techniques du navigateur : dans ce
 * cas Premium n'y changerait rien, et c'est le message technique qui prévaut.
 */
export function planBlockFor(
  toolId: string,
  files: readonly SizedFile[],
  state: PlanState,
  toolName?: string,
): PlanBlock | null {
  if (!isFreePlan(state)) return null;
  if (isPremiumOnlyTool(toolId)) return premiumToolBlock(toolName);

  const limits = effectiveLimits(state);
  const free = PLAN_LIMITS.free;
  if (files.length > limits.maxFilesPerTask) return fileCountBlock(files.length, free);

  const total = files.reduce((sum, file) => sum + file.size, 0);
  const beyondBrowser = total > TECHNICAL_LIMITS.maxTotalBytes
    || files.some((file) => file.size > TECHNICAL_LIMITS.maxFileBytes);
  if (beyondBrowser) return null;

  const tooBig = files.find((file) => file.size > limits.maxFileBytes);
  if (tooBig) return fileSizeBlock(tooBig, free);
  if (total > limits.maxTotalBytes) return totalSizeBlock(total, free);
  return null;
}

/** Part du prix mensuel économisée avec la formule annuelle, en pourcentage entier. */
export function yearlySavingPercent(monthlyAmount: number, yearlyAmount: number): number {
  const fullYear = monthlyAmount * 12;
  if (!(fullYear > 0) || yearlyAmount >= fullYear) return 0;
  return Math.round((1 - yearlyAmount / fullYear) * 100);
}
