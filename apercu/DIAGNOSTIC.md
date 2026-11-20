# DocuSûr — diagnostic et aperçu « site immersif »

Établi le 20 novembre 2026, branche `feat/site-immersif`. Étapes 0 à 2 de la
feuille de route du groupe. Rien n'est intégré dans les vraies pages.

## Voir l'aperçu

```bash
npm run dev -- --port 8137 --strictPort
```

Puis ouvrir <http://localhost:8137/apercu/>. Le port 8080 habituel était
occupé par un autre projet sur ce poste ; sans conflit, `npm run dev` et
<http://localhost:8080/apercu/> suffisent.

L'aperçu n'existe qu'en développement : le build de production part du seul
`index.html` de la racine (vérifié : aucune trace de `apercu/` dans le build).

## État du dépôt avant tout changement

| Contrôle | Résultat |
|---|---|
| Dépôt | propre, branche `main`, commit `440e654` |
| Types (`npm run typecheck`) | aucune erreur |
| Lint (`npm run lint`) | aucun avertissement |
| Tests (`npm test`) | 445 réussis sur 445, 22 fichiers |
| Règles du dépôt | pas de `CLAUDE.md` ni `AGENTS.md` ; le `README.md` impose : « toute affirmation publiée doit pouvoir être vérifiée dans ce dépôt » |
| Thème par défaut | clair (déjà le cas), interrupteur clair / sombre / système |
| Langue | français seul, pas de système de traduction |

## Faut-il toucher au site ?

**Pas de refonte.** Le site est propre, rapide, cohérent avec la charte KAYZEN,
sans débordement à 375 px. C'est un site d'outils : le visiteur vient faire une
tâche, pas visiter. La mise en scène doit donc rester sur l'accueil et ne
jamais s'intercaler entre le visiteur et un outil.

## Les cinq demandes, une par une

| Demande | Verdict pour DocuSûr | Pourquoi |
|---|---|---|
| 1. Mur en perspective | **Oui, sur l'accueil** | Matière réelle : 43 captures des pages du site (5 pages principales, 38 outils). Limite honnête : les pages d'outils se ressemblent, le mur dit « beaucoup d'outils » plus qu'il ne montre de la variété. |
| 2. Cartes avec preuves chiffrées | **Non** | DocuSûr n'a ni réalisations ni clients, et aucun score mesuré et daté dans le dépôt. Les seuls chiffres vrais (75 outils, 5 familles, 0 fichier téléversé, 300 Mo) sont déjà dans le bandeau de chiffres. Rien à fabriquer. |
| 3. Scène fixe | **Oui** | Elle convient aux 5 familles d'outils : une capture entière du catalogue filtré reste à l'écran pendant que les familles défilent. Remplace la grille actuelle à contenu égal. |
| 4. Défilement de captures | **Faible, à trancher** | Montré dans l'aperçu pour juger sur pièce. Les captures d'outils sont presque identiques : deux rangées qui défilent apportent peu et répètent le mur. Mon avis : ne pas le garder sur l'accueil. |
| 5. Pied de page | **Oui** | Contact en très grand en ouverture, nom en filigrane à la fin, tout le pied de page actuel conservé entre les deux. |

Pages à laisser telles quelles : les 75 pages d'outils, le catalogue, les
tarifs, les pages légales. Les pages « Sécurité » et « À propos » pourraient
recevoir le mur dans leur en-tête à l'étape 4, si l'accueil est validé.

## Ce que montre l'aperçu

- **Héros** : badges, titre, chapô, deux boutons et trois preuves inchangés ; à
  droite, le mur de captures coupé en biais, monté après le premier affichage.
  Sur mobile, le mur passe sous le texte.
- **Illustration du héros** : déplacée sous « Comment ça marche », non modifiée.
- **Familles en scène fixe** : mêmes textes et mêmes liens que la grille
  actuelle. Un seul ajout : le lien « Voir les N outils » vers le catalogue
  filtré sur la famille.
- **Défilement d'outils** : ajout, avant l'appel final.
- **Pied de page** : bloc de contact (les deux phrases viennent de la section
  « Questions fréquentes »), vrai pied de page, filigrane « DocuSûr ».

Les autres sections (chiffres, outils phares, comment ça marche, pourquoi
DocuSûr, formats, comparatif, questions fréquentes, appel final) sont les
vrais composants du site, non modifiés.

## Ce qui contredit les décisions prises

La règle « aucun dégradé, halo ni effet verre » n'est **pas respectée par le
site actuel**. L'aperçu neutralise ces effets pour montrer le résultat, sans
toucher au site :

- halo terracotta derrière le héros et derrière l'illustration ;
- reflets en dégradé sur tous les bandeaux navy (`.band-navy::before`) ;
- fondu en dégradé des sections alternées (`.surface-sunken`) ;
- en-tête translucide et flouté (`backdrop-blur`) ;
- lueur colorée sous le bouton principal au survol.

Restent en place, à trancher : les ombres portées douces des cartes (échelle
`e1` à `e4`), le flou des fonds de fenêtres modales (carte de contact,
historique, dépôt de fichier) et le filtre collant du catalogue.

## Vérifié

- Types de l'aperçu et du site, lint sans avertissement, 445 tests réussis.
- Build de production sans trace de l'aperçu.
- Dans un navigateur, à 1440 × 900 et à 375 px, en clair et en sombre : héros
  et mur, scène fixe (reste à l'écran, la famille active suit le défilement),
  illustration, défilement, pied de page. Aucun débordement horizontal.
- Accents corrects, interrupteur de thème du site fonctionnel dans l'aperçu.
- Un lien de l'aperçu vers `/outils` ouvre bien la vraie page du site.

## Pas vérifié

- Le réglage « réduire les animations » (les règles sont écrites, pas testées).
- La navigation au clavier et un lecteur d'écran.
- Safari et Firefox ; un vrai téléphone.
- Les performances (Lighthouse) : sans objet tant que rien n'est intégré.
- Largeurs intermédiaires (tablette, 1024 px).
- L'offre Premium activée (`VITE_PREMIUM_ENABLED`).

## À savoir

- Les captures viennent du site en ligne, en thème clair. En thème sombre, le
  mur et la scène montrent donc des pages claires.
- Les vignettes du défilement font 480 px : légèrement floues sur écran à
  haute densité. À refaire en 960 px si le défilement est gardé.
- `node apercu/capturer.mjs` refait les captures. Le Chromium attendu par
  Playwright n'est pas installé sur ce poste : passer
  `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"`.
- Un premier passage des tests, lancé pendant un build, s'est terminé par un
  plantage de Node ; relancé seul, il passe (445 sur 445).
- Erreur de console déjà présente sur le site, sans rapport avec l'aperçu :
  React ne reconnaît pas la propriété `fetchPriority` dans `BrandEmblem.tsx`.
- Le dossier `apercu/` est à supprimer une fois l'intégration faite.
