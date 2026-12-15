import { Link } from "react-router-dom";
import { COMPANY, MEDIATOR } from "@/lib/site";
import type { LegalSection } from "@/components/docusur/ui/LegalLayout";
import { formatFileSize } from "@/lib/pdf/download";
import { PLAN_LIMITS, PRICES, TECHNICAL_LIMITS } from "@/lib/premium/plans";

/**
 * Clauses de vente de l'offre Premium. Affichées uniquement quand l'offre est
 * ouverte (VITE_PREMIUM_ENABLED) : voir CgvPage.tsx. Les prix et les plafonds
 * sont lus dans plans.ts, jamais recopiés.
 *
 * Ces clauses ont été rédigées avec prudence mais n'ont pas été relues par un
 * juriste : une relecture est à prévoir avant l'ouverture de la vente.
 */

const P = "text-muted-foreground leading-relaxed text-[15px]";
const LIST = "list-disc pl-5 text-muted-foreground text-[15px] leading-relaxed space-y-2 marker:text-primary";
const LINK = "text-primary underline";

export const SALE_UPDATED = "14 novembre 2026";
export const SALE_TITLE = "Conditions générales d'utilisation et de vente";

const free = PLAN_LIMITS.free;

/** Remplace la section « Accès au service » des conditions d'utilisation. */
export const ACCESS_WITH_PREMIUM: LegalSection = {
  id: "acces",
  title: "Accès au service",
  content: (
    <p className={P}>
      Le service est accessible sans création de compte. L'offre gratuite permet d'utiliser les outils dans la limite
      de plafonds ({formatFileSize(free.maxFileBytes)} par fichier, {formatFileSize(free.maxTotalBytes)} et{" "}
      {free.maxFilesPerTask} fichiers par opération). L'offre Premium, payante, lève ces plafonds et ouvre la
      reconnaissance de texte (OCR) ; elle est décrite sur la page <Link to="/tarifs" className={LINK}>Tarifs</Link>{" "}
      et régie par les articles de vente ci-dessous. L'éditeur peut faire évoluer, suspendre ou interrompre tout ou
      partie des outils.
    </p>
  ),
};

const MEDIATION: LegalSection | null = MEDIATOR
  ? {
      id: "mediation",
      title: "Médiation de la consommation",
      content: (
        <p className={P}>
          Après une réclamation écrite adressée à l'éditeur et restée sans solution, le consommateur peut recourir
          gratuitement au médiateur de la consommation dont relève l'éditeur : {MEDIATOR.name}, {MEDIATOR.address} —{" "}
          <a href={MEDIATOR.website} target="_blank" rel="noopener noreferrer" className={LINK}>
            {MEDIATOR.website.replace(/^https?:\/\//, "")}
          </a>
          .
        </p>
      ),
    }
  : null;

const SALE_BASE: LegalSection[] = [
  {
    id: "offre-premium",
    title: "Offre Premium : objet",
    content: (
      <>
        <p className={`${P} mb-4`}>
          Premium est un abonnement à un service numérique fourni par {COMPANY.legalName}. Pendant la durée de
          l'abonnement, il donne accès, sur les appareils où la licence est activée :
        </p>
        <ul className={LIST}>
          <li>à l'outil de reconnaissance de texte (OCR), réservé à cette offre ;</li>
          <li>
            aux outils sans les plafonds de l'offre gratuite, dans la limite de ce que le navigateur peut traiter :{" "}
            {formatFileSize(TECHNICAL_LIMITS.maxFileBytes)} par fichier, {formatFileSize(TECHNICAL_LIMITS.maxTotalBytes)}{" "}
            par opération.
          </li>
        </ul>
        <p className={`${P} mt-4`}>
          Avec Premium comme avec l'offre gratuite, les fichiers sont traités dans le navigateur de l'utilisateur et
          ne sont pas envoyés à l'éditeur. La vitesse et la capacité de traitement dépendent donc de l'appareil
          utilisé.
        </p>
      </>
    ),
  },
  {
    id: "prix",
    title: "Prix",
    content: (
      <p className={P}>
        L'abonnement est proposé à {PRICES.monthly.label} ou à {PRICES.yearly.label}. Les prix sont indiqués en euros,
        toutes taxes comprises. TVA non applicable, art. L. 233-3 du CIBS. Le prix applicable est celui affiché au moment
        de la commande ; une modification de prix ne s'applique à un abonnement en cours qu'à compter d'une
        échéance ultérieure, après information préalable de l'abonné, qui peut résilier avant cette échéance.
      </p>
    ),
  },
  {
    id: "commande-et-paiement",
    title: "Commande et paiement",
    content: (
      <>
        <p className={`${P} mb-4`}>
          La commande se passe depuis la page <Link to="/tarifs" className={LINK}>Tarifs</Link> : le client choisit
          une formule, puis règle sur la page de paiement sécurisée de Stripe, prestataire de paiement de l'éditeur.
          Le contrat est conclu à la confirmation du paiement. L'éditeur ne reçoit ni ne conserve les numéros de
          carte bancaire.
        </p>
        <p className={P}>
          Après le paiement, une clé de licence est affichée à l'écran. Elle n'est pas envoyée automatiquement par
          courriel : il appartient au client de la copier ou de la télécharger et de la conserver. Elle permet
          d'activer Premium sur un autre appareil et de gérer l'abonnement. En cas de perte, le client écrit à{" "}
          <a href={`mailto:${COMPANY.email}`} className={LINK}>{COMPANY.email}</a> en indiquant l'adresse électronique
          utilisée lors du paiement.
        </p>
      </>
    ),
  },
  {
    id: "duree-et-reconduction",
    title: "Durée et reconduction",
    content: (
      <p className={P}>
        L'abonnement est conclu pour une période d'un mois ou d'un an selon la formule choisie. Il est reconduit
        automatiquement pour une période de même durée, et le prix de la nouvelle période est prélevé à chaque
        échéance, tant qu'il n'a pas été résilié.
      </p>
    ),
  },
  {
    id: "resiliation",
    title: "Résiliation",
    content: (
      <p className={P}>
        L'abonné peut résilier à tout moment, sans frais et sans motif, depuis l'
        <Link to="/premium" className={LINK}>espace Premium</Link> (bouton « Gérer mon abonnement », qui ouvre le
        portail client de Stripe), ou en écrivant à{" "}
        <a href={`mailto:${COMPANY.email}`} className={LINK}>{COMPANY.email}</a>. La résiliation prend effet à la fin
        de la période déjà payée : l'accès à Premium est maintenu jusqu'à cette date, et aucun nouveau prélèvement
        n'a lieu ensuite. En cas d'échec d'un prélèvement, l'accès à Premium peut être suspendu jusqu'à
        régularisation.
      </p>
    ),
  },
  {
    id: "retractation",
    title: "Droit de rétractation",
    content: (
      <>
        <p className={`${P} mb-4`}>
          Le client consommateur dispose d'un délai de quatorze jours à compter de la conclusion du contrat pour se
          rétracter, sans avoir à motiver sa décision. Pour l'exercer, il adresse à l'éditeur, avant l'expiration de
          ce délai, une déclaration dénuée d'ambiguïté, par courriel à{" "}
          <a href={`mailto:${COMPANY.email}`} className={LINK}>{COMPANY.email}</a> ou par courrier à {COMPANY.legalName},{" "}
          {COMPANY.registeredOffice}, en indiquant l'adresse électronique utilisée lors du paiement.
        </p>
        <p className={`${P} mb-4`}>
          Premium étant accessible dès le paiement, le client demande expressément, au moment de la commande, que
          l'exécution du service commence avant la fin du délai de rétractation. S'il se rétracte ensuite dans ce
          délai, l'éditeur lui rembourse les sommes versées, déduction faite, le cas échéant, d'un montant
          proportionnel à la durée du service fourni jusqu'à la rétractation, conformément à l'article L. 221-25 du
          code de la consommation. Le remboursement est effectué au plus tard quatorze jours après réception de la
          demande, par le moyen de paiement utilisé pour la commande.
        </p>
        <p className={P}>
          Modèle de déclaration : « Je vous notifie par la présente ma rétractation du contrat portant sur
          l'abonnement DocuSûr Premium, commandé le (date). Nom, adresse électronique utilisée lors du paiement, date. »
        </p>
      </>
    ),
  },
  {
    id: "garanties-et-reclamations",
    title: "Garanties et réclamations",
    content: (
      <p className={P}>
        Le client consommateur bénéficie de la garantie légale de conformité applicable aux services numériques
        (articles L. 224-25-12 et suivants du code de la consommation) pendant toute la durée de l'abonnement. Toute
        réclamation est à adresser à <a href={`mailto:${COMPANY.email}`} className={LINK}>{COMPANY.email}</a> ;
        l'éditeur s'efforce d'y répondre dans les meilleurs délais.
      </p>
    ),
  },
];

/** Articles de vente, dans l'ordre ; la médiation n'y figure que si un médiateur est renseigné. */
export const SALE_SECTIONS: LegalSection[] = MEDIATION ? [...SALE_BASE, MEDIATION] : SALE_BASE;

/**
 * Conditions complètes quand l'offre est ouverte : les articles d'utilisation
 * existants (l'article « Accès » est reformulé), puis les articles de vente
 * insérés avant « Propriété intellectuelle », le tout renuméroté.
 */
export function withSaleSections(base: readonly LegalSection[]): LegalSection[] {
  const unnumbered = base.map((section) => ({ ...section, title: section.title.replace(/^\d+\.\s*/, "") }));
  const adapted = unnumbered.map((section) => (section.id === ACCESS_WITH_PREMIUM.id ? ACCESS_WITH_PREMIUM : section));
  const pivot = adapted.findIndex((section) => section.id === "propriete-intellectuelle");
  const at = pivot === -1 ? adapted.length : pivot;
  const ordered = [...adapted.slice(0, at), ...SALE_SECTIONS, ...adapted.slice(at)];
  return ordered.map((section, index) => ({ ...section, title: `${index + 1}. ${section.title}` }));
}
