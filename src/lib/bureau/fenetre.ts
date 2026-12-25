// Dialogue avec la fenêtre Windows (src-tauri/src/fenetre.rs).
// Hors de l'application installée, chaque commande est sans effet.
import { isDesktopApp } from '@/lib/native';

export type Commande =
  | 'prete' | 'reduire' | 'agrandir' | 'deplacer' | 'fermer' | 'rester' | 'quitter'
  | 'theme' | 'progression' | 'repos' | 'ouvrir-fichier' | 'montrer-fichier';

/** Renvoie `false` si la fenêtre n'a pas pu obéir (fichier déplacé, par exemple). */
export async function commander(commande: Commande, nombre?: number): Promise<boolean> {
  if (!isDesktopApp()) return false;
  try {
    const reponse = await fetch(`/__fenetre/${commande}${nombre === undefined ? '' : `?n=${nombre}`}`, { method: 'POST' });
    return reponse.ok;
  } catch {
    return false;
  }
}

export interface Enregistre {
  numero: number;
  nom: string;
  reussi: boolean;
  /** Faux pour un programme ou un script : on montre alors seulement son dossier. */
  ouvrable: boolean;
}

interface Evenements {
  agrandie: boolean;
  telechargement: Enregistre;
  fermeture: null;
}

/** Écoute un message de la fenêtre ; renvoie de quoi cesser d'écouter. */
export function ecouter<N extends keyof Evenements>(nom: N, suite: (detail: Evenements[N]) => void): () => void {
  const recevoir = (evenement: Event) => suite((evenement as CustomEvent<Evenements[N]>).detail);
  window.addEventListener(`docusur:${nom}`, recevoir);
  return () => window.removeEventListener(`docusur:${nom}`, recevoir);
}
