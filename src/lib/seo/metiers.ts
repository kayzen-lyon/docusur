/**
 * Pages par métier : ce que DocuSûr permet de faire, outil par outil, pour un
 * service RH, un cabinet comptable, un professionnel de santé ou un juriste.
 *
 * Règle de rédaction : chaque phrase décrit un outil qui existe et ce qu'il
 * fait réellement. Aucune certification, aucune conformité réglementaire
 * n'est revendiquée ; les limites sont écrites sur la page.
 *
 * Importé par Node au build (prérendu, sitemap) : pas d'alias `@/`, imports
 * relatifs avec l'extension `.ts`.
 */

export const METIERS_PATH = "/metiers";

export interface MetierSection {
  title: string;
  text: string;
  /** Identifiants d'outils (src/constants/tools.ts), dans l'ordre d'usage. */
  tools: string[];
}

export interface Metier {
  slug: string;
  /** Libellé court, pour les menus et le fil d'Ariane. */
  label: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  sections: MetierSection[];
  /** Ce que DocuSûr ne fait pas pour ce métier : affiché tel quel. */
  limits: string[];
  faq: { question: string; answer: string }[];
}

const LOCAL =
  "Les fichiers sont ouverts et traités dans votre navigateur : ils ne sont pas téléversés sur un serveur, et rien n'est conservé une fois l'onglet fermé.";

export const METIERS: readonly Metier[] = [
  {
    slug: "rh",
    label: "Ressources humaines",
    title: "Outils PDF RH : paie, contrats, anonymisation | DocuSûr",
    description:
      "Découper les bulletins de paie, préparer et signer les contrats, caviarder les données personnelles : dans votre navigateur, sans téléversement.",
    heading: "Outils PDF pour les ressources humaines",
    intro:
      "Bulletins de paie, contrats, attestations, dossiers du personnel : des documents qui contiennent des données personnelles. DocuSûr les traite sur votre poste. " + LOCAL,
    sections: [
      {
        title: "Bulletins de paie",
        text:
          "Le logiciel de paie produit souvent un seul PDF pour tous les salariés. « Diviser PDF » le découpe par page, par plages ou toutes les N pages ; « Extraire des pages » isole un bulletin. « Protéger PDF » chiffre chaque fichier avec un mot de passe avant l'envoi, « Fusionner PDF » reconstitue un dossier annuel. Le découpage se fait par numéros de page : DocuSûr ne lit pas le nom du salarié pour nommer les fichiers.",
        tools: ["diviser", "extraire-pages", "proteger", "fusionner"],
      },
      {
        title: "Contrats et avenants",
        text:
          "« Remplir un formulaire » complète un modèle PDF à champs ; « Publipostage » en produit un exemplaire rempli par ligne d'un tableau CSV. « Comparer PDF » liste les lignes modifiées entre deux versions. Pour signer : « Signature par certificat » avec votre certificat .p12 ou .pfx, ou « Signature manuscrite » pour apposer l'image d'une signature dessinée. « Aplatir un formulaire » fige les champs remplis.",
        tools: ["remplir-formulaire", "publipostage", "comparer", "signer-certificat", "signature-manuscrite", "aplatir-formulaire"],
      },
      {
        title: "Anonymisation avant transmission",
        text:
          "« Masquer les données personnelles » supprime du texte les adresses électroniques, numéros de téléphone, IBAN et numéros de sécurité sociale qu'il reconnaît. « Censurer PDF » supprime les mots que vous indiquez (noms, matricules), « Censurer des zones » efface ce que couvrent les zones que vous tracez. « Purge des métadonnées » retire auteur, dates et logiciel d'origine.",
        tools: ["anonymiser-rgpd", "censurer", "censurer-zones", "purge-adn"],
      },
    ],
    limits: [
      "Les noms et les adresses postales ne sont pas détectés automatiquement : indiquez-les à « Censurer PDF ».",
      "Sur un PDF numérisé (une image), la recherche de mots ne trouve rien : passez-le d'abord par l'OCR, ou tracez les zones à effacer.",
      "DocuSûr n'est ni un logiciel de paie, ni un coffre-fort électronique, ni un service d'envoi : il ne distribue pas les bulletins.",
      "Relisez toujours un document caviardé avant de le transmettre.",
    ],
    faq: [
      {
        question: "Les bulletins de paie sont-ils envoyés à DocuSûr ?",
        answer: "Non. " + LOCAL,
      },
      {
        question: "La signature par certificat a-t-elle une valeur juridique ?",
        answer:
          "Elle dépend du certificat que vous utilisez : DocuSûr calcule une signature numérique au format PDF standard (PKCS#7 détaché) avec votre certificat, mais n'en délivre aucun. Le certificat de test proposé pour essayer n'a pas de valeur juridique.",
      },
      {
        question: "Le caviardage est-il réel, ou un simple rectangle noir ?",
        answer:
          "Réel : le texte visé est supprimé du contenu de la page, puis la zone est noircie. Il ne peut pas être retrouvé par copier-coller ou par recherche.",
      },
    ],
  },
  {
    slug: "comptables",
    label: "Cabinets comptables",
    title: "Outils PDF pour la comptabilité : factures, OCR | DocuSûr",
    description:
      "Rassembler les factures, rendre les scans cherchables par OCR, récupérer les montants en CSV ou Excel : dans votre navigateur, sans téléversement.",
    heading: "Outils PDF pour les cabinets comptables",
    intro:
      "Factures fournisseurs, relevés, justificatifs photographiés : les pièces arrivent dans tous les formats. DocuSûr les rassemble, les rend cherchables et en extrait le texte. " + LOCAL,
    sections: [
      {
        title: "Factures et justificatifs",
        text:
          "« Fusionner PDF » réunit les factures d'un mois ou d'un trimestre, avec un signet par fichier au besoin. « Photos en PDF » et « Scanner avec la caméra » transforment des tickets photographiés en PDF ; « Redresser les scans » corrige les pages de travers. « Tampon » appose PAYÉ ou votre texte, « Numéros de pages » numérote le lot.",
        tools: ["fusionner", "numeriser", "scanner-camera", "redresser", "tampon", "numeros"],
      },
      {
        title: "OCR : des scans cherchables",
        text:
          "« OCR PDF » reconnaît le texte d'un document numérisé (français et anglais) et produit un PDF cherchable, accompagné du texte brut. La reconnaissance s'exécute sur votre poste, avec un moteur hébergé sur notre site : aucune image n'est envoyée à un service de reconnaissance.",
        tools: ["ocr", "pdf-texte"],
      },
      {
        title: "Récupérer les montants",
        text:
          "« PDF en Excel » range le texte en cellules selon sa position ; « Texte en colonnes (CSV) » exporte les colonnes d'un relevé. « Extraire les pièces jointes » récupère les fichiers joints à un PDF, comme le fichier XML d'une facture Factur-X. « Compresser PDF » et « Diviser par taille » aident à respecter la taille maximale d'un envoi.",
        tools: ["pdf-excel", "extraire-tableaux", "pieces-jointes", "compresser", "diviser-taille"],
      },
      {
        title: "Créer une facture ou un devis",
        text:
          "« Créer une facture ou un devis » demande les mentions françaises courantes, calcule la TVA par taux et fabrique un PDF. Pour un client professionnel en France, la facture peut être au format électronique Factur-X : le PDF contient aussi les données lues par les logiciels de comptabilité.",
        tools: ["facture-devis"],
      },
    ],
    limits: [
      "L'OCR peut se tromper, en particulier sur les chiffres d'un scan peu net : vérifiez les montants repris.",
      "L'extraction en colonnes suit la position du texte : un tableau complexe demande une reprise à la main.",
      "DocuSûr n'est pas une plateforme de facturation électronique : il crée des factures au format Factur-X, mais ne les transmet pas et ne contrôle pas celles que vous recevez.",
    ],
    faq: [
      {
        question: "Les factures de mes clients sont-elles téléversées ?",
        answer: "Non. " + LOCAL,
      },
      {
        question: "Combien de factures puis-je fusionner à la fois ?",
        answer:
          "La limite est celle de la mémoire de votre appareil, pas un plafond de service. Pour de très gros lots, fusionnez par paquets.",
      },
      {
        question: "Puis-je enchaîner plusieurs outils ?",
        answer:
          "Oui : la page Automatisations enregistre un enchaînement d'outils (par exemple fusionner puis compresser) et le rejoue sur de nouveaux fichiers, toujours dans votre navigateur.",
      },
    ],
  },
  {
    slug: "sante",
    label: "Professionnels de santé",
    title: "Caviarder un document médical sans l'envoyer | DocuSûr",
    description:
      "Caviarder un compte rendu, masquer un numéro de sécurité sociale, protéger un PDF par mot de passe : dans votre navigateur, rien n'est envoyé.",
    heading: "Outils PDF pour les professionnels de santé",
    intro:
      "Un compte rendu, une ordonnance ou un courrier de liaison ne devraient pas transiter par un service en ligne pour être modifiés. Avec DocuSûr, rien n'est envoyé. " + LOCAL,
    sections: [
      {
        title: "Caviarder avant de partager",
        text:
          "« Censurer PDF » supprime du texte les mots que vous indiquez (nom du patient, date de naissance) et les noircit. « Masquer les données personnelles » repère et supprime numéros de sécurité sociale, téléphones, adresses électroniques et IBAN. « Censurer des zones » efface ce que couvrent les zones tracées, y compris sur un document numérisé.",
        tools: ["censurer", "anonymiser-rgpd", "censurer-zones"],
      },
      {
        title: "Rien n'est envoyé",
        text:
          "Le traitement a lieu dans l'onglet de votre navigateur. Une fois l'outil chargé, il fonctionne sans connexion : vous pouvez couper le réseau avant de déposer le fichier. DocuSûr peut aussi s'installer comme application. « Purge des métadonnées » retire du fichier l'auteur, les dates et le logiciel d'origine.",
        tools: ["purge-adn", "infos-pdf"],
      },
      {
        title: "Transmettre un document protégé",
        text:
          "« Protéger PDF » chiffre le fichier en AES-256 avec un mot de passe à communiquer par un autre canal. « Compresser PDF » réduit le poids d'un dossier d'imagerie scanné, « Fusionner PDF » réunit les pièces d'un dossier.",
        tools: ["proteger", "compresser", "fusionner"],
      },
    ],
    limits: [
      "DocuSûr n'est pas un hébergeur de données de santé et ne conserve aucun document : il n'en a pas besoin, puisque rien ne lui est transmis.",
      "DocuSûr ne revendique aucune certification ni agrément propre au secteur de la santé. Le respect du secret médical et du RGPD reste de votre responsabilité.",
      "La détection automatique ne reconnaît ni les noms, ni les adresses postales, ni le texte contenu dans une image : relisez toujours le document caviardé.",
    ],
    faq: [
      {
        question: "Comment vérifier que rien n'est envoyé ?",
        answer:
          "Ouvrez les outils de développement de votre navigateur, onglet Réseau, puis traitez un fichier : aucune requête ne transporte son contenu. Vous pouvez aussi couper la connexion après le premier chargement de l'outil.",
      },
      {
        question: "Le texte caviardé peut-il être retrouvé ?",
        answer:
          "Non : il est supprimé du contenu de la page avant que la zone soit noircie. Un simple rectangle posé par-dessus, lui, laisserait le texte lisible : ce n'est pas ce que fait DocuSûr.",
      },
      {
        question: "Et un document numérisé ?",
        answer:
          "La recherche de mots ne fonctionne que sur un PDF qui contient du texte. Sur un scan, tracez les zones à effacer avec « Censurer des zones », ou passez d'abord le document par l'OCR.",
      },
    ],
  },
  {
    slug: "juristes",
    label: "Juristes et avocats",
    title: "Outils PDF juristes : Bates, signature certificat | DocuSûr",
    description:
      "Numéroter les pièces (Bates), signer avec votre certificat, comparer deux versions, anonymiser une décision, dans votre navigateur.",
    heading: "Outils PDF pour les juristes et les avocats",
    intro:
      "Pièces numérotées, versions successives d'un contrat, documents couverts par le secret : DocuSûr traite ces fichiers sans les faire sortir de votre poste. " + LOCAL,
    sections: [
      {
        title: "Numérotation des pièces (Bates)",
        text:
          "« Numérotation Bates » numérote chaque page avec un préfixe et des zéros de tête (PIECE-000001), à l'angle de votre choix. « Fusionner PDF » assemble bordereau et pièces avec un signet par fichier, « Signets » corrige le plan, « Tampon » ajoute une mention comme CONFIDENTIEL.",
        tools: ["bates", "fusionner", "signets", "tampon", "numeros"],
      },
      {
        title: "Signature par certificat",
        text:
          "« Signature par certificat » signe le PDF avec votre certificat .p12 ou .pfx : la signature est calculée sur votre appareil, au format PDF standard (PKCS#7 détaché), et s'affiche dans les lecteurs PDF. « Vérifier une signature » contrôle les signatures d'un PDF reçu. « Empreinte SHA-256 » calcule l'empreinte d'un fichier pour vérifier qu'il n'a pas été modifié.",
        tools: ["signer-certificat", "verifier-signature", "empreinte"],
      },
      {
        title: "Versions, anonymisation, reprise",
        text:
          "« Comparer PDF » liste les lignes ajoutées ou supprimées entre deux versions, « Comparaison visuelle » surligne les différences de rendu. « Censurer PDF » supprime les noms d'une décision avant diffusion. « PDF en Word » reconstitue un acte en .docx modifiable (paragraphes, titres, tableaux), à relire.",
        tools: ["comparer", "comparer-visuel", "censurer", "pdf-word"],
      },
    ],
    limits: [
      "DocuSûr ne délivre pas de certificat : la valeur juridique de la signature dépend du vôtre. Le certificat de test n'en a aucune.",
      "La signature ne comporte pas d'horodatage par un tiers : l'heure enregistrée est celle de votre appareil.",
      "La comparaison porte sur le texte et le rendu des pages, pas sur le sens juridique des modifications.",
    ],
    faq: [
      {
        question: "Les pièces d'un dossier sont-elles transmises à un serveur ?",
        answer: "Non. " + LOCAL,
      },
      {
        question: "La numérotation Bates modifie-t-elle le contenu des pièces ?",
        answer:
          "Elle ajoute un texte sur chaque page, sans toucher au reste. Gardez l'original : une pièce numérotée est un nouveau fichier.",
      },
      {
        question: "Puis-je signer avec un certificat qualifié ?",
        answer:
          "Oui, si votre certificat est disponible en fichier .p12 ou .pfx. Les certificats stockés sur une carte ou une clé matérielle ne sont pas accessibles depuis le navigateur.",
      },
    ],
  },
];

export function metierPath(slug: string): string {
  return `${METIERS_PATH}/${slug}`;
}

export function findMetier(slug: string | undefined): Metier | undefined {
  return METIERS.find((m) => m.slug === slug);
}
