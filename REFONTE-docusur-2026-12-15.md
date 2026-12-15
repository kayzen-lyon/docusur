# Suivi — refonte docusur (2026-12-15)

Branche : `refonte/2026-12-15` (worktree `D:/1x/Docusur/docusur-refonte`), base `origin/main` (1696453).

| Lot | État | Notes |
|---|---|---|
| 0 Repérage, audit, PRD | fait | Lighthouse prod avant : perf 89, a11y 100, BP 100, SEO 100 |
| 1 Gabarit | en cours | |
| 2 Mentions légales et identité | à faire | |
| 3 Contenu français | à faire | |
| 4 Langues | à faire | |
| 5 Contrôles | à faire | |
| 6 Préversion | à faire | |
| 7 Publication | à faire | |

## Journal
- 2026-12-15 : worktree créé, `npm ci`, Lighthouse prod, PRD.

## État final (2026-12-15)

Lots 1 à 7 faits. Version Worker publiée : 0e3e1e6c-6fef-45e8-940e-d1bfea6c1f4d (100 %), précédente : 4e69d1df-7389-429b-a284-a88e217b249b (retour : `npx wrangler rollback`).
Lighthouse mobile production : avant 89 / 100 / 100 / 100, après 90 / 100 / 100 / 100 (performance, accessibilité, bonnes pratiques, SEO).
Contrôles : types, lint, 648 tests, build, 97 pages prérendues, un H1, titres au plus 60, descriptions au plus 155, 0 lien interne cassé, sitemap et robots en 200.
Points restants : `npm audit` signale react-router (correctif en v7 seulement), pptxgenjs et image-size ; l'adresse de la carte de contact (6 rue de Bourgogne) diffère du siège légal (6 rue Pierre Termier) ; `preview_urls: false` empêche toute URL de préversion, contrôles faits via `wrangler dev` en local.
