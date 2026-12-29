import { EMETTEUR_VIDE, type Emetteur } from './types';

// Coordonnées du vendeur, retenues sur l'appareil seulement si la case est
// cochée. Rien d'autre n'est enregistré : ni client, ni lignes, ni montants.
export const CLE_EMETTEUR = 'docusur:facture:emetteur';

export function lireEmetteur(): Emetteur | null {
  try {
    const lu: unknown = JSON.parse(window.localStorage.getItem(CLE_EMETTEUR) ?? 'null');
    if (!lu || typeof lu !== 'object' || Array.isArray(lu)) return null;
    // Seuls les champs connus, et du bon type, sont repris.
    const valides = Object.entries(lu).filter(([cle, valeur]) =>
      cle in EMETTEUR_VIDE && typeof valeur === typeof EMETTEUR_VIDE[cle as keyof Emetteur]);
    const emetteur: Emetteur = { ...EMETTEUR_VIDE, ...Object.fromEntries(valides) };
    return { ...emetteur, statut: emetteur.statut === 'societe' ? 'societe' : 'ei' };
  } catch {
    return null;
  }
}

/** `null` efface les coordonnées. Renvoie faux si le navigateur refuse l'enregistrement. */
export function retenirEmetteur(emetteur: Emetteur | null): boolean {
  try {
    if (emetteur) window.localStorage.setItem(CLE_EMETTEUR, JSON.stringify(emetteur));
    else window.localStorage.removeItem(CLE_EMETTEUR);
    return true;
  } catch {
    return false;
  }
}
