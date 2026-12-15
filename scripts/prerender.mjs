// Prérendu statique, lancé après `vite build`.
//
// L'application est rendue côté navigateur : sans cette étape, un robot qui
// n'exécute pas JavaScript ne reçoit qu'un `<div id="root">` vide et les
// balises de la page d'accueil, quelle que soit l'adresse.
//
// Pour chaque route, ce script écrit dist/<route>/index.html à partir de la
// coquille dist/app-shell.html : titre, description, canonique, Open Graph,
// robots, JSON-LD, et un contenu lisible dans `#root` que React remplace au
// démarrage. Il écrit aussi dist/404.html, que Cloudflare sert avec le statut 404
// pour toute adresse inconnue.
//
// La coquille (app-shell.html) est créée par vite.config.ts pendant le build
// et n'est jamais modifiée ici : c'est elle que le service worker met en
// cache, son empreinte reste donc exacte. Le script peut être relancé sans
// risque sur un dist/ existant.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createServer } from 'vite';
import {
  DIST, NOT_FOUND_FILE, ROOT, SHELL_FILE, allRoutes, notFoundRoute, privateRoutes, renderPage, routeFile,
  tools as baseTools,
} from './lib/seo-data.mjs';

const shellPath = join(DIST, SHELL_FILE);
if (!existsSync(shellPath)) {
  console.error(`Prérendu impossible : ${SHELL_FILE} est absent de dist/. Lancez d'abord \`vite build\`.`);
  process.exit(1);
}

// Mode d'emploi et FAQ de chaque outil : ils se déduisent de tool-config.ts,
// qui passe par les alias `@/` de l'application. Vite les résout (chargement
// SSR, sans serveur HTTP) : le texte statique est celui qu'affiche la page.
// Pages légales : leur texte est rendu par la vraie page (renderToStaticMarkup),
// pour qu'il figure dans le HTML servi et pas seulement après exécution de JavaScript.
const LEGAL_PATHS = ['/mentions-legales', '/politique-de-confidentialite', '/cgv', '/licences'];

async function loadToolHelp() {
  const vite = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    resolve: { alias: { '@': join(ROOT, 'src') } },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { toolHelpContent } = await vite.ssrLoadModule('/src/lib/ux/tool-help-seo.ts');
    const { renderLegalMain } = await vite.ssrLoadModule('/src/lib/seo/legal-markup.tsx');
    for (const path of LEGAL_PATHS) legalMain.set(path, renderLegalMain(path));
    return baseTools.map((tool) => ({ ...tool, help: toolHelpContent(tool.id) }));
  } finally {
    await vite.close();
  }
}

const legalMain = new Map();
const tools = await loadToolHelp();
const missingHelp = tools.filter((tool) => !tool.help).map((tool) => tool.id);
if (missingHelp.length) console.warn(`Prérendu : pas de mode d'emploi pour ${missingHelp.join(', ')}.`);

// La coquille porte `noindex` ; chaque page reçoit sa propre directive.
const shell = readFileSync(shellPath, 'utf8');

function write(file, html) {
  const target = join(DIST, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
}

const routes = allRoutes(tools);
for (const route of routes) write(routeFile(route.path), renderPage(shell, route, tools, legalMain.get(route.path)));
const emptyLegal = LEGAL_PATHS.filter((path) => !legalMain.get(path) || legalMain.get(path).length < 500);
if (emptyLegal.length) {
  console.error(`Prérendu : corps des pages légales vide pour ${emptyLegal.join(', ')}.`);
  process.exit(1);
}
write(NOT_FOUND_FILE, renderPage(shell, notFoundRoute('/404'), tools));

// Espace Premium (offre activée seulement) : pages servies avec le statut 200
// mais marquées `noindex`, absentes du sitemap. Sans ces fichiers, le retour
// de paiement arriverait sur la page 404 du serveur.
const privatePages = privateRoutes();
for (const route of privatePages) write(routeFile(route.path), renderPage(shell, route, tools));

const privateNote = privatePages.length ? ` + ${privatePages.length} pages Premium non indexées` : '';
console.log(`Prérendu : ${routes.length} pages (${tools.length} outils) + ${NOT_FOUND_FILE}${privateNote}.`);
