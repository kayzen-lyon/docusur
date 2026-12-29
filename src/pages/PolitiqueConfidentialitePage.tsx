import { COMPANY, HOST } from "@/lib/site";
import { RefusStatistiques } from "@/components/docusur/RefusStatistiques";
import { LegalLayout, type LegalSection } from "@/components/docusur/ui/LegalLayout";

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
          DocuSûr n'utilise aucun cookie publicitaire ni outil de mesure d'audience tiers. Voici ce qui est
          enregistré sur votre appareil :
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
            <strong className={STRONG}>Vos coordonnées de facturation, si vous le demandez :</strong> dans l'outil
            « Créer une facture ou un devis », la case « Retenir mes coordonnées sur cet appareil » enregistre
            les champs de la section « Vous » (identité, adresse, contact, assurance, IBAN), sans le logo. Elle est décochée au départ ; la décocher efface tout. Ni le client ni
            les montants ne sont enregistrés.
          </li>
          <li>
            <strong className={STRONG}>Cache de l'application :</strong> les fichiers du site et les moteurs de
            traitement, pour le fonctionnement hors ligne.
          </li>
          <li>
            <strong className={STRONG}>Refus des statistiques :</strong> si vous refusez la mesure des visites (section
            10), ce choix est retenu (clé « sillage-refus »).
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "base-legale",
    title: "4. Base légale de ces enregistrements",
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
        depuis les réglages de votre navigateur ; vos coordonnées de facturation, jusqu'à ce que vous décochiez la case. Aucune donnée relative à vos fichiers n'est conservée côté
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
        dont l'infrastructure se situe aux États-Unis : les données techniques de connexion (adresse IP,
        journaux de service) et les statistiques de fréquentation (section 10) y sont traitées, encadrées par les clauses contractuelles types de la Commission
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
  {
    id: "statistiques",
    title: "10. Statistiques de fréquentation du site",
    content: (
      <div className="space-y-4">
        <p className={P}>
          Pour savoir combien de personnes viennent et ce qu'elles lisent, nous utilisons Sillage, un outil de mesure créé et exploité par KAYZEN. Pour chaque page vue, il enregistre : la date, la page, la ville approximative et le réseau d'accès à Internet (l'opérateur, par exemple), déduits par Cloudflare, le type d'appareil, le navigateur et le système, le temps passé, la part de page parcourue, le site de provenance et la campagne d'un lien. Il compte aussi les téléchargements, les clics vers un autre site, un e-mail ou un numéro de téléphone, et les formulaires envoyés ou abandonnés, jamais ce que vous y écrivez. Il retient aussi les mots tapés dans la recherche d'outils. Vos fichiers, leurs noms et leur contenu ne sont jamais transmis.
        </p>
        <p className={P}>
          Votre adresse IP n'est pas enregistrée dans ces statistiques et aucun cookie n'est déposé. Pour relier les pages vues dans une même journée, notre serveur calcule une empreinte à partir de votre adresse IP et de votre navigateur, avec une clé tirée au hasard chaque jour et effacée le lendemain. Cette empreinte ne permet pas de vous suivre d'un jour à l'autre ni d'un site à l'autre.
        </p>
        <p className={P}>
          Base légale : notre intérêt légitime à mesurer la fréquentation du site (article 6.1.f du RGPD). Ces données sont conservées 13 mois, puis effacées ; les totaux par jour, sans empreinte, sont gardés 25 mois. Elles sont hébergées par Cloudflare et ne sont ni vendues ni utilisées pour la publicité.
        </p>
        <p className={P}>
          Vous pouvez refuser cette mesure ici. Votre choix est gardé dans ce navigateur (clé « sillage-refus » du stockage local), et le signal « Global Privacy Control » est aussi respecté.
        </p>
        <div className={P}>
          <RefusStatistiques />
        </div>
      </div>
    ),
  },
];

const PAGE_SECTIONS = SECTIONS;

const PolitiqueConfidentialitePage = () => (
  <LegalLayout
    title="Politique de confidentialité"
    updated="25 décembre 2026"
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
