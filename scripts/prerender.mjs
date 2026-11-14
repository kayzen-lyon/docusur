// Prérendu statique, lancé après `vite build`.
//
// L'application est rendue côté navigateur : sans cette étape, un robot qui
// n'exécute pas JavaScript ne reçoit qu'un `<div id="root">` vide et les
// balises de la page d'accueil, quelle que soit l'adresse.
//
// Pour chaque route, ce script écrit dist/<route>/index.html à partir de la
// coquille dist/app-shell.html : titre, description, canonique, Open Graph,
// robots, JSON-LD, et un contenu lisible dans `#root` que React remplace au
// démarrage. Il écrit aussi dist/404.html, que Vercel sert avec le statut 404
// pour toute adresse inconnue.
//
// La coquille (app-shell.html) est créée par vite.config.ts pendant le build
// et n'est jamais modifiée ici : c'est elle que le service worker met en
// cache, son empreinte reste donc exacte. Le script peut être relancé sans
// risque sur un dist/ existant.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DIST, NOT_FOUND_FILE, SHELL_FILE, allRoutes, notFoundRoute, renderPage, routeFile, tools } from './lib/seo-data.mjs';

const shellPath = join(DIST, SHELL_FILE);
if (!existsSync(shellPath)) {
  console.error(`Prérendu impossible : ${SHELL_FILE} est absent de dist/. Lancez d'abord \`vite build\`.`);
  process.exit(1);
}

// La coquille porte `noindex` ; chaque page reçoit sa propre directive.
const shell = readFileSync(shellPath, 'utf8');

function write(file, html) {
  const target = join(DIST, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
}

const routes = allRoutes(tools);
for (const route of routes) write(routeFile(route.path), renderPage(shell, route, tools));
write(NOT_FOUND_FILE, renderPage(shell, notFoundRoute('/404'), tools));

console.log(`Prérendu : ${routes.length} pages (${tools.length} outils) + ${NOT_FOUND_FILE}.`);
