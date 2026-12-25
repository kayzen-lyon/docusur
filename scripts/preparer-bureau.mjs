// Prépare les fichiers embarqués dans l'application Windows (src-tauri/app) à
// partir du site construit (dist), sans ce qui ne sert qu'en ligne.
// Appelé par `tauri build` ; lancer `npm run build` avant.
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";

const SOURCE = path.resolve("dist");
const CIBLE = path.resolve("src-tauri/app");

if (!existsSync(path.join(SOURCE, "app-shell.html"))) {
  console.error("dist est absent ou incomplet : lancez d'abord « npm run build ».");
  process.exit(1);
}
for (const requis of ["tess/worker.min.js", "tessdata/fra.traineddata.gz"]) {
  if (!existsSync(path.join(SOURCE, requis))) {
    console.error(`Données OCR absentes : dist/${requis}.`);
    process.exit(1);
  }
}

const EN_LIGNE = /^(_headers|fixtures|sitemap\.xml|robots\.txt|llms\.txt|og-image.*|sw\.js|sw-cleanup\.js|workbox-.*\.js|\.well-known)$/;

// L'OCR n'utilise que le moteur LSTM, dont chaque « .wasm.js » contient déjà
// son WebAssembly : les autres variantes (environ 30 Mo) ne sont jamais lues.
const moteurInutile = (relatif) => /^tess\/tesseract-core/.test(relatif) && !/-lstm\.wasm\.js$/.test(relatif);

rmSync(CIBLE, { recursive: true, force: true });
cpSync(SOURCE, CIBLE, {
  recursive: true,
  filter: (fichier) => {
    const relatif = path.relative(SOURCE, fichier).replaceAll("\\", "/");
    return !EN_LIGNE.test(relatif) && !moteurInutile(relatif);
  },
});
console.warn("Fichiers de l'application Windows prêts : src-tauri/app.");
