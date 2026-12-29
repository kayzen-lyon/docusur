import type { Ligne, RegimeTva } from './types';

// Tous les montants sont des entiers en centimes, et les quantités en
// millièmes ; les prix unitaires, au dix-millième d'euro : aucune addition de nombres à virgule, donc aucun centime perdu.

const MAX_ENTIER = 1e9;
export const DECIMALES_PRIX = 4;

/** Lit « 1 234,50 » ou « 1234.5 » en entier de 10^-decimales ; `null` si illisible ou trop précis. */
export function lireNombre(texte: string, decimales: number): number | null {
  const net = texte.replace(/[\s\u00a0\u202f€]/g, '').replace('\u2212', '-').replace(',', '.');
  const lu = /^(-?)(\d+)(?:\.(\d+))?$/.exec(net);
  if (!lu || (lu[3]?.length ?? 0) > decimales || Number(lu[2]) > MAX_ENTIER) return null;
  const valeur = Number(lu[2] + (lu[3] ?? '').padEnd(decimales, '0'));
  return lu[1] && valeur ? -valeur : valeur;
}

/** Division entière arrondie au plus proche, la moitié s'éloignant de zéro. */
function diviser(numerateur: bigint, diviseur: bigint): number {
  const absolu = numerateur < 0n ? -numerateur : numerateur;
  const arrondi = Number((absolu * 2n + diviseur) / (diviseur * 2n));
  return numerateur < 0n && arrondi ? -arrondi : arrondi;
}

/** Total hors taxes d'une ligne, en centimes ; `null` si la ligne est illisible. */
export function totalLigne(ligne: Ligne): number | null {
  const quantite = lireNombre(ligne.quantite, 3);
  const prix = lireNombre(ligne.prix, DECIMALES_PRIX);
  return quantite === null || prix === null ? null : diviser(BigInt(quantite) * BigInt(prix), 100_000n);
}

export interface Totaux {
  ht: number;
  /** Une entrée par taux, du plus élevé au plus faible. */
  tva: { taux: string; base: number; montant: number }[];
  ttc: number;
}

/** La TVA est calculée sur la somme des lignes de chaque taux, comme en comptabilité. */
export function calculerTotaux(lignes: Ligne[], regime: RegimeTva): Totaux {
  const montants = lignes.map((ligne) => ({ taux: ligne.taux, total: totalLigne(ligne) ?? 0 }));
  const ht = montants.reduce((somme, { total }) => somme + total, 0);
  if (regime !== 'tva') return { ht, tva: [], ttc: ht };
  const taux = [...new Set(montants.map((montant) => montant.taux))].sort((a, b) => Number(b) - Number(a));
  const tva = taux.map((valeur) => {
    const base = montants.filter((montant) => montant.taux === valeur).reduce((somme, { total }) => somme + total, 0);
    return { taux: valeur, base, montant: diviser(BigInt(base) * BigInt(lireNombre(valeur, 2) ?? 0), 10_000n) };
  });
  return { ht, tva, ttc: tva.reduce((somme, { montant }) => somme + montant, ht) };
}

/** « 1 234,50 € » avec des espaces insécables simples, présentes dans toutes les polices. */
export function euros(centimes: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
    .format(centimes / 100).replace(/\u202f/g, '\u00a0');
}

/** Prix unitaire, avec ses décimales au-delà du centime : « 0,085 € ». */
export function prixLisible(texte: string): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: DECIMALES_PRIX })
    .format((lireNombre(texte, DECIMALES_PRIX) ?? 0) / 10 ** DECIMALES_PRIX).replace(/\u202f/g, '\u00a0');
}

export const tauxLisible = (taux: string) => `${taux.replace('.', ',')}\u00a0%`;

/** « 2026-12-29 » → « 29/12/2026 ». */
export const dateLisible = (iso: string) => iso.split('-').reverse().join('/');

/** Date locale du jour, décalée de `jours`, au format AAAA-MM-JJ. */
export function dateIso(jours = 0, depuis = new Date()): string {
  const date = new Date(depuis.getFullYear(), depuis.getMonth(), depuis.getDate() + jours);
  const deux = (nombre: number) => String(nombre).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** Nombre de jours entre deux dates AAAA-MM-JJ. */
export const joursEntre = (debut: string, fin: string) => Math.round((Date.parse(fin) - Date.parse(debut)) / 86_400_000);
