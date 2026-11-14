// Accès au moteur qpdf (WASM) pour le chiffrement/déchiffrement PDF *standard*
// (AES-256) et la réparation. Contrairement à l'ancien format .enc propriétaire,
// la sortie reste un vrai .pdf ouvrable par Acrobat et tous les lecteurs.
//
// On importe directement le build UMD `qpdf.js` (et non le wrapper `.mjs`, dont
// l'interop CommonJS↔ESM casse au bundling Vite). Son export par défaut est la
// factory Emscripten : l'appeler avec une config renvoie une Promise du module.
import createQpdfFactory from "@jspawn/qpdf-wasm/qpdf.js";
import wasmUrl from "@jspawn/qpdf-wasm/qpdf.wasm?url";

interface QpdfModule {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
  };
  callMain(args: string[]): number;
}

/** Échec de qpdf, avec son code de sortie (2 : erreur ; mot de passe refusé, fichier illisible…). */
export class QpdfError extends Error {
  constructor(public readonly code: number) {
    super(`Le moteur qpdf a échoué (code ${code}) : mot de passe incorrect ou fichier illisible.`);
    this.name = "QpdfError";
  }
}

let modPromise: Promise<QpdfModule> | null = null;

function getModule(): Promise<QpdfModule> {
  if (!modPromise) {
    const factory = createQpdfFactory as (config: Record<string, unknown>) => Promise<QpdfModule>;
    modPromise = factory({
      locateFile: (p: string) => (p.endsWith(".wasm") ? wasmUrl : p),
      noInitialRun: true,
      print: () => {},
      printErr: () => {},
    });
    // Un échec de chargement (hors ligne) ne doit pas rester en cache pour la session.
    modPromise.catch(() => { modPromise = null; });
  }
  return modPromise;
}

/**
 * Exécute qpdf sur un fichier en mémoire.
 * `args` reçoit les chemins virtuels d'entrée (`in.pdf`) et de sortie (`out.pdf`).
 * Renvoie les octets du fichier de sortie ; lève `QpdfError` en cas d'échec.
 * Les deux fichiers virtuels sont toujours effacés, même en cas d'erreur :
 * le document ne reste pas dans la mémoire du moteur (vérifié : le module
 * reste utilisable après un échec).
 */
export async function runQpdf(input: Uint8Array, args: string[]): Promise<Uint8Array> {
  const mod = await getModule();
  const inName = "in.pdf";
  const outName = "out.pdf";
  try {
    mod.FS.writeFile(inName, input);
    let code: number;
    try {
      code = mod.callMain(args);
    } catch {
      throw new QpdfError(-1);
    }
    // qpdf renvoie 0 (succès) ou 3 (succès avec avertissements) — les deux sont acceptables.
    if (code !== 0 && code !== 3) throw new QpdfError(code);
    try {
      // Copie : la vue rendue pointe dans la mémoire du moteur.
      return mod.FS.readFile(outName).slice();
    } catch {
      throw new QpdfError(code);
    }
  } finally {
    try { mod.FS.unlink(inName); } catch { /* absent */ }
    try { mod.FS.unlink(outName); } catch { /* absent */ }
  }
}
