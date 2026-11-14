import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { formatFileSize } from "@/lib/pdf/download";
import { ENTITLEMENT_MAX_SECONDS } from "@/lib/premium/contract";
import { PLAN_LIMITS, PREMIUM_ONLY_TOOLS, PRICES, TECHNICAL_LIMITS } from "@/lib/premium/plans";
import { COMPANY } from "@/lib/site";
import type { FaqEntry } from "../ui/Faq";

/**
 * Réponses propres à l'offre Premium. Elles remplacent celles de
 * faq-content.tsx uniquement quand l'offre est ouverte (VITE_PREMIUM_ENABLED).
 * Prix et plafonds sont lus dans plans.ts.
 */

const free = PLAN_LIMITS.free;
const freeToolCount = tools.length - PREMIUM_ONLY_TOOLS.length;
const freeSizes = `${formatFileSize(free.maxFileBytes)} par fichier, ${formatFileSize(free.maxTotalBytes)} et ${free.maxFilesPerTask} fichiers par opération`;
const offlineDays = Math.floor(ENTITLEMENT_MAX_SECONDS / (24 * 3600));
const premiumSizes =`${formatFileSize(TECHNICAL_LIMITS.maxFileBytes)} par fichier et ${formatFileSize(TECHNICAL_LIMITS.maxTotalBytes)} par opération`;

/** Remplacements de la FAQ d'accueil, par question d'origine. */
export const HOME_FAQ_PREMIUM: Record<string, FaqEntry> = {
  "DocuSûr est-il vraiment gratuit ?": {
    question: "DocuSûr est-il vraiment gratuit ?",
    answer: (
      <p>
        Oui, avec des plafonds : {freeToolCount} des {tools.length} outils s'utilisent gratuitement, sans compte et
        sans publicité, jusqu'à {freeSizes}. L'offre Premium ({PRICES.monthly.label} ou {PRICES.yearly.label}) lève
        ces plafonds et ouvre la reconnaissance de texte. Le détail figure sur la page{" "}
        <Link to="/tarifs">Tarifs</Link>.
      </p>
    ),
  },
  "Quelle taille de fichier puis-je traiter ?": {
    question: "Quelle taille de fichier puis-je traiter ?",
    answer: (
      <p>
        Avec l'offre gratuite : <strong>{freeSizes}</strong>. Avec Premium : <strong>{premiumSizes}</strong>. Cette
        dernière limite vient de la mémoire du navigateur : au-delà, divisez le document avant de le traiter.
      </p>
    ),
  },
  "Que conserve DocuSûr sur mon appareil ?": {
    question: "Que conserve DocuSûr sur mon appareil ?",
    answer: (
      <p>
        Dans votre navigateur uniquement : votre thème d'affichage, l'historique des noms de fichiers traités (effacé
        au bout d'une heure, ou à tout moment par le bouton « Effacer l'historique »), le cache de l'application pour
        le fonctionnement hors ligne et, si vous êtes abonné, votre clé de licence Premium. Jamais le contenu de vos
        fichiers.
      </p>
    ),
  },
};

export const PRICING_FAQ_PREMIUM: FaqEntry[] = [
  {
    question: "Que change Premium, concrètement ?",
    answer: (
      <p>
        Deux choses : les plafonds de l'offre gratuite ({freeSizes}) sont levés, jusqu'à {premiumSizes} ; et l'outil
        de reconnaissance de texte (OCR) devient utilisable. Les autres outils sont les mêmes dans les deux offres.
      </p>
    ),
  },
  {
    question: "Mes fichiers sont-ils envoyés sur un serveur avec Premium ?",
    answer: (
      <p>
        Non. Premium ne change pas le fonctionnement : vos fichiers sont traités dans votre navigateur et ne sont
        jamais envoyés. Seuls le paiement, traité par Stripe, et la vérification de votre clé de licence passent par
        Internet.
      </p>
    ),
  },
  {
    question: "Faut-il créer un compte ?",
    answer: (
      <p>
        Non, même pour Premium. Après le paiement, une clé de licence s'affiche : elle remplace le compte. Elle n'est
        pas envoyée automatiquement par courriel, conservez-la. En cas de perte, écrivez à{" "}
        <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.
      </p>
    ),
  },
  {
    question: "Puis-je utiliser Premium sur plusieurs appareils ?",
    answer: (
      <p>
        Oui : saisissez votre clé de licence dans l'<Link to="/premium">espace Premium</Link> de chaque appareil ou
        navigateur que vous utilisez personnellement.
      </p>
    ),
  },
  {
    question: "Premium fonctionne-t-il hors connexion ?",
    answer: (
      <p>
        Oui. La licence est vérifiée sur l'appareil et reste valable jusqu'à {offlineDays} jours sans connexion ;
        elle se renouvelle d'elle-même dès que l'appareil retrouve Internet, tant que l'abonnement est actif.
      </p>
    ),
  },
  {
    question: "Comment résilier ?",
    answer: (
      <p>
        À tout moment et sans frais, depuis l'<Link to="/premium">espace Premium</Link>, bouton « Gérer mon
        abonnement ». La résiliation prend effet à la fin de la période déjà payée. Les conditions complètes, dont le
        droit de rétractation de 14 jours, figurent dans les <Link to="/cgv">conditions générales</Link>.
      </p>
    ),
  },
  {
    question: "Qui édite DocuSûr ?",
    answer: (
      <p>
        DocuSûr est conçu et maintenu par {COMPANY.name}, agence web lyonnaise, sans publicité ni revente de données.
        Une offre pour les organisations qui souhaitent leur propre instance est en préparation, sur devis.
      </p>
    ),
  },
];
