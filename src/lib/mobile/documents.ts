// Documents enregistrés par l'application, dans Documents/DocuSûr.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export interface DocumentLocal {
  nom: string;
  uri: string;
  taille: number;
  date: number;
}

interface Ouvreur { ouvrir(options: { uri: string; type: string }): Promise<void> }
/** Écrit en Java : mobile/android/…/OuvrirFichierPlugin.java. */
const OuvrirFichier = registerPlugin<Ouvreur>('OuvrirFichier');

const DOSSIER = { path: 'DocuSûr', directory: Directory.Documents };

const TYPES: Record<string, string> = {
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', md: 'text/plain', json: 'application/json',
  html: 'text/html', epub: 'application/epub+zip', zip: 'application/zip',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export const extensionDe = (nom: string) => (nom.includes('.') ? nom.slice(nom.lastIndexOf('.') + 1).toLowerCase() : '');
export const typeDe = (nom: string) => TYPES[extensionDe(nom)] ?? 'application/octet-stream';

/** Jusqu'à Android 10, lire le dossier demande une autorisation ; ensuite, elle est toujours accordée. */
export async function accesDocuments(demander: boolean): Promise<boolean> {
  try {
    const { publicStorage } = demander ? await Filesystem.requestPermissions() : await Filesystem.checkPermissions();
    return publicStorage === 'granted';
  } catch {
    return false;
  }
}

/** Du plus récent au plus ancien ; vide tant que rien n'a été enregistré. */
export async function listerDocuments(): Promise<DocumentLocal[]> {
  try {
    const { files } = await Filesystem.readdir(DOSSIER);
    return files
      .filter((f) => f.type === 'file' && !f.name.startsWith('.'))
      .map((f) => ({ nom: f.name, uri: f.uri, taille: f.size, date: f.mtime }))
      .sort((a, b) => b.date - a.date);
  } catch {
    return []; // Le dossier est créé au premier enregistrement.
  }
}

export async function lireDocument({ nom, uri }: Pick<DocumentLocal, 'nom' | 'uri'>): Promise<File> {
  const reponse = await fetch(Capacitor.convertFileSrc(uri));
  if (!reponse.ok) throw new Error('Ce document est introuvable : il a peut-être été déplacé.');
  return new File([await reponse.blob()], nom, { type: typeDe(nom) });
}

export async function ouvrirDocument({ nom, uri }: Pick<DocumentLocal, 'nom' | 'uri'>): Promise<void> {
  await OuvrirFichier.ouvrir({ uri, type: typeDe(nom) });
}

export async function supprimerDocument({ nom }: Pick<DocumentLocal, 'nom'>): Promise<void> {
  await Filesystem.deleteFile({ ...DOSSIER, path: `${DOSSIER.path}/${nom}` });
}

const ferme = (erreur: unknown) => /cancel/i.test(erreur instanceof Error ? erreur.message : String(erreur));

/** Ouvre le partage d'Android. Le fermer sans choisir n'est pas une erreur. */
export async function partagerDocument({ nom, uri }: Pick<DocumentLocal, 'nom' | 'uri'>): Promise<void> {
  try { await Share.share({ title: nom, files: [uri] }); } catch (erreur) { if (!ferme(erreur)) throw erreur; }
}

export async function partagerTexte(texte: string): Promise<void> {
  try { await Share.share({ text: texte }); } catch (erreur) { if (!ferme(erreur)) throw erreur; }
}

export function dateCourte(date: number, maintenant = Date.now()): string {
  const jour = (d: number) => new Date(d).setHours(0, 0, 0, 0);
  const ecart = Math.round((jour(maintenant) - jour(date)) / 86_400_000);
  if (ecart === 0) return `Aujourd'hui, ${new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  if (ecart === 1) return 'Hier';
  return new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
