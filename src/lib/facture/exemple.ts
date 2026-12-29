import { ESCOMPTE_DEFAUT, PENALITES_DEFAUT } from './mentions';
import { EMETTEUR_VIDE, LIGNE_VIDE, type Ligne, type Saisie } from './types';

// Données fictives, pour les tests seulement.
export const ligne = (champs: Partial<Ligne> = {}): Ligne => ({ ...LIGNE_VIDE, designation: 'Création du site', prix: '100', ...champs });

export const saisie = (champs: Partial<Saisie> = {}): Saisie => ({
  nature: 'facture', facturX: false, numero: 'F-2026-001', date: '2026-12-29', echeance: '2027-01-28', dateOperation: '2026-12-20',
  bonCommande: '', operation: 'services', regime: 'tva', motifExoneration: '', tvaDebits: false, lieu: '', prixDevis: '',
  penalites: PENALITES_DEFAUT, escompte: ESCOMPTE_DEFAUT, paiement: 'Virement', notes: '', logo: '',
  emetteur: { ...EMETTEUR_VIDE, nom: 'Camille Élan', adresse: "1 rue de l'Église\n69001 Lyon", siren: '732 829 320', tva: 'FR44732829320' },
  client: { type: 'pro', nom: 'Société Noël', adresse: '2 allée des Chênes\n69002 Lyon', siren: '732829320', tva: '', livraison: '', electronique: '' },
  lignes: [ligne()], ...champs,
});
