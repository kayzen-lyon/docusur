// Application Android : la WebView n'enregistre pas les fichiers « blob ».
// Le fichier est écrit dans Documents/DocuSûr, puis l'application propose de
// l'ouvrir ou de le partager (mobile/AvisEnregistrement.tsx).
import { Directory, Filesystem } from '@capacitor/filesystem';
import { partagerDocument } from '@/lib/mobile/documents';

/** Fichier qui vient d'être écrit sur l'appareil. */
export interface Enregistrement { nom: string; uri: string }

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** « facture.pdf » → « facture (2).pdf ». */
function numbered(filename: string, n: number): string {
  if (n === 1) return filename;
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? `${filename.slice(0, dot)} (${n})${filename.slice(dot)}` : `${filename} (${n})`;
}

/** Noms déjà pris, en minuscules : le stockage d'Android ne distingue pas les majuscules. */
async function nomsPris(): Promise<Set<string>> {
  try {
    const { files } = await Filesystem.readdir({ path: 'DocuSûr', directory: Directory.Documents });
    return new Set(files.map((f) => f.name.toLowerCase()));
  } catch {
    return new Set(); // Le dossier est créé au premier enregistrement.
  }
}

/**
 * Prend le premier nom libre : un document déjà enregistré n'est jamais écrasé.
 * Un fichier laissé par une installation précédente n'est pas listé, mais Android
 * refuse de l'écraser : on passe alors au nom suivant.
 */
async function writeDocument(filename: string, data: string): Promise<string> {
  const pris = await nomsPris();
  let lastError: unknown;
  let refus = 0;
  for (let n = 1; refus < 20; n++) {
    if (pris.has(numbered(filename, n).toLowerCase())) continue;
    try {
      const { uri } = await Filesystem.writeFile({
        path: `DocuSûr/${numbered(filename, n)}`,
        data,
        directory: Directory.Documents,
        recursive: true,
      });
      return uri;
    } catch (error) {
      lastError = error;
      refus++;
    }
  }
  throw lastError;
}

// Un enregistrement après l'autre : deux à la fois choisiraient le même nom libre.
let precedent: Promise<unknown> = Promise.resolve();

export async function saveNative(blob: Blob, filename: string): Promise<void> {
  const data = await toBase64(blob);
  const ecriture = precedent.then(() => writeDocument(filename, data));
  precedent = ecriture.catch(() => undefined);
  const uri = await ecriture;
  const nom = decodeURIComponent(uri.slice(uri.lastIndexOf('/') + 1));
  window.dispatchEvent(new CustomEvent<Enregistrement>('docusur:enregistre', { detail: { nom, uri } }));
}

/** Partage un fichier sans le garder dans Documents : il passe par le cache de l'application. */
export async function partagerNatif(blob: Blob, filename: string): Promise<void> {
  // Une seule copie à la fois : celle du partage précédent ne reste pas dans l'appareil.
  await Filesystem.rmdir({ path: 'partage', directory: Directory.Cache, recursive: true }).catch(() => undefined);
  const { uri } = await Filesystem.writeFile({ path: `partage/${filename}`, data: await toBase64(blob), directory: Directory.Cache, recursive: true });
  await partagerDocument({ nom: filename, uri });
}
