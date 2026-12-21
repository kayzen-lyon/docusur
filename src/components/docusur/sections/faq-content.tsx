/* eslint-disable react-refresh/only-export-components -- fichier de données (réponses en JSX), sans composant : rien à préserver au rechargement à chaud. */
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { COMPANY, HOST } from "@/lib/site";
import { PREMIUM_BUILD } from "@/lib/premium/flag";
import type { FaqEntry } from "../ui/Faq";
import { HOME_FAQ_PREMIUM, PRICING_FAQ_PREMIUM } from "./faq-premium";

/**
 * Questions fréquentes. Chaque réponse reprend un fait vérifiable dans le
 * code ou dans les pages légales : limites de taille (lib/pdf/shared.ts),
 * hébergeur (lib/site.ts), stockage local (politique de confidentialité).
 */
const HOME_FAQ_BASE: FaqEntry[] = [
  {
    question: "DocuSûr est-il vraiment gratuit ?",
    answer: (
      <p>
        Oui. Les {tools.length} outils sont gratuits, sans publicité : 5 traitements par jour sans compte, 20 par
        jour avec un compte KAYZEN gratuit. L'offre KAYZEN Perso (2,99 € par mois) retire la limite et traite les
        lots d'un coup.
      </p>
    ),
  },
  {
    question: "Où vont mes fichiers ?",
    answer: (
      <p>
        Nulle part. Vos documents sont ouverts par votre navigateur et traités dans sa mémoire : ils ne sont ni
        téléversés, ni copiés sur un serveur. Le site lui-même est servi par {HOST.name} (États-Unis), qui reçoit
        les données techniques de connexion, comme votre adresse IP, mais jamais vos documents. Le détail figure
        dans la <Link to="/politique-de-confidentialite">politique de confidentialité</Link>.
      </p>
    ),
  },
  {
    question: "Est-ce que cela fonctionne hors ligne ?",
    answer: (
      <p>
        Oui, après un premier chargement. La première utilisation d'un outil télécharge son moteur depuis notre
        site ; il fonctionne ensuite sans connexion.
      </p>
    ),
  },
  {
    question: "Quelle taille de fichier puis-je traiter ?",
    answer: (
      <p>
        Jusqu'à <strong>300 Mo par fichier</strong> et <strong>600 Mo au total</strong> pour un même traitement.
        Ces limites viennent de la mémoire du navigateur : au-delà, divisez le document avant de le traiter.
      </p>
    ),
  },
  {
    question: "Quels navigateurs sont pris en charge ?",
    answer: (
      <p>
        Les versions récentes de Chrome, Edge, Firefox et Safari, sur ordinateur, tablette et téléphone. Si un
        outil ne se lance pas, commencez par mettre votre navigateur à jour.
      </p>
    ),
  },
  {
    question: "La signature apposée a-t-elle une valeur juridique ?",
    answer: (
      <p>
        Non. Les outils « Mention de signature » et « Signature manuscrite » ajoutent un élément visible sur la
        page : un texte ou un tracé. Ce n'est pas une signature au sens du règlement eIDAS, et elle ne prouve ni
        l'identité du signataire ni l'intégrité du document.
      </p>
    ),
  },
  {
    question: "Que conserve DocuSûr sur mon appareil ?",
    answer: (
      <p>
        Trois choses, toutes dans votre navigateur : votre thème d'affichage, l'historique des noms de fichiers
        traités (effacé au bout d'une heure, ou à tout moment par le bouton « Effacer l'historique ») et le cache
        de l'application pour le fonctionnement hors ligne. Jamais le contenu de vos fichiers.
      </p>
    ),
  },
  {
    question: "Comment installer l'application ?",
    answer: (
      <p>
        Sur Chrome ou Edge, utilisez le bouton « Installer » qui apparaît dans l'en-tête ou dans le menu lorsque le
        navigateur le propose. Sur iPhone et iPad, ouvrez le site dans Safari, touchez « Partager », puis « Sur
        l'écran d'accueil ».
      </p>
    ),
  },
  {
    question: "Dois-je vérifier le fichier obtenu ?",
    answer: (
      <p>
        Oui, comme avec tout outil. Conservez toujours votre fichier d'origine et relisez le résultat, en
        particulier après une conversion, un caviardage ou une reconnaissance de texte.
      </p>
    ),
  },
  {
    question: `Qui est ${COMPANY.name} ?`,
    answer: (
      <p>
        {COMPANY.name} est une agence web qui travaille pour les entreprises de France et d'Europe. Elle conçoit, édite et maintient DocuSûr.
        Pour découvrir l'agence :{" "}
        <a href={COMPANY.website} target="_blank" rel="noopener noreferrer">
          {COMPANY.website.replace("https://www.", "")}
        </a>
        .
      </p>
    ),
  },
];

export const SECURITY_FAQ: FaqEntry[] = [
  {
    question: "Comment vérifier que rien n'est envoyé ?",
    answer: (
      <p>
        Ouvrez les outils de développement de votre navigateur, onglet « Réseau », puis lancez un traitement :
        aucune requête ne transporte votre fichier. Autre méthode : une fois l'outil chargé, coupez votre
        connexion ; le traitement aboutit quand même.
      </p>
    ),
  },
  {
    question: "Que se passe-t-il si je ferme l'onglet ?",
    answer: (
      <p>
        Le document en cours de traitement disparaît de la mémoire du navigateur. Seul l'historique des noms de
        fichiers subsiste, une heure au plus, sur votre appareil.
      </p>
    ),
  },
  {
    question: "Que vaut la protection par mot de passe ?",
    answer: (
      <p>
        L'outil « Protéger » chiffre le PDF en AES-256, au format standard lisible par tout lecteur. La solidité
        dépend de votre mot de passe : choisissez-le long. Si vous l'oubliez, nous ne pouvons pas le retrouver,
        puisque rien ne passe par nos serveurs.
      </p>
    ),
  },
  {
    question: "DocuSûr dépose-t-il des cookies ?",
    answer: (
      <p>
        Aucun cookie publicitaire, aucun outil de mesure d'audience tiers. Seuls vos réglages et l'historique
        récent sont enregistrés dans le stockage local de votre navigateur.
      </p>
    ),
  },
];

const PRICING_FAQ_BASE: FaqEntry[] = [
  {
    question: "Y a-t-il une limite d'utilisation ?",
    answer: (
      <p>
        Oui : 5 traitements par jour sans compte, 20 par jour avec un compte KAYZEN gratuit, fichier à fichier.
        KAYZEN Perso (2,99 € par mois) les rend illimités et permet le traitement par lot. Limite technique, pour
        tous : 300 Mo par fichier et 600 Mo au total pour un même traitement, à cause de la mémoire du navigateur.
      </p>
    ),
  },
  {
    question: "Faut-il créer un compte ?",
    answer: (
      <p>
        Non pour commencer : vous ouvrez un outil et vous l'utilisez. Un compte KAYZEN gratuit, valable aussi sur
        Studio AI et KleanPix, porte le quota à 20 traitements par jour. Vos fichiers ne quittent jamais votre
        appareil, avec ou sans compte.
      </p>
    ),
  },
  {
    question: "Qui finance DocuSûr ?",
    answer: (
      <p>
        DocuSûr est conçu et maintenu par {COMPANY.name}, sans publicité ni revente de données. Les outils
        sont gratuits ; aucun fichier ne passe par un serveur.
      </p>
    ),
  },
  {
    question: "Une offre payante est-elle prévue ?",
    answer: (
      <p>
        Oui : KAYZEN Perso, 2,99 € par mois, sans quota et par lot, sur DocuSûr, Studio AI et KleanPix. Une offre
        pour les organisations qui souhaitent leur propre instance est en préparation.
      </p>
    ),
  },
];

// Offre Premium ouverte (VITE_PREMIUM_ENABLED) : les réponses qui affirment
// « gratuit sans quota » ou « aucun paiement » sont remplacées par celles de
// faq-premium.tsx. Drapeau absent : les listes ci-dessus, telles quelles.
// `PREMIUM_BUILD` (et non `isPremiumEnabled()`) : évalué à la compilation, il
// retire faq-premium.tsx du paquet de démarrage quand l'offre est désactivée.
export const HOME_FAQ: FaqEntry[] = PREMIUM_BUILD
  ? HOME_FAQ_BASE.map((entry) => HOME_FAQ_PREMIUM[entry.question] ?? entry)
  : HOME_FAQ_BASE;

export const PRICING_FAQ: FaqEntry[] = PREMIUM_BUILD ? PRICING_FAQ_PREMIUM : PRICING_FAQ_BASE;
