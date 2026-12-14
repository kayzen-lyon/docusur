// Application Android : la WebView n'enregistre pas les fichiers « blob ».
// Le fichier est écrit dans Documents/DocuSûr, puis la feuille de partage
// s'ouvre pour l'envoyer ou l'enregistrer ailleurs.
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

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

/**
 * Android refuse d'écraser un fichier laissé par une installation précédente
 * de l'application : on prend alors le premier nom libre.
 */
async function writeDocument(filename: string, data: string): Promise<string> {
  let lastError: unknown;
  for (let n = 1; n <= 20; n++) {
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
    }
  }
  throw lastError;
}

export async function saveNative(blob: Blob, filename: string): Promise<void> {
  const uri = await writeDocument(filename, await toBase64(blob));
  try {
    await Share.share({ title: filename, files: [uri] });
  } catch {
    /* Partage fermé sans choix : le fichier reste dans Documents/DocuSûr. */
  }
}
