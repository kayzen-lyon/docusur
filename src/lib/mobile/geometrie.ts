// Géométrie du scanner : repérer la feuille dans l'image, puis la redresser.
// Fonctions pures, sans accès au DOM : elles tournent aussi dans un worker.

/** Point en proportion de l'image, de 0 à 1. */
export interface Point { x: number; y: number }

/** Coins dans l'ordre : haut gauche, haut droit, bas droit, bas gauche. */
export type Coins = [Point, Point, Point, Point];

export const PLEINE_IMAGE: Coins = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

/** Seuil qui sépare au mieux les pixels clairs des pixels sombres (méthode d'Otsu). */
export function seuilOtsu(gris: Uint8Array): number {
  const histogramme = new Uint32Array(256);
  for (const v of gris) histogramme[v]++;
  let somme = 0;
  for (let v = 0; v < 256; v++) somme += v * histogramme[v];
  let poidsSombre = 0;
  let sommeSombre = 0;
  let meilleur = 0;
  let seuil = 127;
  for (let v = 0; v < 256; v++) {
    poidsSombre += histogramme[v];
    const poidsClair = gris.length - poidsSombre;
    if (poidsSombre === 0 || poidsClair === 0) continue;
    sommeSombre += v * histogramme[v];
    const ecart = sommeSombre / poidsSombre - (somme - sommeSombre) / poidsClair;
    const variance = poidsSombre * poidsClair * ecart * ecart;
    if (variance > meilleur) { meilleur = variance; seuil = v; }
  }
  return seuil;
}

const croix = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);

/** Vrai si les quatre coins forment un contour convexe, sans croisement. */
export function estConvexe(coins: Coins): boolean {
  return coins.every((p, i) => croix(p, coins[(i + 1) % 4], coins[(i + 2) % 4]) > 0);
}

export function aire(coins: Coins): number {
  return Math.abs(coins.reduce((s, p, i) => { const q = coins[(i + 1) % 4]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
}

/**
 * Repère une feuille claire sur un fond plus sombre. Renvoie `null` dans le
 * doute (feuille blanche sur table blanche) : on garde alors toute l'image,
 * et les coins restent réglables à la main.
 */
export function trouverFeuille(gris: Uint8Array, largeur: number, hauteur: number): Coins | null {
  const total = largeur * hauteur;
  const seuil = seuilOtsu(gris);
  const vu = new Uint8Array(total);
  const pile = new Int32Array(total);
  let meilleure: { taille: number; coins: Coins } | null = null;

  for (let depart = 0; depart < total; depart++) {
    if (vu[depart] || gris[depart] <= seuil) continue;
    let haut = 0;
    let taille = 0;
    pile[haut++] = depart;
    vu[depart] = 1;
    let [hg, hd, bd, bg] = [depart, depart, depart, depart];
    const somme = (i: number) => (i % largeur) + Math.floor(i / largeur);
    const ecart = (i: number) => (i % largeur) - Math.floor(i / largeur);
    while (haut > 0) {
      const i = pile[--haut];
      taille++;
      if (somme(i) < somme(hg)) hg = i;
      if (somme(i) > somme(bd)) bd = i;
      if (ecart(i) > ecart(hd)) hd = i;
      if (ecart(i) < ecart(bg)) bg = i;
      const x = i % largeur;
      const voisins = [x > 0 ? i - 1 : -1, x < largeur - 1 ? i + 1 : -1, i - largeur, i + largeur];
      for (const v of voisins) {
        if (v < 0 || v >= total || vu[v] || gris[v] <= seuil) continue;
        vu[v] = 1;
        pile[haut++] = v;
      }
    }
    if (meilleure && taille <= meilleure.taille) continue;
    const point = (i: number): Point => ({ x: (i % largeur) / (largeur - 1), y: Math.floor(i / largeur) / (hauteur - 1) });
    meilleure = { taille, coins: [point(hg), point(hd), point(bd), point(bg)] };
  }

  if (!meilleure) return null;
  const surface = aire(meilleure.coins);
  if (surface < 0.12 || surface > 0.96 || !estConvexe(meilleure.coins)) return null;
  // Une feuille remplit son contour ; un reflet ou un objet clair, non.
  if (meilleure.taille / total / surface < 0.72) return null;

  let clair = 0;
  let sombre = 0;
  let nClair = 0;
  for (const v of gris) { if (v > seuil) { clair += v; nClair++; } else sombre += v; }
  const contraste = clair / Math.max(1, nClair) - sombre / Math.max(1, total - nClair);
  return contraste < 28 ? null : meilleure.coins;
}

/** Rapproche les coins du centre : écarte le filet de table resté au bord de la feuille. */
export function resserrer(coins: Coins, part = 0.012): Coins {
  const centre = { x: coins.reduce((s, p) => s + p.x, 0) / 4, y: coins.reduce((s, p) => s + p.y, 0) / 4 };
  return coins.map(({ x, y }) => ({ x: x + (centre.x - x) * part, y: y + (centre.y - y) * part })) as Coins;
}

/** Résout un système linéaire par le pivot de Gauss. */
function resoudre(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((ligne, i) => [...ligne, b[i]]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let l = c + 1; l < n; l++) if (Math.abs(m[l][c]) > Math.abs(m[pivot][c])) pivot = l;
    [m[c], m[pivot]] = [m[pivot], m[c]];
    for (let l = c + 1; l < n; l++) {
      const f = m[l][c] / m[c][c];
      for (let k = c; k <= n; k++) m[l][k] -= f * m[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let l = n - 1; l >= 0; l--) {
    let s = m[l][n];
    for (let k = l + 1; k < n; k++) s -= m[l][k] * x[k];
    x[l] = s / m[l][l];
  }
  return x;
}

/** Transformation qui mène d'un carré unité aux quatre coins donnés. */
export function homographie(coins: Coins): number[] {
  const a: number[][] = [];
  const b: number[] = [];
  PLEINE_IMAGE.forEach(({ x: u, y: v }, i) => {
    const { x, y } = coins[i];
    a.push([u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(x, y);
  });
  return resoudre(a, b);
}

/** Dimensions de la page redressée, plus grand côté borné à `max`. */
export function tailleRedressee(coins: Coins, largeur: number, hauteur: number, max: number): { largeur: number; hauteur: number } {
  const cote = (a: Point, b: Point) => Math.hypot((a.x - b.x) * largeur, (a.y - b.y) * hauteur);
  const l = Math.max(cote(coins[0], coins[1]), cote(coins[3], coins[2]));
  const h = Math.max(cote(coins[0], coins[3]), cote(coins[1], coins[2]));
  const echelle = Math.min(1, max / Math.max(l, h));
  return { largeur: Math.max(1, Math.round(l * echelle)), hauteur: Math.max(1, Math.round(h * echelle)) };
}
