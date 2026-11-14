import { COMPANY, HOST } from "@/lib/site";
import type { LegalSection } from "@/components/docusur/ui/LegalLayout";

/**
 * Compléments de la politique de confidentialité pour l'offre Premium.
 * Affichés uniquement quand l'offre est ouverte (VITE_PREMIUM_ENABLED) : voir
 * PolitiqueConfidentialitePage.tsx.
 */

const P = "text-muted-foreground leading-relaxed text-[15px]";
const LIST = "list-disc pl-5 text-muted-foreground text-[15px] leading-relaxed space-y-2 marker:text-primary";
const STRONG = "text-foreground";

export const PRIVACY_PREMIUM_UPDATED = "14 novembre 2026";

/** Ligne ajoutée à la liste « Ce qui est enregistré dans votre navigateur ». */
export function licenceStorageItem() {
  return (
    <li>
      <strong className={STRONG}>Licence Premium :</strong> si vous êtes abonné, votre clé de licence et un droit
      d'usage signé, à durée limitée, sont enregistrés dans le stockage local du navigateur. Ils servent à vérifier
      l'abonnement sur l'appareil, y compris hors connexion, et s'effacent par le bouton « Retirer la licence de cet
      appareil » de l'espace Premium.
    </li>
  );
}

export const PREMIUM_PRIVACY_SECTION: LegalSection = {
  id: "abonnement-premium",
  title: "Abonnement Premium : paiement et licence",
  content: (
    <>
      <p className={`${P} mb-4`}>
        L'offre Premium ne change rien au traitement de vos fichiers : ils restent lus et transformés dans votre
        navigateur et ne sont jamais envoyés, ni à {COMPANY.name}, ni à un prestataire. Seules les données
        nécessaires à l'abonnement circulent :
      </p>
      <ul className={LIST}>
        <li>
          <strong className={STRONG}>Paiement :</strong> il est traité par Stripe (Stripe Payments Europe, Ltd.,
          Irlande), sous-traitant de {COMPANY.name} pour l'encaissement. Vous saisissez vos coordonnées bancaires sur
          la page de Stripe : {COMPANY.name} ne reçoit ni ne conserve votre numéro de carte. L'éditeur accède, dans
          son espace Stripe, aux informations de l'abonnement : adresse électronique, pays, état et dates de
          l'abonnement, factures, quatre derniers chiffres et type de la carte.
        </li>
        <li>
          <strong className={STRONG}>Licence :</strong> pour créer, vérifier ou renouveler votre licence, votre
          navigateur appelle les fonctions <code>/api</code> du site, hébergées par {HOST.name}. Ces appels ne
          transportent que la formule choisie, l'identifiant de la session de paiement ou la clé de licence — jamais
          un fichier, un nom de fichier ou le contenu d'un document. DocuSûr ne tient ni compte utilisateur ni base
          de données d'abonnés : Stripe est la seule source d'information sur les abonnements.
        </li>
        <li>
          <strong className={STRONG}>Base légale et durée :</strong> ces traitements sont nécessaires à l'exécution
          du contrat d'abonnement. Les pièces comptables (factures) sont conservées dix ans, conformément au code de
          commerce ; les autres données d'abonnement le sont pendant la durée de l'abonnement, puis le temps de la
          prescription applicable.
        </li>
        <li>
          <strong className={STRONG}>Transferts :</strong> Stripe et {HOST.name} peuvent traiter ces données en
          dehors de l'Union européenne, notamment aux États-Unis, dans le cadre des garanties prévues par le RGPD
          (clauses contractuelles types, décision d'adéquation). La politique de confidentialité de Stripe est
          consultable sur{" "}
          <a href="https://stripe.com/fr/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
            stripe.com/fr/privacy
          </a>
          .
        </li>
      </ul>
    </>
  ),
};

/** Insère la section Premium après « Ce qui est enregistré… » et renumérote les titres. */
export function withPremiumPrivacy(base: readonly LegalSection[]): LegalSection[] {
  const unnumbered = base.map((section) => ({ ...section, title: section.title.replace(/^\d+\.\s*/, "") }));
  const pivot = unnumbered.findIndex((section) => section.id === "stockage-local");
  const at = pivot === -1 ? unnumbered.length : pivot + 1;
  const ordered = [...unnumbered.slice(0, at), PREMIUM_PRIVACY_SECTION, ...unnumbered.slice(at)];
  return ordered.map((section, index) => ({ ...section, title: `${index + 1}. ${section.title}` }));
}
