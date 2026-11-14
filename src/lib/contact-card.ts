/**
 * Carte de contact numérique : source unique des coordonnées affichées,
 * des cibles des trois QR codes et du contenu de la vCard.
 *
 * Lu par le composant ContactCard (navigateur) et par scripts/gen-qr.mjs
 * (Node lit ce fichier TypeScript directement) : uniquement des constantes,
 * sans import ni syntaxe propre à TypeScript hors annotations effaçables.
 *
 * Adresse : celle des LOCAUX (6 rue de Bourgogne), comme la fiche Google de
 * KAYZEN. Le siège (6 rue Pierre Termier) reste réservé aux pages légales
 * (src/lib/site.ts) — même règle que sur kayzen-lyon.com.
 */

/** Fiche Google de KAYZEN, par son CID : identifiant stable de l'établissement. */
const GOOGLE_PLACE_URL = "https://maps.google.com/?cid=13733496944041442777";

export const CONTACT_CARD = {
  name: "KAYZEN",
  product: "DocuSûr",
  subtitle: "Agence web · Lyon",
  email: "contact@kayzen-lyon.fr",
  phoneDisplay: "04 87 77 68 61",
  phoneE164: "+33487776861",
  street: "6 rue de Bourgogne",
  postalCode: "69009",
  city: "Lyon",
  country: "France",
  latitude: 45.7758039,
  longitude: 4.8051837,
  hours: "Lun – Ven, 9 h – 19 h",
  agencyUrl: "https://www.kayzen-lyon.com",
  siteUrl: "https://docusur.kayzen-lyon.com",
  mapsUrl: GOOGLE_PLACE_URL,
  /**
   * Le lien direct « écrire un avis » (search.google.com/local/writereview)
   * exige un Place ID, inconnu à ce jour : la fiche ouverte par son CID
   * affiche les avis et le bouton « Rédiger un avis ».
   */
  reviewsUrl: GOOGLE_PLACE_URL,
  vcardPath: "/kayzen-docusur.vcf",
} as const;

export type QrPanelId = "site" | "maps" | "avis";

export interface QrPanel {
  id: QrPanelId;
  label: string;
  description: string;
  href: string;
  /** Image vectorielle du QR code, servie depuis public/qr/. */
  image: string;
}

export const QR_PANELS: readonly QrPanel[] = [
  { id: "site", label: "Site", description: "Ouvrir DocuSûr", href: CONTACT_CARD.siteUrl, image: "/qr/site.svg" },
  { id: "maps", label: "Plan", description: "Nous trouver sur Google Maps", href: CONTACT_CARD.mapsUrl, image: "/qr/maps.svg" },
  { id: "avis", label: "Avis", description: "Laisser un avis Google", href: CONTACT_CARD.reviewsUrl, image: "/qr/avis.svg" },
];

/** Échappe une valeur texte de vCard 3.0 (RFC 2426, § 4). */
function escapeVcard(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/** Contenu de la vCard (fin de ligne CRLF, imposée par la norme). */
export function buildVcard(): string {
  const c = CONTACT_CARD;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${escapeVcard(c.name)}`,
    `N:${escapeVcard(c.name)};;;;`,
    `ORG:${escapeVcard(c.name)}`,
    `TITLE:${escapeVcard("Agence web à Lyon, éditrice de DocuSûr")}`,
    `TEL;TYPE=WORK,VOICE:${c.phoneE164}`,
    `EMAIL;TYPE=WORK,INTERNET:${c.email}`,
    `URL;TYPE=WORK:${c.agencyUrl}`,
    `URL:${c.siteUrl}`,
    `ADR;TYPE=WORK:;;${escapeVcard(c.street)};${escapeVcard(c.city)};;${c.postalCode};${escapeVcard(c.country)}`,
    `GEO:${c.latitude};${c.longitude}`,
    `NOTE:${escapeVcard(`DocuSûr : la boîte à outils documents qui traite vos fichiers dans le navigateur. ${c.hours}.`)}`,
    "END:VCARD",
  ];
  return `${lines.join("\r\n")}\r\n`;
}
