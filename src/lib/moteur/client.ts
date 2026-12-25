// Dialogue avec le moteur Rust de l'application Windows
// (src-tauri/src/atelier.rs), sur l'origine de l'application.

const BASE = '/__moteur/';

export type CodeErreur = 'protege' | 'illisible' | 'sans-page' | 'page-inconnue' | 'aucune-occurrence' | 'interne';

export class ErreurMoteur extends Error {
  constructor(
    readonly code: CodeErreur,
    message: string,
    /** Rang du fichier en cause, quand il y en a plusieurs. */
    readonly fichier = 0,
  ) {
    super(message);
    this.name = 'ErreurMoteur';
  }
}

export type Requete =
  | { action: 'compter'; fichier: number }
  | { action: 'compresser'; fichier: number; niveau: string }
  | { action: 'decouper'; fichier: number; groupes: number[][] }
  | { action: 'rendre'; fichier: number; pages: number[]; ppp: number; format: 'jpg' | 'png'; qualite: number }
  | { action: 'censurer'; fichier: number; termes: string[] }
  | { action: 'ocr'; fichier: number; pages: number[] };

export interface Infos {
  pages: number;
  traitees: number[];
  blanches: number;
  reduites: number;
  occurrences: number;
  incomplet: boolean;
  textes: string[];
  lisibles: number;
}

export interface Bilan {
  sorties: { fichier: Blob; vignette: Blob | null }[];
  infos: Infos;
}

interface Nouvelles {
  fait: number;
  total: number;
  fini: boolean;
  erreur: { code: CodeErreur; message: string; fichier?: number } | null;
  infos: Infos | null;
  /** Taille de chaque fichier produit, puis de sa vignette. */
  sorties: [number, number][];
}

async function appeler(action: string, init?: RequestInit): Promise<Response> {
  let reponse: Response;
  try {
    reponse = await fetch(BASE + action, init);
  } catch (cause) {
    throw new ErreurMoteur('interne', `Moteur injoignable : ${String(cause)}`);
  }
  if (reponse.ok) return reponse;
  const erreur = await reponse.json().catch(() => null) as { code?: CodeErreur; message?: string } | null;
  throw new ErreurMoteur(erreur?.code ?? 'interne', erreur?.message ?? `Réponse ${reponse.status} du moteur.`);
}

const envoyer = (action: string, body?: BodyInit) => appeler(action, { method: 'POST', body });
/** Ménage : un échec ne concerne pas l'utilisateur, et le dossier est vidé à la fermeture. */
const enSilence = (action: string) => { envoyer(action).catch(() => undefined); };

/** Confie des documents au moteur le temps de `tache`, puis les efface. */
export async function avecDocuments<T>(fichiers: File[], tache: (numeros: number[]) => Promise<T>): Promise<T> {
  const numeros: number[] = [];
  try {
    for (const fichier of fichiers) {
      const reponse = await envoyer('deposer', await fichier.arrayBuffer());
      numeros.push(await reponse.json() as number);
    }
    return await tache(numeros);
  } finally {
    for (const numero of numeros) enSilence(`oublier?n=${numero}`);
  }
}

export interface Suivi {
  avancer?: (fait: number, total: number) => void;
  signal?: AbortSignal;
}

/** Lance un traitement et attend son résultat. `signal` l'arrête pour de bon. */
export async function executer(requete: Requete, { avancer, signal }: Suivi = {}): Promise<Bilan> {
  signal?.throwIfAborted();
  const numero = await (await envoyer('lancer', JSON.stringify(requete))).json() as number;
  const arreter = () => enSilence(`annuler?n=${numero}`);
  signal?.addEventListener('abort', arreter, { once: true });
  // Le moteur a-t-il lui-même oublié ce traitement ?
  let clos = false;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const nouvelles = await (await appeler(`suivre?n=${numero}`)).json() as Nouvelles;
      if (nouvelles.total > 0) avancer?.(nouvelles.fait, nouvelles.total);
      if (nouvelles.erreur) {
        clos = true;
        throw new ErreurMoteur(nouvelles.erreur.code, nouvelles.erreur.message, nouvelles.erreur.fichier);
      }
      if (nouvelles.fini && nouvelles.infos) {
        return { sorties: await recevoir(numero, nouvelles.sorties), infos: nouvelles.infos };
      }
    }
  } catch (erreur) {
    // Vaut aussi pour une annulation survenue avant que l'écoute soit posée.
    if (!clos) arreter();
    // L'arrêt demandé prime sur l'erreur qu'il provoque.
    signal?.throwIfAborted();
    throw erreur;
  } finally {
    signal?.removeEventListener('abort', arreter);
  }
}

const ENVOIS_EN_PARALLELE = 6;

/** Chaque fichier arrive suivi de sa vignette ; les séparer ne les recopie pas. */
async function recevoir(numero: number, tailles: [number, number][]): Promise<Bilan['sorties']> {
  const sorties: Bilan['sorties'] = [];
  let suivant = 0;
  const prendre = async () => {
    while (suivant < tailles.length) {
      const i = suivant++;
      const [taille, vignette] = tailles[i];
      const tout = await (await envoyer(`resultat?n=${numero}&i=${i}`)).blob();
      // Mémoire insuffisante : une réponse vide ou tronquée n'est pas un résultat.
      if (tout.size !== taille + vignette) throw new ErreurMoteur('interne', 'Résultat incomplet.');
      sorties[i] = { fichier: tout.slice(0, taille), vignette: vignette > 0 ? tout.slice(taille) : null };
    }
  };
  await Promise.all(Array.from({ length: Math.min(ENVOIS_EN_PARALLELE, tailles.length) }, prendre));
  return sorties;
}
