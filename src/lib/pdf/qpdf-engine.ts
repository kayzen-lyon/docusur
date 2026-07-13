// Accès au moteur qpdf (WASM) pour le chiffrement/déchiffrement PDF *standard*
// (AES-256) et la réparation. Contrairement à l'ancien format .enc propriétaire,
// la sortie reste un vrai .pdf ouvrable par Acrobat et tous les lecteurs.
//
// On importe directement le build UMD `qpdf.js` (et non le wrapper `.mjs`, dont
// l'interop CommonJS↔ESM casse au bundling Vite). Son export par défaut est la
// factory Emscripten : l'appeler avec une config renvoie une Promise du module.
// @ts-ignore — module WASM sans déclarations de types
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
  }
  return modPromise;
}

/**
 * Exécute qpdf sur un fichier en mémoire.
 * `args` reçoit les chemins virtuels d'entrée (`in.pdf`) et de sortie (`out.pdf`).
 * Renvoie les octets du fichier de sortie.
 */
export async function runQpdf(input: Uint8Array, args: string[]): Promise<Uint8Array> {
  const mod = await getModule();
  const inName = "in.pdf";
  const outName = "out.pdf";
  mod.FS.writeFile(inName, input);
  const code = mod.callMain(args);
  // qpdf renvoie 0 (succès) ou 3 (succès avec avertissements) — les deux sont acceptables.
  if (code !== 0 && code !== 3) {
    try { mod.FS.unlink(inName); } catch { /* ignore */ }
    throw new Error(`qpdf a échoué (code ${code}). Mot de passe incorrect ou fichier illisible.`);
  }
  const out = mod.FS.readFile(outName);
  try { mod.FS.unlink(inName); } catch { /* ignore */ }
  try { mod.FS.unlink(outName); } catch { /* ignore */ }
  return out;
}
