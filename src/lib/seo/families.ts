/**
 * Familles d'outils : une page par intention de recherche (« convertir un
 * PDF », « signer un PDF »…). Le nom de la famille est la valeur `category`
 * de chaque outil dans src/constants/tools.ts.
 *
 * Règle de rédaction : chaque phrase décrit un outil qui existe et ce qu'il
 * fait réellement, limites comprises.
 *
 * Importé par Node au build (prérendu, sitemap) : pas d'alias `@/`, imports
 * relatifs avec l'extension `.ts`.
 */

export interface ToolFamily {
  /** Valeur de `category` dans tools.ts, et libellé court des menus. */
  name: string;
  /** Adresse de la page, sans barre finale. Elle ne change jamais. */
  path: string;
  title: string;
  description: string;
  heading: string;
  /** Une phrase, sous le titre de la famille dans le catalogue. */
  blurb: string;
  faq: { question: string; answer: string }[];
}

export const FAMILIES: readonly ToolFamily[] = [
  {
    name: "Organiser",
    path: "/organiser-pdf",
    title: "Organiser un PDF : fusionner, diviser, compresser | DocuSûr",
    description:
      "Fusionnez, divisez, compressez, pivotez et réordonnez les pages d'un PDF. Traitement dans votre navigateur, sans téléversement.",
    heading: "Organiser un PDF",
    blurb: "Fusionner, diviser, compresser, pivoter ou réordonner des pages.",
    faq: [
      {
        question: "Comment réunir plusieurs PDF en un seul ?",
        answer: "Ouvrez « Fusionner PDF », déposez de 2 à 20 fichiers et placez-les dans l'ordre voulu. L'outil peut ajouter un signet par document.",
      },
      {
        question: "Peut-on alléger un PDF en gardant le texte copiable ?",
        answer: "Oui, avec le niveau « Sans perte » de « Compresser PDF ». Les autres niveaux réduisent davantage le poids, mais transforment les pages en images.",
      },
    ],
  },
  {
    name: "Convertir",
    path: "/convertir-pdf",
    title: "Convertir un PDF en Word, Excel, JPG | DocuSûr",
    description:
      "PDF en Word, Excel, PowerPoint, JPG ou texte, et l'inverse. La conversion se fait dans votre navigateur, sans téléversement.",
    heading: "Convertir un PDF",
    blurb: "Passer du PDF à Word, Excel, PowerPoint, image ou texte, et l'inverse.",
    faq: [
      {
        question: "La mise en page est-elle conservée du PDF vers Word ?",
        answer: "L'outil reconstitue les titres, les tableaux et les images dans un fichier .docx modifiable. Sur une mise en page complexe, une relecture reste nécessaire.",
      },
      {
        question: "Peut-on convertir un document Word en PDF ?",
        answer: "Oui, à partir d'un fichier .docx. L'outil reprend le texte du document, sans ses images.",
      },
    ],
  },
  {
    name: "Modifier",
    path: "/modifier-pdf",
    title: "Modifier un PDF : texte, images, formulaire | DocuSûr",
    description:
      "Changez le texte et les images d'un PDF, remplissez un formulaire, ajoutez numéros, filigrane ou tampon. Sans téléversement.",
    heading: "Modifier un PDF",
    blurb: "Changer le texte, remplir un formulaire, numéroter, tamponner, annoter.",
    faq: [
      {
        question: "Peut-on changer le texte déjà présent dans un PDF ?",
        answer: "Oui, avec « Modifier un PDF » : vous modifiez les textes et les images du document, et vous pouvez en ajouter. Le texte d'un scan, lui, est une image : il ne se modifie pas ainsi.",
      },
      {
        question: "Comment remplir un formulaire PDF ?",
        answer: "Ouvrez « Remplir un formulaire », complétez les champs, puis enregistrez. « Aplatir un formulaire » fige ensuite les réponses dans la page.",
      },
    ],
  },
  {
    name: "Signer et protéger",
    path: "/signer-proteger-pdf",
    title: "Signer et protéger un PDF, sans l'envoyer | DocuSûr",
    description:
      "Signez un PDF, chiffrez-le par mot de passe, caviardez ou anonymisez son contenu. Vos fichiers restent sur votre appareil.",
    heading: "Signer et protéger un PDF",
    blurb: "Signer, chiffrer par mot de passe, caviarder, anonymiser.",
    faq: [
      {
        question: "Le texte caviardé peut-il être retrouvé ?",
        answer: "Les outils de censure suppriment le texte du fichier : ce n'est pas un simple rectangle noir posé dessus. Relisez toujours le résultat avant de le transmettre.",
      },
      {
        question: "Quelle différence entre signature manuscrite et signature par certificat ?",
        answer: "La première appose l'image de votre signature. La seconde signe le fichier avec votre certificat .p12 ou .pfx, ce qui permet de contrôler ensuite qu'il n'a pas été modifié.",
      },
    ],
  },
  {
    name: "Scanner et images",
    path: "/scanner-images",
    title: "Scanner, OCR et outils image en ligne | DocuSûr",
    description:
      "Scannez avec la caméra, rendez un scan cherchable par OCR, compressez et convertissez vos images. Tout se fait dans votre navigateur.",
    heading: "Scanner des documents et traiter des images",
    blurb: "Numériser, reconnaître le texte, compresser ou convertir une image.",
    faq: [
      {
        question: "Comment rendre un document scanné cherchable ?",
        answer: "Déposez le PDF ou l'image dans « OCR PDF » : l'outil reconnaît le texte et le rend cherchable. Un scan net et droit donne un meilleur résultat.",
      },
      {
        question: "Comment ouvrir une photo HEIC d'iPhone sur un autre appareil ?",
        answer: "Convertissez-la avec « HEIC en JPG » : le fichier obtenu s'ouvre partout.",
      },
    ],
  },
  {
    name: "Analyser et extraire",
    path: "/analyser-pdf",
    title: "Analyser un PDF, comparer et extraire | DocuSûr",
    description:
      "Comparez deux PDF, récupérez images, liens et pièces jointes, contrôlez l'accessibilité d'un document. Sans téléversement.",
    heading: "Analyser un PDF et en extraire le contenu",
    blurb: "Comparer deux versions, récupérer images, liens et pièces jointes.",
    faq: [
      {
        question: "Comment repérer les différences entre deux versions d'un PDF ?",
        answer: "Déposez les deux fichiers dans « Comparaison visuelle » pour voir ce qui change sur les pages, ou dans « Comparer PDF » pour comparer leur texte.",
      },
      {
        question: "Peut-on récupérer les images d'un PDF ?",
        answer: "Oui : « Extraire les images » les réunit en PNG dans une archive ZIP.",
      },
    ],
  },
];

/** Anciens noms de famille, encore présents dans des liens « ?categorie= » partagés. */
const LEGACY_NAMES: Record<string, string> = {
  Gestion: "Organiser",
  Conversion: "Convertir",
  Édition: "Modifier",
  Sécurité: "Signer et protéger",
  Avancé: "Analyser et extraire",
};

export function findFamily(name: string | null | undefined): ToolFamily | undefined {
  if (!name) return undefined;
  const current = LEGACY_NAMES[name] ?? name;
  return FAMILIES.find((family) => family.name === current);
}

export function findFamilyByPath(path: string): ToolFamily | undefined {
  return FAMILIES.find((family) => family.path === path);
}

/** Page de la famille ; à défaut, le catalogue complet. */
export function familyPath(name: string): string {
  return findFamily(name)?.path ?? "/outils";
}
