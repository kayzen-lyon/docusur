// Textes d'aide générés à partir de la configuration d'un outil : raison
// d'un bouton désactivé, « Comment ça marche » et questions fréquentes.
// Chaque phrase découle de la configuration ou des plafonds de shared.ts :
// rien n'est affirmé qui ne soit vérifiable dans le code.

import { checkFileSizes } from '@/lib/pdf/shared';
import { formatFileSize } from '@/lib/pdf/download';
import type { ToolConfig, ToolOption } from '@/lib/pdf/types';
import { TECHNICAL_LIMITS, type PlanLimits } from '@/lib/premium/plans';
import { formatAcceptList, maxFilesOf } from './file-intake';
import { isOptionVisible, isPersistableOption, type OptionValues } from './option-persistence';

export function isOptionFilled(value: string | number | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  return value.trim().length > 0;
}

function missingOptionMessage(option: ToolOption): string {
  if (option.type === 'password') return 'Renseignez le mot de passe.';
  if (option.type === 'signature') return 'Ajoutez votre signature.';
  return `Renseignez le champ « ${option.label} ».`;
}

/**
 * Pourquoi le traitement ne peut pas être lancé, ou `null` si tout est prêt.
 * Affiché à côté du bouton d'action plutôt que de le laisser grisé sans explication.
 */
export function getDisabledReason(
  config: ToolConfig,
  files: readonly { name: string; size: number }[],
  options: OptionValues,
): string | null {
  if (!config.noInput) {
    const min = Math.max(1, config.minFiles ?? 1);
    if (files.length === 0) {
      return min > 1 ? `Ajoutez au moins ${min} fichiers.` : 'Ajoutez un fichier.';
    }
    if (files.length < min) {
      return `Ajoutez au moins ${min} fichiers (${files.length} pour l'instant).`;
    }
    const sizeError = checkFileSizes([...files]);
    if (sizeError) return sizeError;
  }
  const definitions = config.options ?? [];
  // Un champ obligatoire masqué par une autre option ne bloque pas le lancement.
  const missing = definitions.find(
    (option) => option.required && isOptionVisible(option, definitions, options) && !isOptionFilled(options[option.key]),
  );
  return missing ? missingOptionMessage(missing) : null;
}

/**
 * « 1 fichier », « de 2 à 20 fichiers », « jusqu'à 50 fichiers ».
 * `planMax` : plafond de l'offre en cours (10 fichiers en gratuit), qui
 * s'ajoute à celui de l'outil.
 */
export function describeFileCount(config: ToolConfig, planMax: number = TECHNICAL_LIMITS.maxFilesPerTask): string {
  if (!config.multiple) return '1 fichier';
  const min = Math.max(1, config.minFiles ?? 1);
  const max = Math.max(min, Math.min(maxFilesOf(config), planMax));
  if (min === max) return `${max} fichiers`;
  return min > 1 ? `de ${min} à ${max} fichiers` : `jusqu'à ${max} fichiers`;
}

/** Plafonds de taille de l'offre en cours ; par défaut, les limites techniques. */
export function limitsSentence(limits: PlanLimits = TECHNICAL_LIMITS): string {
  return `${formatFileSize(limits.maxFileBytes)} par fichier et ${formatFileSize(limits.maxTotalBytes)} au total`;
}

/** Offre en cours pour les textes d'aide. Absent : offre désactivée, limites techniques seules. */
export interface HelpPlan {
  limits: PlanLimits;
  /** Vrai quand ce sont les plafonds de l'offre gratuite qui s'appliquent. */
  free: boolean;
}

const TECHNICAL_PLAN: HelpPlan = { limits: TECHNICAL_LIMITS, free: false };

/** Étapes d'utilisation, dans l'ordre. */
export function buildHowItWorks(config: ToolConfig, plan: HelpPlan = TECHNICAL_PLAN): string[] {
  const steps: string[] = [];
  const options = config.options ?? [];
  if (config.noInput) {
    if (options.length > 0) steps.push(`Renseignez : ${options.map((option) => option.label).join(', ')}.`);
  } else {
    const formats = formatAcceptList(config.accept);
    steps.push(
      config.multiple
        ? `Ajoutez vos fichiers (${describeFileCount(config, plan.limits.maxFilesPerTask)} ; ${formats}) : dépôt, sélection ou collage depuis le presse-papiers. Réordonnez-les si besoin.`
        : `Ajoutez votre fichier (${formats}) : dépôt, sélection ou collage depuis le presse-papiers.`,
    );
    if (options.length > 0) steps.push(`Réglez les options : ${options.map((option) => option.label).join(', ')}.`);
  }
  steps.push('Lancez le traitement : il s’exécute dans votre navigateur, sans téléversement.');
  steps.push('Téléchargez le résultat, renommez-le si vous le souhaitez.');
  return steps;
}

export interface FaqEntry {
  question: string;
  answer: string;
}

function sizeAnswer(plan: HelpPlan): string {
  if (!plan.free) return `${limitsSentence(plan.limits)}. Au-delà, le navigateur manque de mémoire.`;
  return `Avec l'offre gratuite : ${limitsSentence(plan.limits)}. Avec Premium : ${limitsSentence(TECHNICAL_LIMITS)} ; au-delà, le navigateur manque de mémoire.`;
}

export const PREMIUM_TOOL_FAQ: FaqEntry = {
  question: 'Cet outil est-il gratuit ?',
  answer:
    "Non : il fait partie de l'offre Premium. Tous les autres outils restent utilisables gratuitement, dans la limite des plafonds de l'offre gratuite. Dans les deux cas, le traitement a lieu dans votre navigateur.",
};

export function buildFaq(config: ToolConfig, plan: HelpPlan = TECHNICAL_PLAN): FaqEntry[] {
  const faq: FaqEntry[] = [];
  if (!config.noInput) {
    const formats = formatAcceptList(config.accept);
    faq.push({
      question: 'Quels formats sont acceptés ?',
      answer:
        formats === 'tous les types de fichiers'
          ? 'Tous les types de fichiers sont acceptés.'
          : `Cet outil accepte : ${formats}. Un fichier d'un autre type est refusé à l'ajout.`,
    });
    faq.push({
      question: 'Puis-je traiter plusieurs fichiers à la fois ?',
      answer: config.multiple
        ? `Oui : ${describeFileCount(config, plan.limits.maxFilesPerTask)}. Ils sont transmis à l'outil dans l'ordre de la liste, que vous pouvez modifier.`
        : 'Non, cet outil traite un fichier à la fois.',
    });
    faq.push({
      question: 'Quelle est la taille maximale ?',
      answer: sizeAnswer(plan),
    });
  }
  faq.push({
    question: 'Mes fichiers sont-ils envoyés sur un serveur ?',
    answer: config.noInput
      ? 'Non. Le résultat est fabriqué dans votre navigateur ; ce que vous saisissez n’est pas transmis.'
      : 'Non. Le fichier est lu et traité dans votre navigateur ; il n’est pas téléversé.',
  });
  const options = config.options ?? [];
  if (options.some(isPersistableOption)) {
    faq.push({
      question: 'Mes réglages sont-ils mémorisés ?',
      answer:
        'Les listes de choix, cases à cocher, couleurs et valeurs numériques sont retenues sur cet appareil pour votre prochaine visite. Les textes saisis, les mots de passe et les signatures ne sont jamais enregistrés.',
    });
  }
  return faq;
}
