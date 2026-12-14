// Copie les moteurs et données OCR depuis node_modules vers public/tess et
// public/tessdata, avant chaque build (prebuild). Ils ne sont pas versionnés :
// sans cette copie, un build lancé sur une machine neuve (CI, Cloudflare)
// publiait un site dont l'OCR renvoyait 404. Leur empreinte est ensuite
// contrôlée par verify-ocr-assets.mjs.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const modules = join(ROOT, 'node_modules');

function copy(from, toFolder) {
  const target = join(ROOT, 'public', toFolder);
  mkdirSync(target, { recursive: true });
  copyFileSync(from, join(target, from.split(/[\\/]/).pop()));
}

const core = join(modules, 'tesseract.js-core');
for (const name of readdirSync(core)) {
  if (name.endsWith('.wasm') || name.endsWith('.wasm.js')) copy(join(core, name), 'tess');
}
copy(join(modules, 'tesseract.js', 'dist', 'worker.min.js'), 'tess');
// Modèles « 4.0.0 » (ceux du manifeste d'empreintes), français et anglais.
for (const lang of ['fra', 'eng']) {
  copy(join(modules, '@tesseract.js-data', lang, '4.0.0', `${lang}.traineddata.gz`), 'tessdata');
}
console.log('Moteurs et données OCR copiés dans public/tess et public/tessdata.');
