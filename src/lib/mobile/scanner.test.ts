import { describe, expect, it } from 'vitest';
import { estConvexe, homographie, PLEINE_IMAGE, trouverFeuille, type Coins } from './geometrie';
import { mettreAuPropre, nomDeFichier, nomDuScan } from './lecture';
import { enMemoire, PhotoIllisible } from './pages';
import { nettoyer, redresser, tourner, type Image } from './traitement';

const L = 150;
const H = 200;
const FEUILLE: Coins = [{ x: 0.2, y: 0.12 }, { x: 0.85, y: 0.18 }, { x: 0.8, y: 0.88 }, { x: 0.12, y: 0.82 }];

function dansLaFeuille(x: number, y: number, coins: Coins): boolean {
  return coins.every((a, i) => {
    const b = coins[(i + 1) % 4];
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
  });
}

const scene = (papier: number, table: number) => Uint8Array.from({ length: L * H }, (_, i) => {
  const x = (i % L) / (L - 1);
  const y = Math.floor(i / L) / (H - 1);
  if (!dansLaFeuille(x, y, FEUILLE)) return table + (i % 7);
  return i % 11 === 0 && y > 0.3 && y < 0.7 ? 40 : papier - (i % 5);
});

const gris = (largeur: number, hauteur: number, valeur: (x: number, y: number) => number): Image => {
  const donnees = new Uint8ClampedArray(largeur * hauteur * 4).fill(255);
  for (let i = 0; i < largeur * hauteur; i++) donnees.fill(valeur(i % largeur, Math.floor(i / largeur)), i * 4, i * 4 + 3);
  return { donnees, largeur, hauteur };
};

describe('trouverFeuille', () => {
  it('retrouve les quatre coins d’une feuille de travers', () => {
    const coins = trouverFeuille(scene(220, 60), L, H);
    expect(coins).not.toBeNull();
    coins!.forEach((coin, i) => {
      expect(Math.abs(coin.x - FEUILLE[i].x)).toBeLessThan(0.03);
      expect(Math.abs(coin.y - FEUILLE[i].y)).toBeLessThan(0.03);
    });
  });

  it('renonce quand la feuille se confond avec la table', () => {
    expect(trouverFeuille(scene(220, 205), L, H)).toBeNull();
    expect(trouverFeuille(new Uint8Array(L * H).fill(200), L, H)).toBeNull();
  });
});

describe('redressement', () => {
  it('envoie les coins du carré sur ceux de la feuille', () => {
    const [a, b, c, d, e, f, g, h] = homographie(FEUILLE);
    PLEINE_IMAGE.forEach(({ x, y }, i) => {
      const w = g * x + h * y + 1;
      expect((a * x + b * y + c) / w).toBeCloseTo(FEUILLE[i].x, 6);
      expect((d * x + e * y + f) / w).toBeCloseTo(FEUILLE[i].y, 6);
    });
  });

  it('ne garde que la feuille', () => {
    const source = scene(220, 60);
    const image = redresser(gris(L, H, (x, y) => source[y * L + x]), FEUILLE);
    const bord = [0, image.largeur - 1, (image.hauteur - 1) * image.largeur, image.largeur * image.hauteur - 1];
    bord.forEach((i) => expect(image.donnees[i * 4]).toBeGreaterThan(120));
  });

  it('laisse intacte une image déjà droite', () => {
    const image = gris(40, 30, (x, y) => x * 5 + y);
    expect(Array.from(redresser(image, PLEINE_IMAGE).donnees)).toEqual(Array.from(image.donnees));
  });

  it('refuse des coins croisés', () => {
    expect(estConvexe(FEUILLE)).toBe(true);
    expect(estConvexe([FEUILLE[1], FEUILLE[0], FEUILLE[2], FEUILLE[3]])).toBe(false);
  });
});

describe('nettoyer', () => {
  it('efface une ombre et garde l’encre', () => {
    // Papier deux fois plus sombre à droite, avec un trait d'encre tous les 10 pixels.
    const image = nettoyer(gris(400, 400, (x, y) => (y % 10 === 0 ? 0.2 : 1) * (230 - (x / 400) * 115)), 'document');
    const lire = (x: number, y: number) => image.donnees[(y * 400 + x) * 4];
    expect(lire(20, 205)).toBeGreaterThan(245);
    expect(lire(380, 205)).toBeGreaterThan(245);
    expect(lire(20, 200)).toBeLessThan(60);
    expect(lire(380, 200)).toBeLessThan(60);
  });
});

describe('tourner', () => {
  it('fait un tour complet en quatre quarts', () => {
    const image = gris(3, 2, (x, y) => x + y * 3);
    const quart = tourner(image, 1);
    expect([quart.largeur, quart.hauteur]).toEqual([2, 3]);
    expect(quart.donnees[0]).toBe(3);
    expect(Array.from(tourner(tourner(quart, 1), 2).donnees)).toEqual(Array.from(image.donnees));
    expect(Array.from(tourner(quart, 3).donnees)).toEqual(Array.from(image.donnees));
  });
});

describe('texte et noms', () => {
  it('recolle les mots coupés et garde les paragraphes', () => {
    expect(mettreAuPropre('Le docu-\nment  \n\n\n\nFin\n')).toBe('Le document\n\nFin');
  });

  it('produit un nom de fichier valable', () => {
    expect(nomDuScan(new Date(2026, 0, 5, 9, 7))).toBe('Scan 05-01-2026 09h07');
    expect(nomDeFichier('../Facture: mars/avril', 'pdf')).toBe('Facture mars avril.pdf');
    expect(nomDeFichier('  ', 'txt')).toMatch(/^Scan .+\.txt$/);
  });
});

describe('photo de la galerie', () => {
  const photo = (echecs: number) => {
    let essais = 0;
    return {
      type: 'image/jpeg',
      arrayBuffer: async () => {
        if (essais++ < echecs) throw new DOMException('verrouillée', 'NotReadableError');
        return new Uint8Array([1, 2, 3]).buffer;
      },
    } as unknown as Blob;
  };

  it('retente une lecture refusée une première fois', async () => {
    const copie = await enMemoire(photo(1), 0);
    expect([copie.size, copie.type]).toEqual([3, 'image/jpeg']);
  });

  it('signale une photo définitivement inaccessible', async () => {
    await expect(enMemoire(photo(2), 0)).rejects.toBeInstanceOf(PhotoIllisible);
  });
});
