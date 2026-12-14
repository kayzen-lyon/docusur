/**
 * Source unique de vérité : domaine canonique et identité de l'éditeur.
 *
 * Avant ce fichier, le SIRET, l'adresse, l'adresse de contact et le domaine
 * étaient recopiés en dur dans huit fichiers — et divergeaient (deux adresses
 * de contact, `docusur.vercel.app` au lieu du domaine de production).
 *
 * Identité alignée sur le site kayzen-lyon.com (src/lib/constants.ts) :
 * depuis le 30 septembre 2026, l'activité est exercée en entreprise
 * individuelle ; la SASU KAYZEN (SIRET 999 418 346 00014) est dissoute.
 */

/** Domaine de production. `docusur.vercel.app` y est redirigé (vercel.json). */
export const SITE_URL = "https://docusur.kayzen-lyon.com";

/** URL absolue d'un chemin du site, sans barre finale parasite. */
export function absoluteUrl(path = "/"): string {
  const clean = path === "/" ? "/" : `/${path.replace(/^\/+|\/+$/g, "")}`;
  return `${SITE_URL}${clean}`;
}

export const COMPANY = {
  /** Nom commercial — celui que l'on affiche partout. */
  name: "KAYZEN",
  /** Nom commercial suivi de « EI », pour le pied de page et les documents. */
  legalName: "KAYZEN EI",
  /** Code source public (AGPL-3.0, imposée par MuPDF). */
  sourceCode: "https://github.com/kayzen-lyon/docusur",
  legalForm: "Entreprise individuelle (micro-entreprise)",
  /**
   * Personne physique exploitante. Affichée uniquement là où la loi l'impose
   * (mentions légales, LCEN art. 6-III) — même règle que sur kayzen-lyon.com.
   */
  director: "Tarek BELHADJ",
  siren: "493 857 262",
  siret: "493 857 262 00098",
  ape: "62.01Z",
  registeredOffice: "6 rue Pierre Termier, 69009 Lyon, France",
  /** Le même siège, découpé pour les données structurées (schema.org). */
  address: {
    street: "6 rue Pierre Termier",
    postalCode: "69009",
    city: "Lyon",
    countryCode: "FR",
  },
  city: "Lyon",
  email: "contact@kayzen-lyon.fr",
  phoneDisplay: "+33 4 87 77 68 61",
  phoneHref: "tel:+33487776861",
  /** Le même numéro au format international E.164. */
  phoneE164: "+33487776861",
  website: "https://www.kayzen-lyon.com",
} as const;

export const HOST = {
  name: "Cloudflare, Inc.",
  address: "101 Townsend St, San Francisco, CA 94107, États-Unis",
  website: "https://www.cloudflare.com",
} as const;

/** Bureau d'enregistrement du nom de domaine et gestionnaire du DNS. */
export const REGISTRAR = {
  name: "IONOS SARL",
  address: "7 place de la Gare, 57200 Sarreguemines, France",
  phone: "0970 808 911",
  website: "https://www.ionos.fr",
} as const;

export const CONTACT_MAILTO = `mailto:${COMPANY.email}`;

/** Médiateur de la consommation auquel l'éditeur a adhéré (art. L. 612-1 du code de la consommation). */
export interface Mediator {
  name: string;
  address: string;
  website: string;
}

/**
 * À RENSEIGNER AVANT D'OUVRIR LA VENTE. Tant que cette constante vaut `null`,
 * le paragraphe « médiation de la consommation » des conditions de vente
 * n'est pas affiché : aucune coordonnée n'est inventée. Vendre à des
 * consommateurs sans médiateur désigné expose à une amende administrative.
 */
export const MEDIATOR = null as Mediator | null;
