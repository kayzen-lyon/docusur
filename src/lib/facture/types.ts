export type Nature = 'facture' | 'devis';
export type RegimeTva = 'tva' | 'franchise' | 'autoliquidation' | 'exoneration';

/** Champs du vendeur. Seuls ceux-ci peuvent être retenus sur l'appareil, à la demande. */
export interface Emetteur {
  nom: string;
  statut: 'ei' | 'societe';
  /** Société : « SAS au capital de 1 000 € ». */
  forme: string;
  adresse: string;
  siren: string;
  immatriculationEnCours: boolean;
  tva: string;
  email: string;
  telephone: string;
  assurance: string;
  iban: string;
}

export interface Client {
  type: 'pro' | 'particulier';
  nom: string;
  adresse: string;
  siren: string;
  tva: string;
  livraison: string;
  /** Adresse de facturation électronique, si elle diffère du SIREN. */
  electronique: string;
}

/** Les nombres restent tels que saisis (« 1 234,50 ») : ils sont lus par calculs.ts. */
export interface Ligne {
  designation: string;
  quantite: string;
  unite: string;
  prix: string;
  taux: string;
}

export interface Saisie {
  nature: Nature;
  /** Facture électronique : données structurées jointes au PDF. */
  facturX: boolean;
  numero: string;
  /** Dates au format AAAA-MM-JJ. */
  date: string;
  /** Facture : échéance. Devis : fin de validité. */
  echeance: string;
  /** Facture : date de la vente ou de la fin de la prestation. */
  dateOperation: string;
  bonCommande: string;
  operation: 'services' | 'biens' | 'mixte';
  regime: RegimeTva;
  motifExoneration: string;
  tvaDebits: boolean;
  /** Devis : lieu d'exécution et prix du devis (vide = gratuit). */
  lieu: string;
  prixDevis: string;
  penalites: string;
  escompte: string;
  paiement: string;
  notes: string;
  emetteur: Emetteur;
  client: Client;
  lignes: Ligne[];
  /** Logo PNG ou JPEG, en adresse `data:`. */
  logo: string;
}

export const EMETTEUR_VIDE: Emetteur = {
  nom: '', statut: 'ei', forme: '', adresse: '', siren: '', immatriculationEnCours: false,
  tva: '', email: '', telephone: '', assurance: '', iban: '',
};

export const LIGNE_VIDE: Ligne = { designation: '', quantite: '1', unite: '', prix: '', taux: '20' };

export const TAUX_TVA = ['20', '10', '8.5', '5.5', '2.1'];
