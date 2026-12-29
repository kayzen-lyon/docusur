/** Adresse saisie en texte libre, découpée comme l'exigent les données d'une facture électronique. */
export interface AdresseStructuree {
  voie: string[];
  codePostal: string;
  ville: string;
}

const MAX_VOIES = 3;
/** Monaco et collectivités d'outre-mer : ils ont leur propre code pays, l'outil ne les traite pas. */
const HORS_FRANCE = /^(975|977|978|980|986|987|988)/;

/** `null` si l'adresse ne finit pas par « 69001 Lyon » (une ligne « France » est tolérée après). */
export function lireAdresse(texte: string): AdresseStructuree | null {
  const lignes = texte.trim().replace(/[\s,]+france$/i, '').split('\n').map((ligne) => ligne.trim()).filter(Boolean);
  const lu = /^(?:(.*?),?\s+)?(\d{5})\s+(\D.*)$/.exec(lignes.at(-1) ?? '');
  if (!lu || HORS_FRANCE.test(lu[2])) return null;
  const debut = [...lignes.slice(0, -1), lu[1] ?? ''].filter(Boolean);
  if (!debut.length) return null;
  const voie = debut.length <= MAX_VOIES ? debut : [...debut.slice(0, MAX_VOIES - 1), debut.slice(MAX_VOIES - 1).join(', ')];
  return { voie, codePostal: lu[2], ville: lu[3] };
}
