import { COMPANY, HOST } from "@/lib/site";
import { LegalLayout, type LegalSection } from "@/components/docusur/ui/LegalLayout";
import { isPremiumEnabled } from "@/lib/premium/plans";
import { PRIVACY_PREMIUM_UPDATED, licenceStorageItem, withPremiumPrivacy } from "./legal/confidentialite-premium";

const P = "text-muted-foreground leading-relaxed text-[15px]";
const LIST = "list-disc pl-5 text-muted-foreground text-[15px] leading-relaxed space-y-2 marker:text-primary";
const STRONG = "text-foreground";

const SECTIONS: LegalSection[] = [
  {
    id: "responsable",
    title: "1. Responsable du traitement",
    content: (
      <div className="card-surface p-6 text-muted-foreground leading-relaxed text-[15px] space-y-1">
        <p className="font-bold text-navy mb-2">
          {COMPANY.name} — {COMPANY.legalForm}
        </p>
        <p>{COMPANY.registeredOffice}</p>
        <p>SIRET : {COMPANY.siret}</p>
        <p>
          Contact : <a href={`mailto:${COMPANY.email}`} className="text-primary underline">{COMPANY.email}</a>
        </p>
      </div>
    ),
  },
  {
    id: "vos-fichiers",
    title: "2. Vos fichiers",
    content: (
      <p className={P}>
        Les documents que vous traitez sont lus et transformés{" "}
        <strong className={STRONG}>dans la mémoire de votre navigateur</strong>. Ils ne sont ni téléversés, ni
        stockés, ni transmis à un serveur. Nous n'y avons donc aucun accès.
      </p>
    ),
  },
  {
    id: "stockage-local",
    title: "3. Ce qui est enregistré dans votre navigateur",
    content: (
      <>
        <p className={`${P} mb-4`}>
          DocuSûr n'utilise aucun cookie publicitaire ni outil de mesure d'audience tiers. Les seules informations
          enregistrées le sont sur votre appareil :
        </p>
        <ul className={LIST}>
          <li>
            <strong className={STRONG}>Préférences :</strong> thème d'affichage, outils favoris, outils récemment ouverts et derniers réglages de chaque outil
            (stockage local du navigateur). Aucun nom de fichier ni contenu de document n'y figure.
          </li>
          <li>
            <strong className={STRONG}>Historique récent :</strong> le nom, la taille et l'outil utilisé pour chaque
            fichier traité, afin d'afficher la liste « Historique récent ». Jamais le contenu du fichier. Ces
            entrées sont effacées au bout d'une heure et à tout moment par le bouton « Effacer l'historique ».
          </li>
          <li>
            <strong className={STRONG}>Cache de l'application :</strong> les fichiers du site et les moteurs de
            traitement, pour le fonctionnement hors ligne.
          </li>
          {isPremiumEnabled() && licenceStorageItem()}
        </ul>
      </>
    ),
  },
  {
    id: "base-legale",
    title: "4. Base légale",
    content: (
      <p className={P}>
        Ces enregistrements sont strictement nécessaires au service que vous demandez : ils sont à ce titre
        dispensés de consentement (article 82 de la loi Informatique et Libertés). Ils ne quittent pas votre
        appareil.
      </p>
    ),
  },
  {
    id: "duree-de-conservation",
    title: "5. Durée de conservation",
    content: (
      <p className={P}>
        L'historique récent est conservé une heure. Les préférences et le cache persistent jusqu'à leur suppression
        depuis les réglages de votre navigateur. Aucune donnée relative à vos fichiers n'est conservée côté
        serveur.
      </p>
    ),
  },
  {
    id: "hebergement-et-transferts",
    title: "6. Hébergement et transferts",
    content: (
      <p className={P}>
        Les fichiers que vous traitez ne font l'objet d'aucun transfert. Le site lui-même est servi par {HOST.name},
        dont l'infrastructure se situe aux États-Unis : les seules données techniques de connexion (adresse IP,
        journaux de service) y sont traitées, encadrées par les clauses contractuelles types de la Commission
        européenne.
      </p>
    ),
  },
  {
    id: "vos-droits",
    title: "7. Vos droits",
    content: (
      <>
        <p className={`${P} mb-4`}>Conformément aux articles 15 à 22 du RGPD, vous disposez des droits suivants :</p>
        <ul className={LIST}>
          <li>Droit d'accès à vos données personnelles</li>
          <li>Droit de rectification</li>
          <li>Droit à l'effacement</li>
          <li>Droit à la limitation du traitement</li>
          <li>Droit à la portabilité des données</li>
          <li>Droit d'opposition</li>
        </ul>
        <p className={`${P} mt-4`}>
          Pour exercer ces droits :{" "}
          <a href={`mailto:${COMPANY.email}`} className="font-bold text-primary underline">{COMPANY.email}</a>
        </p>
      </>
    ),
  },
  {
    id: "reclamation",
    title: "8. Réclamation",
    content: (
      <p className={P}>
        Si vous estimez que le traitement de vos données constitue une violation du RGPD, vous pouvez introduire
        une réclamation auprès de la <strong className={STRONG}>CNIL</strong> (Commission Nationale de
        l'Informatique et des Libertés) —{" "}
        <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-primary underline">
          www.cnil.fr
        </a>.
      </p>
    ),
  },
  {
    id: "securite-technique",
    title: "9. Sécurité technique",
    content: (
      <p className={P}>
        Les traitements s'exécutent en WebAssembly dans votre navigateur. L'outil « Protéger » chiffre les PDF en
        AES-256 sur votre appareil. Le site est servi exclusivement en HTTPS, avec une politique de sécurité du
        contenu qui interdit le chargement de scripts tiers.
      </p>
    ),
  },
];

// Offre Premium ouverte : une section sur le paiement et la licence s'ajoute.
// Drapeau absent : la page reste exactement celle ci-dessus.
const PREMIUM = isPremiumEnabled();
const PAGE_SECTIONS = PREMIUM ? withPremiumPrivacy(SECTIONS) : SECTIONS;

const PolitiqueConfidentialitePage = () => (
  <LegalLayout
    title="Politique de confidentialité"
    updated={PREMIUM ? PRIVACY_PREMIUM_UPDATED : "13 novembre 2026"}
    intro={
      <p>
        Cette politique décrit comment {COMPANY.legalName}, éditeur de DocuSûr, traite vos données personnelles
        conformément au RGPD (Règlement UE 2016/679).
      </p>
    }
    sections={PAGE_SECTIONS}
  />
);

export default PolitiqueConfidentialitePage;
