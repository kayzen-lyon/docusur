import { lireAdresse } from './adresse';
import { calculerTotaux, joursEntre, tauxLisible, totalLigne } from './calculs';
import { motifExige, tvaEmetteurExigee } from './mentions';
import type { Saisie } from './types';

/** Clé de Luhn : un chiffre sur deux est doublé, en partant de la droite. */
function luhn(chiffres: string): boolean {
  const somme = [...chiffres].reverse().reduce((total, chiffre, index) => {
    const valeur = Number(chiffre) * (index % 2 ? 2 : 1);
    return total + (valeur > 9 ? valeur - 9 : valeur);
  }, 0);
  return somme > 0 && somme % 10 === 0;
}

const LA_POSTE = '356000000';

/** SIREN ou SIRET sans faute de frappe. */
export function sirenValide(texte: string): boolean {
  const chiffres = texte.replace(/\s/g, '');
  if (!/^(\d{9}|\d{14})$/.test(chiffres) || !luhn(chiffres.slice(0, 9))) return false;
  // Les établissements de La Poste ne suivent pas la clé sur 14 chiffres.
  return chiffres.startsWith(LA_POSTE) || luhn(chiffres);
}

/** Un numéro français se vérifie en entier : sa clé numérique se déduit du SIREN. */
export function tvaValide(texte: string): boolean {
  const numero = texte.replace(/\s/g, '').toUpperCase();
  if (!numero.startsWith('FR')) return /^[A-Z]{2}[0-9A-Z+*]{2,13}$/.test(numero);
  const lu = /^FR([0-9A-Z]{2})(\d{9})$/.exec(numero);
  if (!lu) return false;
  return !/^\d{2}$/.test(lu[1]) || Number(lu[1]) === (12 + 3 * (Number(lu[2]) % 97)) % 97;
}

/** Au-delà, les colonnes du PDF débordent : 99 999 999,99 € par ligne. */
const MAX_LIGNE = 9_999_999_999;

export function ibanValide(texte: string): boolean {
  const iban = texte.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const chiffres = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (lettre) => String(lettre.charCodeAt(0) - 55));
  return BigInt(chiffres) % 97n === 1n;
}

const MESSAGE_ADRESSE = 'Indiquez la rue, puis à la ligne le code postal et la ville (exemple : 69001 Lyon). France seulement, hors Monaco et collectivités du Pacifique et de l’Atlantique.';

/** Ordre des champs à l'écran : le clavier va à la première erreur visible. */
const ORDRE = ['emetteur.nom', 'emetteur.forme', 'emetteur.adresse', 'emetteur.siren', 'emetteur.tva', 'emetteur.email', 'emetteur.iban', 'client.type', 'client.nom',
  'client.adresse', 'client.livraison', 'client.siren', 'client.tva', 'client.electronique', 'regime', 'motifExoneration', 'lignes', 'penalites', 'escompte'];
const rang = (cle: string) => ORDRE.findIndex((debut) => cle.startsWith(debut));

/** Adresse d'un champ (« client.nom », « lignes.2.prix ») → message. L'ordre suit le formulaire. */
export type Erreurs = Record<string, string>;

/** Un numéro de TVA français finit par le SIREN de l'entreprise. */
const tvaDuSiren = (tva: string, siren: string) =>
  /^FR/i.test(tva.trim()) && tva.replace(/\s/g, '').slice(-9) === siren.replace(/\s/g, '').slice(0, 9);

const ADRESSE_ELECTRONIQUE = /^[A-Za-z0-9_.-]{9,125}$/;

/** Exigences propres à la facture électronique, en plus des contrôles communs. */
function controlerFacturX({ emetteur, client, numero, regime }: Saisie): Erreurs {
  const erreurs: Erreurs = {};
  const siren = client.siren.replace(/\s/g, '').slice(0, 9);
  const electronique = client.electronique.replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/_-]{1,35}$/.test(numero.trim())) erreurs.numero = 'Facture électronique : 35 caractères au plus, lettres sans accent, chiffres et + - _ / seulement.';
  if (!lireAdresse(emetteur.adresse)) erreurs['emetteur.adresse'] = MESSAGE_ADRESSE;
  if (emetteur.immatriculationEnCours) erreurs['emetteur.siren'] = 'Une facture électronique exige un SIREN déjà attribué : décochez « Immatriculation en cours ».';
  if (!emetteur.tva.trim() && regime === 'tva') erreurs['emetteur.tva'] = 'Votre numéro de TVA est obligatoire sur une facture électronique avec TVA.';
  else if (emetteur.tva.trim() && !tvaDuSiren(emetteur.tva, emetteur.siren)) erreurs['emetteur.tva'] = 'Ce numéro de TVA ne correspond pas à votre SIREN.';
  if (client.tva.trim() && !tvaDuSiren(client.tva, client.siren)) erreurs['client.tva'] = 'Ce numéro de TVA ne correspond pas au SIREN du client.';
  if (client.type !== 'pro') erreurs['client.type'] = "Le format Factur-X s'adresse ici aux clients professionnels établis en France.";
  if (!lireAdresse(client.adresse)) erreurs['client.adresse'] = MESSAGE_ADRESSE;
  if (client.livraison.trim() && !lireAdresse(client.livraison)) erreurs['client.livraison'] = MESSAGE_ADRESSE;
  if (!sirenValide(client.siren)) erreurs['client.siren'] = 'Le SIREN du client est obligatoire sur une facture électronique.';
  if (electronique && (!ADRESSE_ELECTRONIQUE.test(electronique) || !electronique.startsWith(siren))) {
    erreurs['client.electronique'] = 'Cette adresse doit commencer par le SIREN du client (exemple : 732829320_COMPTA).';
  }
  return erreurs;
}

export function controler(saisie: Saisie): Erreurs {
  const communes = controlerCommun(saisie);
  if (saisie.nature !== 'facture' || !saisie.facturX) return communes;
  // Un champ vide garde son message d'origine, plus précis.
  const erreurs: Erreurs = { ...controlerFacturX(saisie), ...communes };
  return Object.fromEntries(Object.entries(erreurs).sort(([a], [b]) => rang(a) - rang(b)));
}

const DATE = /^20\d{2}-\d{2}-\d{2}$/;

function controlerCommun(saisie: Saisie): Erreurs {
  const { emetteur, client, lignes, regime } = saisie;
  const facture = saisie.nature === 'facture';
  const erreurs: Erreurs = {};
  const exiger = (cle: string, valeur: string, message: string) => { if (!/[^\s\p{C}]/u.test(valeur)) erreurs[cle] = message; };

  exiger('numero', saisie.numero, 'Indiquez le numéro du document.');
  exiger('date', saisie.date, 'Indiquez la date du document.');
  exiger('echeance', saisie.echeance, facture ? "Indiquez la date d'échéance." : "Indiquez jusqu'à quand le devis est valable.");
  if (saisie.date && saisie.echeance && saisie.echeance < saisie.date) erreurs.echeance = 'Cette date précède celle du document.';
  if (facture) exiger('dateOperation', saisie.dateOperation, 'Indiquez la date de la vente ou de la fin de la prestation.');

  for (const cle of ['date', 'echeance', 'dateOperation'] as const) {
    if (saisie[cle] && !DATE.test(saisie[cle])) erreurs[cle] = "Vérifiez l'année de cette date.";
  }

  exiger('emetteur.nom', emetteur.nom, 'Indiquez votre nom ou celui de votre société.');
  if (emetteur.statut === 'societe') exiger('emetteur.forme', emetteur.forme, 'Indiquez la forme juridique et le capital.');
  exiger('emetteur.adresse', emetteur.adresse, 'Indiquez votre adresse.');
  if (!emetteur.immatriculationEnCours && !sirenValide(emetteur.siren)) {
    erreurs['emetteur.siren'] = 'Indiquez un SIREN (9 chiffres) ou un SIRET (14 chiffres) valide.';
  }
  if (emetteur.tva.trim() ? !tvaValide(emetteur.tva) : tvaEmetteurExigee(saisie)) {
    erreurs['emetteur.tva'] = emetteur.tva.trim()
      ? 'Ce numéro de TVA est invalide (exemple : FR12345678901).'
      : 'Votre numéro de TVA est obligatoire sur cette facture.';
  }
  if (emetteur.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emetteur.email.trim())) erreurs['emetteur.email'] = 'Cet e-mail est incomplet.';
  if (emetteur.iban.trim() && !ibanValide(emetteur.iban)) erreurs['emetteur.iban'] = 'Cet IBAN est invalide : vérifiez les chiffres.';

  exiger('client.nom', client.nom, 'Indiquez le nom du client.');
  if (client.type === 'pro') {
    exiger('client.adresse', client.adresse, "Indiquez l'adresse du client.");
    if (client.siren.trim() && !sirenValide(client.siren)) erreurs['client.siren'] = 'Ce SIREN ou SIRET est invalide.';
    if (client.tva.trim() ? !tvaValide(client.tva) : facture && regime === 'autoliquidation') {
      erreurs['client.tva'] = client.tva.trim() ? 'Ce numéro de TVA est invalide.' : 'En autoliquidation, le numéro de TVA du client est obligatoire.';
    }
  }

  if (regime === 'autoliquidation' && client.type !== 'pro') erreurs.regime = "L'autoliquidation ne s'applique qu'à un client professionnel.";
  if (motifExige(saisie)) exiger('motifExoneration', saisie.motifExoneration, "Indiquez le texte qui justifie l'absence de TVA.");

  lignes.forEach((ligne, index) => {
    exiger(`lignes.${index}.designation`, ligne.designation, 'Décrivez le produit ou la prestation.');
    if (totalLigne({ ...ligne, prix: '0' }) === null) erreurs[`lignes.${index}.quantite`] = 'Quantité illisible (3 décimales au plus).';
    if (totalLigne({ ...ligne, quantite: '1' }) === null) erreurs[`lignes.${index}.prix`] = 'Prix illisible (4 décimales au plus).';
    if (Math.abs(totalLigne(ligne) ?? 0) > MAX_LIGNE) erreurs[`lignes.${index}.prix`] = 'Montant trop élevé pour cet outil.';
  });
  if (!lignes.length) erreurs.lignes = 'Ajoutez au moins une ligne.';
  else {
    const { ht, tva } = calculerTotaux(lignes, regime);
    const negatif = tva.find(({ base }) => base < 0);
    if (ht < 0) erreurs.lignes = "Le total est négatif : cet outil ne crée pas d'avoir.";
    else if (negatif) erreurs.lignes = `La remise dépasse le montant facturé à ${tauxLisible(negatif.taux)} : appliquez-la au bon taux de TVA.`;
  }

  if (facture) {
    exiger('penalites', saisie.penalites, 'Indiquez le taux des pénalités de retard.');
    exiger('escompte', saisie.escompte, "Indiquez les conditions d'escompte.");
  }
  return erreurs;
}

/** Points à vérifier qui n'empêchent pas de créer le document. */
export function avertir(saisie: Saisie): string[] {
  if (saisie.nature !== 'facture') return [];
  const avis: string[] = [];
  if (saisie.facturX) {
    avis.push("DocuSûr ne transmet rien : déposez ce fichier sur votre plateforme agréée. N'ouvrez pas le PDF dans un autre outil pour le modifier, il pourrait perdre ses données.");
  }
  if (saisie.client.type === 'pro' && !saisie.client.siren.trim() && !saisie.facturX) {
    avis.push('Le SIREN du client professionnel manque : il devient obligatoire pour les PME et micro-entreprises le 1er septembre 2027.');
  }
  if (saisie.regime === 'exoneration' && saisie.client.type === 'pro' && !(saisie.client.tva.trim() && saisie.emetteur.tva.trim())) {
    avis.push("Pour une vente à une entreprise d'un autre pays de l'Union européenne, ajoutez votre numéro de TVA et celui du client.");
  }
  if (saisie.client.type === 'particulier' && !saisie.client.adresse.trim()) {
    avis.push("L'adresse du client manque : elle est obligatoire, sauf si le particulier s'y oppose.");
  }
  if (saisie.client.type === 'particulier' && saisie.operation !== 'services') {
    avis.push('Pour certains biens (électroménager, informatique, meubles…), rappelez dans les notes la garantie légale de conformité de 2 ans.');
  }
  if (saisie.client.type === 'pro' && joursEntre(saisie.date, saisie.echeance) > 60) {
    avis.push("L'échéance dépasse 60 jours : entre professionnels, c'est en général le maximum légal.");
  }
  return avis;
}
