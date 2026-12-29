// Recherche d'outils tolérante : insensible aux accents et à la casse,
// avec synonymes, recherche par format de fichier et petite tolérance
// aux fautes de frappe. Fonctions pures, testées dans search.test.ts.

export interface SearchableTool {
  id: string;
  name: string;
  description: string;
  category: string;
}

interface IndexedTool<T> {
  tool: T;
  name: string[];
  id: string[];
  description: string[];
  category: string;
  formats: string[];
  text: string;
}

export type SearchIndex<T> = IndexedTool<T>[];

/** « Réduire l'œuvre » → « reduire l oeuvre ». */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Mots vides ignorés quand la requête contient autre chose. */
const STOP_WORDS = new Set([
  'a', 'au', 'aux', 'de', 'des', 'du', 'en', 'et', 'la', 'le', 'les', 'ma', 'mes', 'mon', 'un', 'une', 'vers',
]);

/**
 * Synonymes, clés et valeurs déjà normalisées. Le premier terme de chaque
 * liste est le plus pertinent : il pèse davantage dans le classement.
 */
const SYNONYMS: Record<string, string[]> = {
  reduire: ['compresser'],
  alleger: ['compresser'],
  optimiser: ['compresser'],
  compression: ['compresser'],
  poids: ['compresser'],
  taille: ['compresser', 'redimensionner'],
  facturer: ['facture'],
  facturation: ['facture'],
  joindre: ['fusionner'],
  combiner: ['fusionner'],
  assembler: ['fusionner'],
  regrouper: ['fusionner'],
  concatener: ['fusionner'],
  merge: ['fusionner'],
  separer: ['diviser', 'extraire'],
  decouper: ['diviser', 'extraire'],
  couper: ['diviser', 'rogner'],
  split: ['diviser'],
  chiffrer: ['proteger'],
  crypter: ['proteger'],
  verrouiller: ['proteger'],
  securiser: ['proteger'],
  password: ['proteger', 'deverrouiller'],
  debloquer: ['deverrouiller'],
  dechiffrer: ['deverrouiller'],
  decrypter: ['deverrouiller'],
  word: ['docx'],
  doc: ['docx', 'word'],
  docx: ['word'],
  excel: ['xlsx'],
  xlsx: ['excel'],
  xls: ['excel'],
  tableur: ['excel', 'csv'],
  powerpoint: ['pptx'],
  pptx: ['powerpoint'],
  ppt: ['pptx', 'powerpoint'],
  diaporama: ['powerpoint', 'pptx'],
  presentation: ['powerpoint', 'pptx'],
  jpeg: ['jpg'],
  photo: ['image', 'jpg'],
  photos: ['image', 'jpg'],
  iphone: ['heic'],
  tourner: ['pivoter'],
  rotation: ['pivoter'],
  retourner: ['pivoter', 'inverser'],
  caviarder: ['censurer', 'anonymiser'],
  masquer: ['censurer', 'anonymiser'],
  noircir: ['censurer'],
  biffer: ['censurer'],
  signer: ['signature'],
  parapher: ['signature'],
  scan: ['scanner', 'numeriser'],
  scanner: ['numeriser'],
  reconnaissance: ['ocr'],
  metadonnees: ['purge', 'infos'],
  watermark: ['filigrane'],
  pagination: ['numeros', 'bates'],
  numeroter: ['numeros', 'bates'],
  enlever: ['supprimer'],
  retirer: ['supprimer'],
  trier: ['organiser'],
  reordonner: ['organiser'],
  reorganiser: ['organiser'],
  hash: ['empreinte'],
  checksum: ['empreinte'],
  integrite: ['empreinte'],
  marges: ['rogner'],
  recadrer: ['rogner'],
  traduire: ['langue'],
  tableau: ['tableaux', 'csv'],
  url: ['liens', 'qr'],
};

/** Expressions de plusieurs mots, traitées avant le découpage en mots. */
const PHRASE_SYNONYMS: [string, string[]][] = [
  ['mot de passe', ['proteger', 'deverrouiller']],
  ['noir et blanc', ['gris']],
  ['piece jointe', ['jointes']],
  ['recto verso', ['entrelacer']],
];

export interface QueryGroup {
  term: string;
  synonyms: string[];
}

function synonymsFor(token: string): string[] {
  const found: string[] = [];
  for (const [key, values] of Object.entries(SYNONYMS)) {
    // « redui » (saisie en cours) déclenche déjà les synonymes de « reduire ».
    if (key === token || (token.length >= 4 && key.startsWith(token))) {
      for (const value of values) if (!found.includes(value)) found.push(value);
    }
  }
  return found;
}

/** Découpe une requête en groupes « terme + synonymes ». Tous les groupes doivent correspondre. */
export function parseQuery(query: string): QueryGroup[] {
  let rest = ` ${normalizeText(query)} `;
  const groups: QueryGroup[] = [];
  for (const [phrase, synonyms] of PHRASE_SYNONYMS) {
    if (rest.includes(` ${phrase} `)) {
      groups.push({ term: phrase, synonyms });
      rest = rest.replace(` ${phrase} `, ' ');
    }
  }
  const tokens = rest.split(' ').filter(Boolean);
  const meaningful = tokens.filter((token) => !STOP_WORDS.has(token));
  const kept = meaningful.length > 0 || groups.length > 0 ? meaningful : tokens;
  for (const token of kept) groups.push({ term: token, synonyms: synonymsFor(token) });
  return groups;
}

/** Distance d'édition, abandonnée dès qu'elle dépasse `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

function fuzzyMatches(term: string, words: string[]): boolean {
  if (term.length < 4) return false;
  const max = term.length >= 7 ? 2 : 1;
  return words.some((word) => word.length >= 4 && editDistance(term, word, max) <= max);
}

function scoreTerm<T>(entry: IndexedTool<T>, term: string, allowFuzzy: boolean): number {
  if (term.includes(' ')) return entry.text.includes(term) ? 4 : 0;
  if (entry.name.includes(term)) return 10;
  if (entry.id.includes(term)) return 9;
  if (entry.name.some((word) => word.startsWith(term))) return 8;
  if (entry.formats.includes(term)) return 7;
  if (entry.id.some((word) => word.startsWith(term))) return 7;
  if (term.length >= 3 && entry.category.startsWith(term)) return 5;
  if (term.length >= 3 && entry.name.some((word) => word.includes(term))) return 5;
  if (entry.description.some((word) => word.startsWith(term))) return 4;
  if (term.length >= 3 && entry.description.some((word) => word.includes(term))) return 2;
  if (allowFuzzy && fuzzyMatches(term, [...entry.name, ...entry.id, ...entry.description])) return 2;
  return 0;
}

function scoreGroup<T>(entry: IndexedTool<T>, group: QueryGroup): number {
  let best = scoreTerm(entry, group.term, true);
  group.synonyms.forEach((synonym, position) => {
    const weight = position === 0 ? 0.8 : 0.7;
    best = Math.max(best, scoreTerm(entry, synonym, false) * weight);
  });
  return best;
}

/** Extensions acceptées, sans point : « .pdf,.JPG » → ["pdf", "jpg"]. */
function formatsOf(accept: string | undefined): string[] {
  if (!accept) return [];
  return accept
    .split(',')
    .map((ext) => ext.trim().toLowerCase().replace(/^\./, ''))
    .filter(Boolean);
}

/** Prépare la recherche. `accepts` associe un identifiant d'outil à sa liste d'extensions. */
export function buildSearchIndex<T extends SearchableTool>(
  tools: readonly T[],
  accepts: Record<string, string | undefined> = {},
): SearchIndex<T> {
  return tools.map((tool) => {
    const name = normalizeText(tool.name).split(' ').filter(Boolean);
    const id = normalizeText(tool.id).split(' ').filter(Boolean);
    const description = normalizeText(tool.description).split(' ').filter(Boolean);
    const category = normalizeText(tool.category);
    const formats = formatsOf(accepts[tool.id]);
    return {
      tool,
      name,
      id,
      description,
      category,
      formats,
      text: [...name, ...description, category, ...formats].join(' '),
    };
  });
}

/** Score de pertinence d'un outil pour une requête ; 0 = ne correspond pas. */
export function scoreEntry<T>(entry: IndexedTool<T>, groups: QueryGroup[]): number {
  let total = 0;
  for (const group of groups) {
    const score = scoreGroup(entry, group);
    if (score === 0) return 0;
    total += score;
  }
  return total;
}

/**
 * Outils correspondant à la requête, du plus pertinent au moins pertinent.
 * Une requête vide renvoie tous les outils dans leur ordre d'origine.
 */
export function searchTools<T>(index: SearchIndex<T>, query: string): T[] {
  const groups = parseQuery(query);
  if (groups.length === 0) return index.map((entry) => entry.tool);
  return index
    .map((entry, position) => ({ entry, position, score: scoreEntry(entry, groups) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.position - b.position)
    .map((result) => result.entry.tool);
}
