// Rapport de dette de typage : compile le projet avec `strict: true`
// (tsconfig.strict.json) et résume les erreurs par fichier.
//
// Ce n'est PAS une étape bloquante : `npm run typecheck` reste la référence
// de la CI. Ce rapport sert à suivre la dette et à la résorber fichier par
// fichier, jusqu'au jour où `strict` pourra être activé pour de bon.
// Sort toujours avec le code 0, sauf si le compilateur lui-même échoue.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsc = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

const run = spawnSync(process.execPath, [tsc, '--noEmit', '-p', 'tsconfig.strict.json', '--pretty', 'false'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
if (run.error) {
  console.error(`Impossible de lancer tsc : ${run.error.message}`);
  process.exit(1);
}

const perFile = new Map();
const perCode = new Map();
for (const line of run.stdout.split(/\r?\n/)) {
  const match = /^(.+?)\(\d+,\d+\): error (TS\d+):/.exec(line);
  if (!match) continue;
  perFile.set(match[1], (perFile.get(match[1]) ?? 0) + 1);
  perCode.set(match[2], (perCode.get(match[2]) ?? 0) + 1);
}

const total = Array.from(perFile.values()).reduce((sum, value) => sum + value, 0);
if (total === 0) {
  console.log('Mode strict : aucune erreur. `strict: true` peut être activé dans tsconfig.app.json.');
  process.exit(0);
}

const top = (map, limit) => Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit);
console.log(`Mode strict : ${total} erreur(s) dans ${perFile.size} fichier(s) (rapport non bloquant).`);
console.log('\nFichiers les plus concernés :');
for (const [file, errors] of top(perFile, 15)) console.log(`  ${String(errors).padStart(4)}  ${file}`);
console.log('\nErreurs les plus fréquentes :');
for (const [code, errors] of top(perCode, 8)) console.log(`  ${String(errors).padStart(4)}  ${code}`);
