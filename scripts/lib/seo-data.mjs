// Point d'entrée commun des scripts de build vers `src/lib/seo/*.ts`.
//
// Node importe directement ces fichiers TypeScript (il en retire les types) :
// les scripts et l'application lisent donc le même code, sans copie ni étape
// de compilation. Il faut Node 22.18 ou plus récent.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.features?.typescript) {
  console.error(
    `Node ${process.version} ne sait pas importer du TypeScript. Utilisez Node 22.18 ou plus récent (la CI utilise Node 22).`,
  );
  process.exit(1);
}

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// DOCUSUR_DIST permet d'essayer les scripts sur une copie de dist/.
export const DIST = process.env.DOCUSUR_DIST ? resolve(process.env.DOCUSUR_DIST) : join(ROOT, 'dist');
export const PUBLIC = join(ROOT, 'public');

const routes = await import('../../src/lib/seo/routes.ts');
const jsonld = await import('../../src/lib/seo/jsonld.ts');
const html = await import('../../src/lib/seo/html.ts');
const site = await import('../../src/lib/site.ts');
const { parseToolsSource } = await import('../../src/lib/seo/tools-source.ts');

/** Outils lus au moment du build dans src/constants/tools.ts — jamais recopiés. */
export const tools = parseToolsSource(readFileSync(join(ROOT, 'src', 'constants', 'tools.ts'), 'utf8'));

export const { allRoutes, notFoundRoute, groupByCategory, STATIC_PAGES, SITE_NAME } = routes;
// Offre Premium : le drapeau VITE_PREMIUM_ENABLED est lu ici dans process.env.
export const { isPaidTool, privateRoutes, seoPremiumEnabled } = routes;
export const { renderPage, renderShell, JSONLD_MARKER, FALLBACK_MARKER } = html;
export const { structuredDataFor, toolOfferPrice } = jsonld;
export const { SITE_URL, COMPANY, absoluteUrl } = site;

/** Fichier de `dist/` qui sert une route : `/outils/x` → `outils/x/index.html`. */
export function routeFile(path) {
  return path === '/' ? 'index.html' : join(...path.split('/').filter(Boolean), 'index.html');
}

export const SHELL_FILE = 'app-shell.html';
export const NOT_FOUND_FILE = '404.html';
