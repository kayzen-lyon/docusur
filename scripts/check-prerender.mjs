// Vérifie le résultat de `npm run build` : chaque route a son fichier HTML
// statique, avec son propre titre, sa propre adresse canonique, un JSON-LD
// lisible et un contenu sans JavaScript. Vérifie aussi la page 404, la
// coquille du service worker, le sitemap et les raccourcis du manifeste.
//
// Sort avec le code 1 à la première incohérence : c'est une étape de la CI.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DIST, FALLBACK_MARKER, JSONLD_MARKER, NOT_FOUND_FILE, SHELL_FILE, SITE_URL,
  allRoutes, privateRoutes, routeFile, seoPremiumEnabled, toolOfferPrice, tools,
} from './lib/seo-data.mjs';

const errors = [];
const fail = (message) => errors.push(message);

function read(file) {
  const path = join(DIST, file);
  if (!existsSync(path)) {
    fail(`${file} : fichier absent de dist/`);
    return null;
  }
  return readFileSync(path, 'utf8');
}

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const count = (html, needle) => html.split(needle).length - 1;

function readJsonLd(file, html) {
  const match = new RegExp(`<script type="application/ld\\+json" ${JSONLD_MARKER}>([\\s\\S]*?)</script>`).exec(html);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch (error) {
    fail(`${file} : JSON-LD illisible (${error.message})`);
    return null;
  }
}

const routes = allRoutes(tools);
const seenTitles = new Map();

for (const route of routes) {
  const file = routeFile(route.path);
  const html = read(file);
  if (html === null) continue;

  if (!html.includes(`<title>${escapeHtml(route.title)}</title>`)) fail(`${file} : titre attendu absent (${route.title})`);
  if (!html.includes(`<link rel="canonical" href="${route.url}" />`)) fail(`${file} : adresse canonique attendue absente (${route.url})`);
  if (!html.includes(`<meta property="og:url" content="${route.url}" />`)) fail(`${file} : og:url incorrect`);
  if (!html.includes(`<meta name="description" content="${escapeHtml(route.description)}" />`)) fail(`${file} : description incorrecte`);
  if (!html.includes('<meta name="robots" content="index, follow" />')) fail(`${file} : la page devrait être indexable`);
  for (const tag of ['<title>', 'rel="canonical"', 'name="description"', 'name="robots"', 'property="og:title"', 'application/ld+json']) {
    if (count(html, tag) !== 1) fail(`${file} : « ${tag} » présent ${count(html, tag)} fois au lieu d'une`);
  }
  if (!html.includes(FALLBACK_MARKER) || !html.includes(`<h1>${escapeHtml(route.heading)}</h1>`)) {
    fail(`${file} : contenu statique (h1) absent de #root`);
  }
  if (count(html, '<main') !== 1 || !html.includes('<a href="#contenu"') || !html.includes('<main id="contenu"')) {
    fail(`${file} : repère <main> unique ou lien d'évitement absent du contenu statique`);
  }
  if (!/<script type="module"[^>]+src="\/assets\//.test(html)) fail(`${file} : le script de l'application n'est plus référencé`);

  const jsonLd = readJsonLd(file, html);
  if (!jsonLd || !Array.isArray(jsonLd['@graph']) || jsonLd['@graph'].length === 0) {
    fail(`${file} : JSON-LD absent ou vide`);
  } else if (route.kind === 'tool') {
    const app = jsonLd['@graph'].find((node) => node['@type'] === 'SoftwareApplication');
    // « 0 », sauf pour un outil réservé à Premium quand l'offre est ouverte.
    if (!app || app.url !== route.url || app.offers?.price !== toolOfferPrice(route.tool)) fail(`${file} : SoftwareApplication incorrect`);
    if (!jsonLd['@graph'].some((node) => node['@type'] === 'BreadcrumbList')) fail(`${file} : fil d'Ariane absent`);
  }

  if (seenTitles.has(route.title)) fail(`${file} : même titre que ${seenTitles.get(route.title)}`);
  seenTitles.set(route.title, file);
}

// Page 404 : démarre l'application, n'est pas indexable, n'a pas de JSON-LD.
const notFound = read(NOT_FOUND_FILE);
if (notFound !== null) {
  if (!notFound.includes('<meta name="robots" content="noindex, follow" />')) fail(`${NOT_FOUND_FILE} : doit porter noindex`);
  if (notFound.includes('application/ld+json')) fail(`${NOT_FOUND_FILE} : ne doit pas porter de JSON-LD`);
  if (!/<script type="module"[^>]+src="\/assets\//.test(notFound)) fail(`${NOT_FOUND_FILE} : doit démarrer l'application`);
}

// Espace Premium : pages présentes et non indexables si l'offre est ouverte,
// absentes sinon (l'adresse doit alors rester une page introuvable).
const privatePages = privateRoutes();
for (const route of privatePages) {
  const file = routeFile(route.path);
  const html = read(file);
  if (html === null) continue;
  if (!html.includes('<meta name="robots" content="noindex, follow" />')) fail(`${file} : doit porter noindex`);
  if (html.includes('application/ld+json')) fail(`${file} : ne doit pas porter de JSON-LD`);
  if (!html.includes(`<title>${escapeHtml(route.title)}</title>`)) fail(`${file} : titre attendu absent (${route.title})`);
  if (!/<script type="module"[^>]+src="\/assets\//.test(html)) fail(`${file} : doit démarrer l'application`);
}
if (!seoPremiumEnabled()) {
  for (const file of ['premium/index.html', 'premium/activation/index.html']) {
    if (existsSync(join(DIST, file))) fail(`${file} : présent alors que l'offre Premium est désactivée (reconstruisez dist/)`);
  }
}

// Coquille du service worker : #root vide, non indexable, et bien précachée.
const shell = read(SHELL_FILE);
if (shell !== null) {
  if (!shell.includes('<div id="root"></div>')) fail(`${SHELL_FILE} : #root doit être vide`);
  if (!shell.includes('<meta name="robots" content="noindex, follow" />')) fail(`${SHELL_FILE} : doit porter noindex`);
}
const sw = read('sw.js');
if (sw !== null) {
  if (!sw.includes(`"${SHELL_FILE}"`)) fail(`sw.js : ${SHELL_FILE} n'est pas précaché`);
  if (/url:"index\.html"|url:"[^"]*\/index\.html"|url:"404\.html"/.test(sw)) {
    fail('sw.js : une page prérendue est précachée (seule la coquille doit l\'être)');
  }
}

// Sitemap : exactement les routes prérendues, ni plus ni moins.
const sitemap = read('sitemap.xml');
if (sitemap !== null) {
  const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)).map((match) => match[1]);
  const expected = routes.map((route) => route.url);
  for (const url of expected) if (!locs.includes(url)) fail(`sitemap.xml : ${url} manquante`);
  for (const url of locs) if (!expected.includes(url)) fail(`sitemap.xml : ${url} ne correspond à aucune page`);
}

// Raccourcis de l'application installée : chacun doit mener à une vraie page.
const manifestText = read('manifest.webmanifest');
if (manifestText !== null) {
  const manifest = JSON.parse(manifestText);
  for (const shortcut of manifest.shortcuts ?? []) {
    if (!routes.some((route) => route.path === shortcut.url)) fail(`manifeste : le raccourci ${shortcut.url} ne mène à aucune page`);
  }
}

for (const file of ['robots.txt', 'llms.txt', '.well-known/security.txt']) read(file);
const robots = read('robots.txt');
if (robots !== null && !robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) fail('robots.txt : ligne Sitemap absente');

if (errors.length > 0) {
  console.error(`Prérendu incorrect — ${errors.length} problème(s) :`);
  for (const message of errors.slice(0, 40)) console.error(`  - ${message}`);
  if (errors.length > 40) console.error(`  … et ${errors.length - 40} autre(s).`);
  process.exit(1);
}

console.log(`Prérendu vérifié : ${routes.length} pages (${tools.length} outils), ${NOT_FOUND_FILE}, ${SHELL_FILE}, sitemap et manifeste cohérents.`);
