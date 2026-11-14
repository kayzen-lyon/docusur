// Génère public/llms.txt et public/.well-known/security.txt.
//
// Ces deux fichiers sont produits au build plutôt qu'écrits à la main, pour
// qu'ils ne puissent pas mentir : le nombre et le nom des outils viennent de
// src/constants/tools.ts, l'éditeur et l'adresse de contact de
// src/lib/site.ts, et la date d'expiration de security.txt est recalculée à
// chaque build (la RFC 9116 demande moins d'un an).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  COMPANY, PUBLIC, SITE_NAME, STATIC_PAGES, SITE_URL, absoluteUrl, groupByCategory, isPaidTool, seoPremiumEnabled, tools,
} from './lib/seo-data.mjs';

const groups = groupByCategory(tools);

// Offre Premium ouverte (VITE_PREMIUM_ENABLED=true) : le résumé ne doit plus
// dire « gratuite » sans nuance ni « aucun paiement ». Drapeau absent : texte inchangé.
const premium = seoPremiumEnabled();
const freeTools = tools.filter((tool) => !isPaidTool(tool)).length;
const summary = premium
  ? `${SITE_NAME} est une boîte à outils pour les documents (PDF, images, Word, Excel, PowerPoint) qui s'exécute entièrement dans le navigateur. Elle compte ${tools.length} outils, dont ${freeTools} utilisables gratuitement avec des plafonds ; une offre Premium payante lève ces plafonds et ouvre la reconnaissance de texte. Site en français.`
  : `${SITE_NAME} est une boîte à outils gratuite pour les documents (PDF, images, Word, Excel, PowerPoint) qui s'exécute entièrement dans le navigateur. Elle compte ${tools.length} outils. Site en français.`;
const accountLine = premium
  ? "- Aucun compte n'est demandé. L'offre Premium se règle chez Stripe et s'active par une clé de licence ; les fichiers restent traités dans le navigateur, y compris avec Premium."
  : "- Aucun compte n'est demandé et aucun paiement n'est proposé.";

const llms = `# ${SITE_NAME}

> ${summary}

## Fonctionnement et confidentialité

- Les fichiers sont traités dans l'onglet du navigateur (JavaScript et WebAssembly). Ils ne sont pas téléversés : le serveur ne sert que les fichiers du site.
${accountLine}
- Aucune ressource n'est chargée depuis un autre domaine : polices, moteurs WebAssembly et données de reconnaissance de texte sont servis par le site.
- Le navigateur conserve uniquement le thème, le cache de l'application${premium ? ', la clé de licence Premium des abonnés' : ''} et un historique des noms de fichiers traités, effacé au bout d'une heure.
- L'application est installable (PWA). Les pages restent consultables hors connexion ; les moteurs les plus lourds (reconnaissance de texte, par exemple) le sont après une première utilisation en ligne.

## Éditeur

- ${COMPANY.name} (${COMPANY.legalForm}), ${COMPANY.address.city}, France — ${COMPANY.website}
- Contact : ${COMPANY.email}

## Pages

${STATIC_PAGES.map((page) => `- [${page.heading}](${absoluteUrl(page.path)}) : ${page.description}`).join('\n')}

## Outils

${groups
  .map(
    (group) =>
      `### ${group.category}\n\n${group.tools
        .map((tool) => `- [${tool.name}](${absoluteUrl(`/outils/${tool.id}`)}) : ${tool.description}`)
        .join('\n')}`,
  )
  .join('\n\n')}
`;

writeFileSync(join(PUBLIC, 'llms.txt'), llms);

// Expiration à 300 jours : sous la limite d'un an, et assez loin pour qu'un
// site reconstruit de temps en temps ne publie jamais un fichier périmé.
const expires = new Date(Date.now() + 300 * 24 * 60 * 60 * 1000);
expires.setUTCHours(0, 0, 0, 0);

const security = `# Signaler une faille de sécurité sur ${SITE_NAME} (RFC 9116)
Contact: mailto:${COMPANY.email}
Expires: ${expires.toISOString().replace('.000Z', 'Z')}
Preferred-Languages: fr, en
Canonical: ${SITE_URL}/.well-known/security.txt
`;

mkdirSync(join(PUBLIC, '.well-known'), { recursive: true });
writeFileSync(join(PUBLIC, '.well-known', 'security.txt'), security);

console.log(`llms.txt généré (${tools.length} outils, ${groups.length} catégories) ; security.txt expire le ${expires.toISOString().slice(0, 10)}.`);
