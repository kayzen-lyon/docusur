# PRD — Refonte de docusur.kayzen-lyon.com (2026-12-15)

Référence : www.kayzen-lyon.com (kayzen-cf, branche `main`). Consigne : `CONSIGNE-VAGUE-1.md` (accord permanent de Tarek : aucune question, décisions tranchées ici).

## 1. Constat (production relevée le 2026-12-15)

- Hébergement : Worker Cloudflare `docusur` (`Server: cloudflare`), source `main` du dépôt (dernier commit 1696453, 2026-12-14). Site Vite + React 18, prérendu statique (`scripts/prerender.mjs`), 100 % français, aucune traduction existante.
- Lighthouse mobile de la production (avant) : performance 89, accessibilité 100, bonnes pratiques 100, SEO 100 (`lighthouse-prod-avant.json`).
- Gabarit : en-tête collant (non « intelligent »), pas de bandeau haut, pas de méga-menu vers www et les autres applications, pas de sélecteur de langue, thème à trois états dont « Système », pas de barre de progression de lecture, pas de bouton d'accessibilité, héros à deux pastilles + boutons « Accéder aux outils » / « Découvrir la sécurité », pied de page « ancienne génération » (e-mail géant, 5 colonnes, mention SIRET/hébergeur, filigrane 22 vw).
- Mentions légales : le texte est rendu par JavaScript (React). Le HTML prérendu ne contient que le titre et un chapeau : un robot qui n'exécute pas JavaScript ne voit ni SIRET, ni hébergeur, ni éditeur. Défaut confirmé (`curl` de `/mentions-legales`).
- Identité : déjà en entreprise individuelle (KAYZEN EI, SIRET 493 857 262 00098, APE 62.01Z, hébergeur Cloudflare, IONOS pour le domaine). Reste à corriger : « TVA non applicable, art. 293 B du CGI » (mentions, CGV, tarifs Premium, activation, tests, documentation) → « art. L. 233-3 du CIBS ». Commentaires et README mentionnent encore Vercel comme hébergeur (README) ; `vercel.json` et `api/` restent pour l'offre Premium non ouverte.
- Allégations vertes : aucune trouvée dans le code (recherche écologie, carbone, énergie, climat, planète : rien). À re-vérifier dans `llms.txt` généré et dans les pages de comparaison.
- « Lyon » : présent comme positionnement (pastille « Conçu à Lyon par KAYZEN », titre « À propos », vCard, pied de page, `llms.txt`). À retirer hors adresse légale.
- `html_handling: "drop-trailing-slash"` : déjà présent dans `wrangler.jsonc`. Le 307 observé sur `/mentions-legales/` renvoie vers `/mentions-legales` : c'est le comportement voulu, rien à ajouter.
- Langues : une seule (français). Pas de `hreflang`.

## 2. Cible

Enveloppe identique à www (bandeau, en-tête intelligent, méga-menu, sélecteur de langue, thème clair sans flash, progression de lecture, bouton d'accessibilité, héros, pied de page en ligne). Contenu propre à DocuSûr conservé (outils, captures du mur, familles d'outils). Logos inchangés.

## 3. Lots

0. Repérage, audit, PRD, suivi.
1. Gabarit : TopBanner, Header intelligent + MegaMenu (Outils, KAYZEN) + panneau mobile, LanguageSwitcher, thème clair/sombre sans « système » + script d'initialisation externe, ScrollProgressBar, AccessibilityToggle, héros, pied de page.
2. Mentions légales prérendues dans le HTML + identité (TVA CIBS partout) + retrait des traces Vercel déclarées.
3. Contenu français : « Lyon » retiré hors adresse, réponse directe en tête, FAQ cohérente avec `FAQPage`, faits datés.
4. Langues : le sélecteur ne liste que le français ; `hreflang` fr + x-default.
5. Contrôles : types, lint, tests, build, prérendu, liens, Lighthouse, `npm audit`, `react-doctor`.
6. Préversion (`wrangler versions upload --preview-alias refonte`), comparaison des liaisons.
7. Publication si tout est vert.

## 4. Décisions prises (justification)

1. **Branche de base : `origin/main`** : c'est la branche par défaut et celle dont le dernier commit (hébergeur Cloudflare, 2026-12-14) correspond au contenu servi.
2. **Pas de nouvelle dépendance** : les composants de www sont réécrits dans l'architecture de DocuSûr (react-router, Tailwind, lucide), sans l'i18n ni Supabase de www.
3. **Appel à l'action principal de DocuSûr conservé en premier** (« Accéder aux outils », gratuit, sans compte), second bouton remplacé par « Réserver un échange de 30 min » (https://www.kayzen-lyon.com/rendez-vous), conformément à la consigne. « Obtenir mon devis » reste dans le bandeau haut et le méga-menu (pas de troisième bouton dans le héros).
4. **Bouton principal de l'en-tête : « Ouvrir les outils »** (produit), pour la même raison. Le devis est dans le bandeau.
5. **Bandeau haut identique à www** : même remise (−30 % jusqu'au 31/12/2026, lien vers les tarifs de www), même phrase, lien « Obtenir mon devis » vers www ; la remise disparaît seule le 1er janvier 2027 (même règle que www).
6. **Sélecteur de langue : présent, une seule entrée (Français)**. Aucune langue n'est inventée ; l'ajout de langues est une vague dédiée. Le composant est prêt à recevoir d'autres entrées.
7. **Thème : clair par défaut, jamais « Système »**. Une valeur « system » déjà mémorisée est traitée comme « clair ». Initialisation par `/theme-init.js` synchrone (la CSP interdit les scripts inline) : aucun flash en thème sombre.
8. **Pied de page : six applications phares comme en tête de www** (JURIS LIMEN, KAYZEN CRM, KAYZEN Inbox, Kleaner, KAYZ, Kayzen Kloud), vignettes locales dans `public/apps/` (CSP `img-src 'self'`). Les outils DocuSûr (familles, populaires) restent accessibles par le plan du site, sans doublon.
9. **Recherche, historique et carte de contact conservés** dans l'en-tête : ils sont propres au produit (palette de commandes, historique de session). Ils prennent la place des icônes de www (QR, langue, thème) sans changer la hauteur ni la structure de la barre.
10. **Mentions légales prérendues** par rendu serveur du composant (`renderToStaticMarkup`) dans le prérendu : le texte est dans le HTML, React le remplace au démarrage. Même traitement pour la confidentialité et les CGU/CGV (pages légales).
11. **TVA : « art. L. 233-3 du CIBS »** partout, décision de Tarek du 2026-12-15 (prime sur www qui affiche encore 293 B).
12. **Lyon** : retiré des titres, descriptions, pastilles, pied de page, vCard et `llms.txt` ; conservé dans l'adresse légale, la juridiction compétente (tribunaux de Lyon) et le champ « lieu » d'exemple de l'outil de signature (donnée de test, pas un positionnement).
13. **Aucune allégation verte** à ajouter ; la recherche n'en trouve aucune. Si `llms.txt` ou une page en contient, elle est supprimée.
14. **Premium** : le drapeau reste fermé ; le code est mis à jour (TVA) mais aucune page Premium n'est ouverte.
15. **Publication** : Worker, via la version déjà testée (`wrangler versions deploy <id>@100%`), après avance simple sur `main`.
