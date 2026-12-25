// Transformation d'une photo en page propre. Fonction pure, appelée dans un worker.
import { homographie, tailleRedressee, type Coins } from './geometrie';

export type Filtre = 'document' | 'couleur' | 'original';
export type Quart = 0 | 1 | 2 | 3;

export interface Image {
  donnees: Uint8ClampedArray;
  largeur: number;
  hauteur: number;
}

export interface Reglages {
  coins: Coins;
  filtre: Filtre;
  /** Nombre de quarts de tour vers la droite. */
  quarts: Quart;
}

/** Plus grand côté d'une page : environ 190 points par pouce sur une feuille A4. */
export const COTE_MAX = 2200;

export function redresser(source: Image, coins: Coins, max = COTE_MAX): Image {
  const { largeur, hauteur } = tailleRedressee(coins, source.largeur, source.hauteur, max);
  const [a, b, c, d, e, f, g, h] = homographie(coins);
  const s = source.donnees;
  const pas = source.largeur * 4;
  const donnees = new Uint8ClampedArray(largeur * hauteur * 4);
  let o = 0;
  for (let y = 0; y < hauteur; y++) {
    const v = (y + 0.5) / hauteur;
    for (let x = 0; x < largeur; x++, o += 4) {
      const u = (x + 0.5) / largeur;
      const w = g * u + h * v + 1;
      const sx = Math.min(source.largeur - 1.001, Math.max(0, ((a * u + b * v + c) / w) * source.largeur - 0.5));
      const sy = Math.min(source.hauteur - 1.001, Math.max(0, ((d * u + e * v + f) / w) * source.hauteur - 0.5));
      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const i = y0 * pas + x0 * 4;
      const p = (1 - fx) * (1 - fy);
      const q = fx * (1 - fy);
      const r = (1 - fx) * fy;
      const t = fx * fy;
      for (let k = 0; k < 3; k++) donnees[o + k] = s[i + k] * p + s[i + 4 + k] * q + s[i + pas + k] * r + s[i + pas + 4 + k] * t;
      donnees[o + 3] = 255;
    }
  }
  return { donnees, largeur, hauteur };
}

const CELLULES = 40;

/** Clarté du papier, zone par zone : c'est elle qui révèle les ombres. */
function fondDuPapier(image: Image, canal: number): { grille: Float32Array; colonnes: number; lignes: number } {
  const colonnes = Math.max(2, Math.min(CELLULES, image.largeur >> 3));
  const lignes = Math.max(2, Math.min(CELLULES, image.hauteur >> 3));
  let grille = new Float32Array(colonnes * lignes);
  for (let y = 0; y < image.hauteur; y += 2) {
    const ligne = Math.min(lignes - 1, Math.floor((y / image.hauteur) * lignes));
    for (let x = 0; x < image.largeur; x += 2) {
      const i = ligne * colonnes + Math.min(colonnes - 1, Math.floor((x / image.largeur) * colonnes));
      const v = image.donnees[(y * image.largeur + x) * 4 + canal];
      if (v > grille[i]) grille[i] = v;
    }
  }
  for (let passe = 0; passe < 2; passe++) {
    const lisse = new Float32Array(grille.length);
    for (let y = 0; y < lignes; y++) {
      for (let x = 0; x < colonnes; x++) {
        let somme = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (y + dy < 0 || y + dy >= lignes || x + dx < 0 || x + dx >= colonnes) continue;
            somme += grille[(y + dy) * colonnes + x + dx];
            n++;
          }
        }
        lisse[y * colonnes + x] = somme / n;
      }
    }
    grille = lisse;
  }
  return { grille, colonnes, lignes };
}

/** Efface les ombres et blanchit le papier ; en mode « document », passe en gris. */
export function nettoyer(image: Image, filtre: Filtre): Image {
  if (filtre === 'original') return image;
  const fonds = [0, 1, 2].map((canal) => fondDuPapier(image, canal));
  const donnees = new Uint8ClampedArray(image.donnees.length);
  const { colonnes, lignes } = fonds[0];
  // Du noir (0,12) au blanc (0,88) : le papier devient uni, l'encre reste foncée.
  const etirer = (v: number) => ((v - 0.12) / 0.76) * 255;
  for (let y = 0; y < image.hauteur; y++) {
    const gy = Math.min(lignes - 1.001, Math.max(0, ((y + 0.5) / image.hauteur) * lignes - 0.5));
    const y0 = gy | 0;
    const fy = gy - y0;
    for (let x = 0; x < image.largeur; x++) {
      const gx = Math.min(colonnes - 1.001, Math.max(0, ((x + 0.5) / image.largeur) * colonnes - 0.5));
      const x0 = gx | 0;
      const fx = gx - x0;
      const g = y0 * colonnes + x0;
      const o = (y * image.largeur + x) * 4;
      for (let k = 0; k < 3; k++) {
        const { grille } = fonds[k];
        const fond = (grille[g] * (1 - fx) + grille[g + 1] * fx) * (1 - fy)
          + (grille[g + colonnes] * (1 - fx) + grille[g + colonnes + 1] * fx) * fy;
        // Plancher : une grande zone sombre (photo) ne doit pas être éclaircie à tort.
        donnees[o + k] = etirer(image.donnees[o + k] / Math.max(80, fond));
      }
      if (filtre === 'document') {
        const gris = 0.299 * donnees[o] + 0.587 * donnees[o + 1] + 0.114 * donnees[o + 2];
        donnees[o] = donnees[o + 1] = donnees[o + 2] = gris;
      }
      donnees[o + 3] = 255;
    }
  }
  return { ...image, donnees };
}

export function tourner(image: Image, quarts: Quart): Image {
  if (quarts === 0) return image;
  const { largeur: l, hauteur: h } = image;
  const couche = quarts % 2 === 1;
  const largeur = couche ? h : l;
  const hauteur = couche ? l : h;
  const entree = new Uint32Array(image.donnees.buffer, image.donnees.byteOffset, l * h);
  const sortie = new Uint32Array(l * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      const nx = quarts === 1 ? h - 1 - y : quarts === 2 ? l - 1 - x : y;
      const ny = quarts === 1 ? x : quarts === 2 ? h - 1 - y : l - 1 - x;
      sortie[ny * largeur + nx] = entree[y * l + x];
    }
  }
  return { donnees: new Uint8ClampedArray(sortie.buffer), largeur, hauteur };
}

export function traiter(source: Image, { coins, filtre, quarts }: Reglages): Image {
  return tourner(nettoyer(redresser(source, coins), filtre), quarts);
}
