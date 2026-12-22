// Budget de poids du JavaScript et du CSS chargés à la première visite.
//
// Mesure, après compression gzip :
//  - le chunk d'entrée (le <script type="module"> de la page) ;
//  - le JavaScript initial total : entrée + chunks préchargés (modulepreload),
//    c'est-à-dire tout ce que le navigateur télécharge avant d'afficher ;
//  - la feuille de style.
// Échoue (code 1) si un budget est dépassé : une dépendance lourde importée
// par mégarde dans le chemin de démarrage se voit ainsi dans la CI.
//
// Mesure du 14 novembre 2026 : entrée 50,7 ko, JavaScript initial 166,4 ko,
// CSS 12,3 ko. Les budgets valent cette mesure plus une marge de 15 à 20 %.
// Les relever est une décision à prendre en connaissance de cause.
// 13 décembre 2026 : entrée relevée de 60 à 62 ko. main mesurait déjà 59,8 ko ;
// la page Automatisations ajoute 0,4 ko au démarrage (fiche SEO, lien du menu,
// marqueurs de champs sensibles) ; sa table d'extensions et son code sont chargés
// à la demande.
// 13 décembre 2026 (2) : la palette de commandes (Ctrl+K), qui embarquait la
// configuration complète des outils, est chargée à sa première ouverture :
// entrée ramenée de 62,0 à 47,8 ko, JavaScript initial de 180,4 à 166,2 ko.
// 22 décembre 2026 : CSS relevé de 15 à 17 ko. La feuille mesurait 16,8 ko : depuis
// la mesure du 14 novembre (12,3 ko) sont arrivés l'accueil « immersif » repris de
// kayzen-lyon.com, l'alignement sur la charte KAYZEN (thème sombre, en-tête, pied
// de page), le module du compte KAYZEN et les pages Automatisations et Métiers.
// Les styles de la scène « Familles » de l'accueil, chargée à la demande, sont
// sortis de la feuille commune (family-stage.css, -0,6 ko) : 16,2 ko. Le reste est
// fait des utilitaires Tailwind partagés par toutes les pages ; aller sous 15 ko
// demanderait de retirer des éléments de la charte. Essayé sans gain : minification
// lightningcss (-0,1 ko). Marge laissée volontairement faible (≈ 5 %).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const BUDGETS_KB = {
  entry: Number(process.env.BUDGET_ENTRY_KB ?? 62),
  initialJs: Number(process.env.BUDGET_INITIAL_JS_KB ?? 195),
  css: Number(process.env.BUDGET_CSS_KB ?? 17),
};

const shellPath = join(DIST, 'app-shell.html');
if (!existsSync(shellPath)) {
  console.error('dist/app-shell.html absent : lancez `npm run build` avant `npm run check:bundle`.');
  process.exit(1);
}
const html = readFileSync(shellPath, 'utf8');

const gzipKb = (file) => gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length / 1024;
const rawKb = (file) => readFileSync(join(DIST, file)).length / 1024;
const first = (pattern) => pattern.exec(html)?.[1];
const all = (pattern) => Array.from(html.matchAll(pattern)).map((match) => match[1]);

const entry = first(/<script type="module"[^>]*src="\/(assets\/[^"]+\.js)"/);
const preloads = all(/<link rel="modulepreload"[^>]*href="\/(assets\/[^"]+\.js)"/g);
const css = all(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"/g);
if (!entry) {
  console.error('Chunk d\'entrée introuvable dans dist/app-shell.html.');
  process.exit(1);
}

const measures = {
  entry: gzipKb(entry),
  initialJs: [entry, ...preloads].reduce((total, file) => total + gzipKb(file), 0),
  css: css.reduce((total, file) => total + gzipKb(file), 0),
};

const labels = { entry: 'Chunk d\'entrée', initialJs: 'JavaScript initial total', css: 'Feuille de style' };
console.log('Poids à la première visite (gzip) :');
for (const file of [entry, ...preloads, ...css]) {
  console.log(`  ${file.padEnd(46)} ${rawKb(file).toFixed(1).padStart(8)} ko brut  ${gzipKb(file).toFixed(1).padStart(7)} ko gzip`);
}

let failed = false;
for (const key of Object.keys(measures)) {
  const budget = BUDGETS_KB[key];
  const over = budget > 0 && measures[key] > budget;
  failed ||= over;
  const verdict = budget > 0 ? `budget ${budget} ko — ${over ? 'DÉPASSÉ' : 'ok'}` : 'pas de budget';
  console.log(`${labels[key].padEnd(26)} ${measures[key].toFixed(1).padStart(7)} ko  (${verdict})`);
}

if (failed) {
  console.error('Budget de poids dépassé. Cherchez la dépendance entrée dans le chemin de démarrage, ou relevez le budget en le justifiant.');
  process.exit(1);
}
