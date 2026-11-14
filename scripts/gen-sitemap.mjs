// Génère public/sitemap.xml à partir des routes déclarées dans
// src/lib/seo/routes.ts et de la liste d'outils.
//
// `lastmod` est la date du dernier commit qui a touché les fichiers de la
// page. Sans historique Git (archive, dépôt superficiel), c'est la date du
// jour : mieux vaut une date approximative qu'une date fausse et figée.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PUBLIC, ROOT, allRoutes, tools } from './lib/seo-data.mjs';

const today = new Date().toISOString().slice(0, 10);
const cache = new Map();
let gitFallbacks = 0;

function lastCommitDate(files) {
  const key = files.join('|');
  if (cache.has(key)) return cache.get(key);
  let date = today;
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) date = out;
    else gitFallbacks++;
  } catch {
    gitFallbacks++;
  }
  cache.set(key, date);
  return date;
}

const routes = allRoutes(tools);
const entries = routes.map((route) =>
  [
    '  <url>',
    `    <loc>${route.url}</loc>`,
    `    <lastmod>${lastCommitDate(route.sources)}</lastmod>`,
    `    <changefreq>${route.changefreq}</changefreq>`,
    `    <priority>${route.priority.toFixed(1)}</priority>`,
    '  </url>',
  ].join('\n'),
);

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`;

writeFileSync(join(PUBLIC, 'sitemap.xml'), xml);
const note = gitFallbacks ? ` — ${gitFallbacks} date(s) Git indisponible(s), remplacée(s) par ${today}` : '';
console.log(`sitemap.xml généré : ${routes.length} URL (${tools.length} outils)${note}.`);
