// Vérifie l'intégrité des moteurs et données OCR (public/tess, public/tessdata).
//
// Ces fichiers (environ 60 Mo) ne sont pas versionnés : copy-ocr-assets.mjs
// les copie depuis node_modules avant chaque build. Rien ne garantissait donc
// qu'ils soient bien ceux qui ont été validés. Ce script compare l'empreinte SHA-256 de chaque
// fichier à celle du manifeste versionné scripts/ocr-assets.sha256.json.
//
//   node scripts/verify-ocr-assets.mjs            vérifie (code 1 si écart)
//   node scripts/verify-ocr-assets.mjs --update   réécrit le manifeste
//
// Si les deux dossiers sont absents (CI, clone neuf), la vérification est
// ignorée avec un avertissement : il n'y a rien à vérifier.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'scripts', 'ocr-assets.sha256.json');
const FOLDERS = ['public/tess', 'public/tessdata'];

function listFiles(folder) {
  const absolute = join(ROOT, folder);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { recursive: true })
    .map((entry) => `${folder}/${String(entry).replace(/\\/g, '/')}`)
    .filter((file) => statSync(join(ROOT, file)).isFile())
    .sort();
}

const sha256 = (file) => createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex');

const present = FOLDERS.filter((folder) => existsSync(join(ROOT, folder)));
if (present.length === 0) {
  console.warn(`Avertissement : ${FOLDERS.join(' et ')} absents — vérification des fichiers OCR ignorée.`);
  process.exit(0);
}

const actual = Object.fromEntries(FOLDERS.flatMap(listFiles).map((file) => [file, sha256(file)]));

if (process.argv.includes('--update')) {
  writeFileSync(MANIFEST, `${JSON.stringify(actual, null, 2)}\n`);
  console.log(`Manifeste réécrit : ${Object.keys(actual).length} fichiers OCR.`);
  process.exit(0);
}

if (!existsSync(MANIFEST)) {
  console.error('Manifeste scripts/ocr-assets.sha256.json absent. Créez-le avec : node scripts/verify-ocr-assets.mjs --update');
  process.exit(1);
}

const expected = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const problems = [];
for (const [file, hash] of Object.entries(expected)) {
  if (!(file in actual)) problems.push(`manquant : ${file}`);
  else if (actual[file] !== hash) problems.push(`modifié : ${file} (attendu ${hash.slice(0, 12)}…, trouvé ${actual[file].slice(0, 12)}…)`);
}
for (const file of Object.keys(actual)) {
  if (!(file in expected)) problems.push(`inattendu (absent du manifeste) : ${file}`);
}

if (problems.length > 0) {
  console.error(`Fichiers OCR non conformes au manifeste — ${problems.length} écart(s) :`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('Si le changement est voulu : node scripts/verify-ocr-assets.mjs --update, puis versionnez le manifeste.');
  process.exit(1);
}

console.log(`Fichiers OCR vérifiés : ${Object.keys(actual).length} fichiers conformes au manifeste.`);
