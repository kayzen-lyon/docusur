// Génère public/sitemap.xml à partir des routes statiques et de la liste d'outils.
// Lu par les moteurs de recherche pour indexer les 60+ pages d'outils.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://docusur.kayzen-lyon.com';

// Extrait les ids d'outils depuis src/constants/tools.ts sans exécuter de TS
const toolsSrc = readFileSync(join(process.cwd(), 'src', 'constants', 'tools.ts'), 'utf8');
const ids = Array.from(toolsSrc.matchAll(/\bid:\s*"([^"]+)"/g)).map((m) => m[1]);

const staticRoutes = ['', 'outils', 'tarifs', 'securite', 'a-propos', 'mentions-legales', 'politique-de-confidentialite', 'cgv', 'licences'];
const urls = [
  ...staticRoutes.map((r) => `${BASE}/${r}`.replace(/\/$/, r === '' ? '/' : '')),
  ...ids.map((id) => `${BASE}/outils/${id}`),
];

const today = new Date().toISOString().slice(0, 10);
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`).join('\n')}
</urlset>
`;

writeFileSync(join(process.cwd(), 'public', 'sitemap.xml'), xml);
console.log(`sitemap.xml généré : ${urls.length} URLs (${ids.length} outils).`);
