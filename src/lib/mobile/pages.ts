// Pages numérisées : photo d'origine, réglages, et image propre qui en découle.
import { canvasToBlob } from '@/lib/pdf/shared';
import { PLEINE_IMAGE, resserrer, trouverFeuille, type Coins } from './geometrie';
import type { Reglages } from './traitement';
import type { Demande, Reponse } from './traitement.worker';

export interface PageScan {
  id: string;
  /** Photo d'origine : on peut toujours revenir en arrière. */
  photo: Blob;
  reglages: Reglages;
  /** Page redressée et nettoyée. */
  rendu: Blob;
  url: string;
}

const QUALITE = 0.86;
/** Les photos des téléphones dépassent 40 mégapixels : au-delà, la mémoire ne suit plus. */
const PHOTO_MAX = 3200;

let travailleur: Worker | null = null;
let suivant = 1;
let arretDemande = false;
const attentes = new Map<number, { resolve: (r: Reponse) => void; reject: (e: Error) => void }>();

function obtenirTravailleur(): Worker {
  if (travailleur) return travailleur;
  const nouveau = new Worker(new URL('./traitement.worker.ts', import.meta.url), { type: 'module' });
  nouveau.onmessage = ({ data }: MessageEvent<Reponse>) => {
    attentes.get(data.numero)?.resolve(data);
    attentes.delete(data.numero);
    arreterSiLibre();
  };
  nouveau.onerror = () => {
    attentes.forEach(({ reject }) => reject(new Error("Le traitement de l'image s'est arrêté.")));
    attentes.clear();
    nouveau.terminate();
    travailleur = null;
  };
  travailleur = nouveau;
  return nouveau;
}

function arreterSiLibre() {
  if (!arretDemande || attentes.size > 0) return;
  travailleur?.terminate();
  travailleur = null;
}

/** En quittant le scanner : libère le worker, une fois les photos déjà prises traitées. */
export function arreterTraitement() {
  arretDemande = true;
  arreterSiLibre();
}

export function reprendreTraitement() {
  arretDemande = false;
}

/** L'image elle-même ne peut pas être ouverte : format inconnu, fichier abîmé ou inaccessible. */
export class PhotoIllisible extends Error {}

/**
 * Copie la photo en mémoire. Une photo de la galerie n'est prêtée que pour un
 * temps par Android : la relire plus tard, pour un recadrage, peut échouer.
 */
export async function enMemoire(photo: Blob, attente = 400): Promise<Blob> {
  const lire = async () => new Blob([await photo.arrayBuffer()], { type: photo.type });
  try {
    return await lire();
  } catch {
    // Galerie encore occupée (photo tout juste prise ou venue du nuage) : une seconde chance.
    await new Promise((resolve) => { setTimeout(resolve, attente); });
    return lire().catch(() => { throw new PhotoIllisible('Photo inaccessible.'); });
  }
}

async function dessiner(photo: Blob, max: number): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(photo, { imageOrientation: 'from-image' }).catch(() => { throw new PhotoIllisible('Format non reconnu.'); });
  const echelle = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * echelle));
  canvas.height = Math.max(1, Math.round(image.height * echelle));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Mémoire insuffisante pour cette photo.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas;
}

export async function rendre(photo: Blob, reglages: Reglages): Promise<Blob> {
  const canvas = await dessiner(photo, PHOTO_MAX);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const numero = suivant++;
  const demande: Demande = { numero, image: { donnees: data, largeur: canvas.width, hauteur: canvas.height }, reglages };
  const reponse = await new Promise<Reponse>((resolve, reject) => {
    attentes.set(numero, { resolve, reject });
    obtenirTravailleur().postMessage(demande, [data.buffer as ArrayBuffer]);
  });
  if ('erreur' in reponse) throw new Error(reponse.erreur);
  const { donnees, largeur, hauteur } = reponse.image;
  canvas.width = largeur;
  canvas.height = hauteur;
  const pixels = new ImageData(largeur, hauteur);
  pixels.data.set(donnees);
  ctx.putImageData(pixels, 0, 0);
  const blob = await canvasToBlob(canvas, 'image/jpeg', QUALITE);
  canvas.width = canvas.height = 0;
  return blob;
}

const ANALYSE = 200;

/** Cherche la feuille dans une image ou dans la vidéo en cours. */
export function chercherCoins(source: CanvasImageSource, largeur: number, hauteur: number): Coins | null {
  const echelle = ANALYSE / Math.max(largeur, hauteur);
  const l = Math.max(8, Math.round(largeur * echelle));
  const h = Math.max(8, Math.round(hauteur * echelle));
  const canvas = document.createElement('canvas');
  canvas.width = l;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(source, 0, 0, l, h);
  const { data } = ctx.getImageData(0, 0, l, h);
  const gris = new Uint8Array(l * h);
  for (let i = 0; i < gris.length; i++) gris[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return trouverFeuille(gris, l, h);
}

export async function creerPage(source: Blob): Promise<PageScan> {
  const photo = await enMemoire(source);
  const apercu = await dessiner(photo, 800);
  const trouves = chercherCoins(apercu, apercu.width, apercu.height);
  const coins = trouves ? resserrer(trouves) : PLEINE_IMAGE;
  apercu.width = apercu.height = 0;
  const reglages: Reglages = { coins, filtre: 'document', quarts: 0 };
  const rendu = await rendre(photo, reglages);
  return { id: crypto.randomUUID(), photo, reglages, rendu, url: URL.createObjectURL(rendu) };
}

export async function reglerPage(page: PageScan, reglages: Reglages): Promise<PageScan> {
  const rendu = await rendre(page.photo, reglages);
  URL.revokeObjectURL(page.url);
  return { ...page, reglages, rendu, url: URL.createObjectURL(rendu) };
}
