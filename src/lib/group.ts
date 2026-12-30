/**
 * Liens vers www.kayzen-lyon.com et les autres applications du groupe.
 *
 * Source unique pour le bandeau haut, le méga-menu « KAYZEN », le panneau
 * mobile et le pied de page. Les adresses des applications reprennent
 * `ecosystem.json` de www (publié sur https://www.kayzen-lyon.com/ecosystem.json) ;
 * le paramètre `ref=docusur` identifie le site d'origine du visiteur.
 */

export const WWW = "https://www.kayzen-lyon.com";

export const GROUP_LINKS = {
  home: `${WWW}/`,
  services: `${WWW}/services`,
  products: `${WWW}/produits`,
  pricing: `${WWW}/tarifs`,
  portfolio: `${WWW}/portfolio`,
  method: `${WWW}/expertise`,
  news: `${WWW}/actualites`,
  contact: `${WWW}/contact`,
  /** « Réserver un échange de 30 min ». */
  appointment: `${WWW}/rendez-vous`,
  /** « Obtenir mon devis ». */
  quote: `${WWW}/#devis`,
} as const;

export const APPOINTMENT_LABEL = "Réserver un échange de 30 min";
export const QUOTE_LABEL = "Obtenir mon devis";

/** Même remise et même date de fin que www (src/data/promo.ts de kayzen-cf). */
export const PROMO = {
  percent: 30,
  endsOn: "2026-12-31",
  endsLabel: "31/12/2026",
} as const;

/** Premier instant où l'offre n'est plus valable (heure de Paris). */
const PROMO_END = Date.parse("2027-01-01T00:00:00+01:00");

export const isPromoActive = (now: number = Date.now()): boolean => now < PROMO_END;

const REF = "docusur";

export interface GroupApp {
  id: string;
  name: string;
  /** Adresse de l'application, avec le paramètre d'origine. */
  href: string;
  /** Vignette 400 × 225 servie par ce site (CSP : `img-src 'self'`). */
  thumb: string;
  /** Phrase courte pour les menus. */
  blurb: string;
}

const withRef = (url: string): string => `${url}?ref=${REF}`;

const app = (id: string, name: string, href: string, thumb: string, blurb: string): GroupApp => ({
  id,
  name,
  href,
  thumb,
  blurb,
});

/** Les neuf applications phares, dans l'ordre de www (pied de page). */
export const FEATURED_APPS: readonly GroupApp[] = [
  app("email", "Em@il by KAYZEN", withRef("https://email.kayzen-lyon.com/"), "/apps/email.webp", "Messagerie sécurisée pour Windows, version de test"),
  app("uptosell", "UptoSell", withRef("https://uptosell.kayzen-lyon.com/"), "/apps/uptosell.webp", "Prospection B2B, chaque message validé"),
  app("juris", "JURIS LIMEN", withRef("https://juris.kayzen-lyon.com/"), "/apps/juris.webp", "Assistant juridique"),
  app("crm", "KAYZEN CRM", withRef("https://crm.kayzen-lyon.com/"), "/apps/crm.webp", "Relation client installée par KAYZEN"),
  app("inbox", "KAYZEN Inbox", withRef("https://www.kayzen-lyon.com/portfolio/kayzen-inbox"), "/apps/inbox.webp", "Tri de boîte mail, en développement"),
  app("kleaner", "Kleaner by KAYZEN", withRef("https://kleaner.kayzen-lyon.com/"), "/apps/kleaner.webp", "Nettoyage de l'ordinateur"),
  app("zip", "K. Zip", withRef("https://zip.kayzen-lyon.com/"), "/apps/zip.webp", "Compresser, extraire et analyser ses archives"),
  app("kayz", "KAYZ", withRef("https://assistant.kayzen-lyon.com/"), "/apps/kayz.webp", "Assistant IA, chat et voix"),
  app("kloud", "Kayzen Kloud", withRef("https://kloud.kayzen-lyon.com/"), "/apps/kloud.webp", "Votre compte Telegram en lecteur Windows"),
];

/** Entrées du méga-menu « KAYZEN » : le site de l'agence. */
export const AGENCY_LINKS: readonly { label: string; href: string; desc: string }[] = [
  { label: "Services", href: GROUP_LINKS.services, desc: "Sites, applications métier, référencement, conformité" },
  { label: "Produits", href: GROUP_LINKS.products, desc: "Toutes les applications KAYZEN" },
  { label: "Tarifs", href: GROUP_LINKS.pricing, desc: "Prix publiés, paiement en trois étapes" },
  { label: "Portfolio", href: GROUP_LINKS.portfolio, desc: "Réalisations documentées" },
  { label: "Méthode", href: GROUP_LINKS.method, desc: "Comment nous travaillons" },
  { label: "Contact", href: GROUP_LINKS.contact, desc: "Écrire à l'équipe" },
];
