import { calculerTotaux } from './calculs';
import type { Saisie } from './types';

// Sources, relues le 29 décembre 2026 : fiches F31808 (facture) et F31144
// (devis) d'entreprendre.service-public.gouv.fr.
//
// Franchise en base : la TVA passe du CGI au CIBS le 1er janvier 2027, mais
// l'ancienne référence reste admise jusqu'au 30 juin 2028 (ordonnance
// n° 2026-671 du 27 juillet 2026). À remplacer avant cette date, une fois le
// nouvel article confirmé sur Légifrance.
export const MENTION_FRANCHISE = 'TVA non applicable, art. 293 B du CGI';

export const PENALITES_DEFAUT = "3 fois le taux d'intérêt légal";
export const ESCOMPTE_DEFAUT = 'Escompte pour paiement anticipé : néant';

const OPERATIONS = {
  services: 'Prestation de services',
  biens: 'Livraison de biens',
  mixte: 'Livraison de biens et prestation de services',
};

/** Une ligne à 0 % doit s'appuyer sur un texte d'exonération, comme le régime d'exonération. */
export const motifExige = ({ regime, lignes }: Saisie) =>
  regime === 'exoneration' || (regime === 'tva' && lignes.some(({ taux }) => Number(taux) === 0));

/** Nom du vendeur, suivi de « EI » pour un entrepreneur individuel (sauf s'il l'a déjà saisi). */
export function nomEmetteur({ emetteur }: Saisie): string {
  const nom = emetteur.nom.trim();
  return emetteur.statut === 'ei' && !/(^|\s)(EI|Entrepreneur individuel)(\s|$)/i.test(nom) ? `${nom} EI` : nom;
}

/** Mentions imprimées sous les totaux, dans l'ordre. */
export function mentions(saisie: Saisie): string[] {
  const { nature, regime, client, emetteur } = saisie;
  const lignes: string[] = [];
  if (regime === 'franchise') lignes.push(MENTION_FRANCHISE);
  if (regime === 'autoliquidation') lignes.push('Autoliquidation');
  if (motifExige(saisie)) lignes.push(saisie.motifExoneration.trim());
  lignes.push(`Nature de l'opération : ${OPERATIONS[saisie.operation]}`);
  if (nature === 'facture') {
    if (regime === 'tva' && saisie.tvaDebits) lignes.push("Option pour le paiement de la taxe d'après les débits");
    lignes.push(saisie.escompte.trim());
    lignes.push(`Pénalités de retard : ${saisie.penalites.trim()}, exigibles sans rappel`);
    // L'indemnité ne peut être réclamée qu'à un client professionnel.
    if (client.type === 'pro') lignes.push('Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 €');
  } else {
    lignes.push(saisie.prixDevis.trim() ? `Devis payant : ${saisie.prixDevis.trim()}` : 'Devis gratuit');
  }
  if (emetteur.assurance.trim()) lignes.push(`Assurance professionnelle : ${emetteur.assurance.trim()}`);
  return lignes;
}

/** Identité légale du vendeur, sur une ligne. */
export function identite(saisie: Saisie): string {
  const { emetteur } = saisie;
  const siren = emetteur.siren.replace(/\s/g, '');
  return [
    nomEmetteur(saisie),
    emetteur.statut === 'societe' ? emetteur.forme.trim() : '',
    emetteur.immatriculationEnCours ? "SIRET en cours d'attribution" : `${siren.length === 14 ? 'SIRET' : 'SIREN'} ${siren}`,
    emetteur.tva.trim() ? `TVA ${emetteur.tva.replace(/\s/g, '').toUpperCase()}` : '',
  ].filter(Boolean).join(' · ');
}

/** Le numéro de TVA du vendeur n'est exigé qu'au-dessus de 150 € hors taxes. */
export const tvaEmetteurExigee = (saisie: Saisie) =>
  saisie.nature === 'facture' && (saisie.regime === 'autoliquidation'
    || (saisie.regime === 'tva' && calculerTotaux(saisie.lignes, saisie.regime).ht > 15_000));
