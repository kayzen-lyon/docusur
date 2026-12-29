# Roadmap DocuSûr — 200 propositions d'amélioration

Établie le 13 novembre 2026 à partir de `AUDIT-2026-11-13.md`.

**Lecture des étiquettes**

- Priorité : **P0** à traiter avant toute communication, **P1** prochain trimestre, **P2** semestre, **P3** opportunité.
- Effort : **S** moins d'une journée, **M** un à trois jours, **L** une semaine ou plus.

**Ordre conseillé**

1. Vague 1 — Confiance : toutes les P0 (allégations, outils trompeurs, sécurité, domaine).
2. Vague 2 — Solidité : tests, typage strict, workers, limites de taille.
3. Vague 3 — Expérience : accessibilité, ergonomie des outils, finitions visuelles.
4. Vague 4 — Croissance : nouveaux outils, SEO, offre payante réelle.

## État au 22 décembre 2026

Vérifié dans le code (`src/`, `index.html`, textes générés par `scripts/`) :

- **21–25** : plus aucune mention de « AES-256 au repos », « containers », « tmpfs », « infrastructure 100 % française », « Conformité HIPAA », « Labellisé French Tech », statut ESS, « LLM local » ou « IA auto-hébergée ». Les pages Sécurité et À propos ne décrivent que le traitement local et l'hébergeur réel. Seule mention d'AES-256 : le chiffrement de l'outil « Protéger » (qpdf), qui est réel.
- **26–27, 192–193** : modèle économique tranché. L'offre « DocuSûr Premium » (7 €/mois, 48 €/an, licences, fonctions `api/` de paiement, pages `/premium`, drapeau `VITE_PREMIUM_ENABLED`) est **supprimée** du code. Le seul système d'offre est le compte KAYZEN : quota quotidien gratuit et KAYZEN Perso, communs à DocuSûr, Studio AI et KleanPix (page Tarifs, CGV des applications sur kayzen-lyon.com). La page `/cgv` reste « Conditions générales d'utilisation ».
- **Textes générés** : `llms.txt` ne dit plus « aucun paiement » ni « aucune ressource d'un autre domaine » (le module du compte KAYZEN vient de compte.kayzen-lyon.com) ; la description de l'accueil n'annonce plus « 75 outils » (il y en a 86).
- **PDF en Word (mise en page reconstituée)** : MuPDF lit texte, polices, images et filets ; `src/lib/pdf/pdf-word-layout.ts` reconstitue paragraphes, titres (Titre 1 à 3), alignements, retraits, deux colonnes, tableaux (cellules sur plusieurs lignes, bordures si le PDF en trace), images (en ligne, ou flottantes si du texte les borde), en-têtes et pieds de page répétés ; `pdf-word-docx.ts` écrit le .docx (une section par page, format conservé). Banc de 10 PDF générés dans `pdf-word.test.ts` (texte, ordre de lecture, tableau, image, titres, styles, alignements, pages, accents/puces, facture). L'encart « À savoir » liste ce qui est conservé et ce qui ne l'est pas (fonds et dessins vectoriels, cellules fusionnées, plus de deux colonnes, polices remplacées).
- **Pages métier** : `/metiers`, `/metiers/rh`, `/metiers/comptables`, `/metiers/sante`, `/metiers/juristes` (source unique `src/lib/seo/metiers.ts`), prérendues, au sitemap et dans `llms.txt`, reliées depuis le pied de page, les pages d'outils concernées et entre elles. Aucune certification revendiquée ; chaque page a sa liste « Ce que DocuSûr ne fait pas ».
- **Automatisations** : « Tout exporter » sauvegarde toutes les recettes et leur historique (création, dernière utilisation) dans un fichier daté ; l'import accepte ce fichier ou une recette seule et fusionne sans écraser (identique : non dupliquée ; modifiée : ajoutée en copie).
- Reste ouvert : `npm run check:prerender` (contenu statique absent de `#root` sur les pages légales) et `npm run check:bundle` (feuille de style 16,8 ko pour un budget de 15 ko) échouaient déjà avant ces changements.

---

## A. Fiabilité et exactitude des outils (1–20)

1. **[P0·S]** Renommer `signer` en « Apposer une mention de signature » et retirer « électronique sécurisée » tant qu'aucune signature cryptographique n'existe.
2. **[P0·S]** Retirer l'outil `pdf-a` ou le renommer « Nettoyer les métadonnées » : il ne produit pas de PDF/A.
3. **[P0·M]** `compresser` : avertir que le texte devient une image, et rendre l'original si le résultat est plus lourd.
4. **[P0·M]** Ajouter un vrai mode de compression sans perte de texte (recompression des images et des flux via qpdf ou MuPDF).
5. **[P1·S]** `jpg-pdf` et `numeriser` : convertir WebP et BMP via un canvas avant l'insertion.
6. **[P1·M]** Embarquer une police Unicode (via fontkit) pour tous les outils « texte vers PDF », le tampon et le filigrane.
7. **[P1·S]** Découper les fichiers texte sur `\r?\n` et remplacer les tabulations : les fichiers Windows échouent aujourd'hui.
8. **[P1·S]** Retirer `.doc` et `.ppt` des formats acceptés, ou afficher un message clair « convertissez d'abord en .docx ».
9. **[P1·M]** `reparer` : utiliser réellement qpdf au lieu d'un simple chargement puis enregistrement.
10. **[P1·M]** `comparer` : comparer le texte ligne à ligne avec un vrai algorithme de différence, et afficher un rendu côte à côte.
11. **[P1·M]** `html-pdf` : exclure scripts et styles, conserver titres, listes, liens et images.
12. **[P1·M]** `excel-pdf` et `csv-pdf` : ne plus tronquer colonnes et cellules ; gérer les guillemets du CSV.
13. **[P2·L]** `extraire-tableaux` : détecter réellement les tableaux par alignement des colonnes.
14. **[P0·S]** `purge-adn` : retirer la mention « aucune trace résiduelle » ou la prouver par une vérification après traitement.
15. **[P1·M]** `anonymiser-rgpd` : couvrir les numéros « +33 6… », les numéros de sécurité sociale avec espaces, les IBAN et les adresses courriel.
16. **[P1·S]** `niveaux-gris` et `inverser-couleurs` : prévenir que le texte est converti en image.
17. **[P2·S]** Corriger l'extension du WebP pivoté, qui sort en JPEG nommé `.webp`.
18. **[P2·S]** Conserver la transparence des PNG au lieu d'un fond noir.
19. **[P2·S]** Autoriser le départ à 0 dans la numérotation (`start || 1` l'interdit).
20. **[P1·S]** `ocr` et `lire-qr` : détecter le type par l'extension quand `file.type` est vide.

## B. Sécurité, confidentialité et conformité légale (21–40)

21. **[P0·S]** Corriger la page Sécurité : retirer « AES-256 au repos », « containers », « tmpfs » et « infrastructure 100 % française ».
22. **[P0·S]** Retirer « Conformité HIPAA » partout, ou la documenter.
23. **[P0·S]** Vérifier puis retirer ou justifier « Labellisé French Tech » et le statut ESS.
24. **[P0·S]** Retirer « LLM local, IA auto-hébergée » de la page À propos.
25. **[P0·S]** Reformuler « 100 % Français » : l'hébergeur est américain ; écrire « édité en France, traité sur votre appareil ».
26. **[P0·M]** Page Tarifs : retirer les prix ou les marquer « à venir » tant qu'aucun paiement n'existe.
27. **[P0·S]** Renommer « CGU / CGV » en « CGU » tant qu'il n'y a pas de vente.
28. **[P0·M]** Ajouter une politique de sécurité du contenu stricte dans `vercel.json`, à tester en mode rapport d'abord.
29. **[P0·S]** Ajouter `frame-ancestors 'none'` et `X-Frame-Options: DENY` contre le détournement de clic.
30. **[P0·S]** Compléter les mentions légales : directeur de la publication, téléphone, numéro de TVA.
31. **[P0·S]** Unifier l'adresse de contact entre les trois pages légales.
32. **[P0·S]** Déclarer l'historique de session dans la politique de confidentialité, ou le passer en `sessionStorage`.
33. **[P0·S]** Appeler `purgeExpired` au démarrage : la purge à une heure n'a jamais lieu aujourd'hui.
34. **[P1·M]** Remplacer `xlsx` 0.18.5 de npm par la version maintenue distribuée par SheetJS.
35. **[P1·S]** Fusionner les 4 demandes Dependabot en attente.
36. **[P1·S]** Passer `zod` à une version corrigée, ou le retirer puisqu'il n'est pas utilisé.
37. **[P1·S]** Supprimer le bandeau cookies : le stockage utilisé est strictement nécessaire et n'exige pas de consentement.
38. **[P1·S]** Ajouter `Cross-Origin-Opener-Policy: same-origin` et restreindre davantage `Permissions-Policy`.
39. **[P2·M]** Faire tourner `npm audit` et un contrôle de licences dans une action GitHub à chaque demande de fusion.
40. **[P2·M]** Publier une page « Preuve de confidentialité » : aucune requête réseau pendant un traitement, démontrée par une capture de l'onglet réseau.

## C. Performance et architecture (41–60)

41. **[P1·L]** Déplacer tous les traitements dans un Web Worker (`comlink` est déjà installé) pour ne plus figer l'interface.
42. **[P1·M]** Fixer des plafonds de taille et de nombre de pages par outil, avec un message explicite.
43. **[P1·M]** `ocrSearchable` : traiter page par page sans garder toutes les images en mémoire.
44. **[P1·S]** `splitBySize` : supprimer l'enregistrement complet à chaque page, de coût quadratique.
45. **[P1·S]** Appeler `destroy()` sur les documents pdf.js et MuPDF après usage.
46. **[P1·S]** Arrêter le worker Tesseract dans un `finally`.
47. **[P1·S]** Révoquer chaque `URL.createObjectURL` après téléchargement.
48. **[P1·S]** Charger toutes les pages en différé avec `React.lazy`.
49. **[P1·S]** Sortir `heic2any`, `xlsx`, `pptxgenjs` et `jsQR` du précache du service worker.
50. **[P2·M]** Remplacer `heic2any` (1,35 Mo, non maintenu) par un décodeur plus léger chargé à la demande.
51. **[P1·M]** Supprimer les 28 dépendances inutilisées et les 40 composants `ui` morts.
52. **[P1·M]** Découper `processors.ts` (1000 lignes) par domaine : gestion, conversion, sécurité, édition.
53. **[P1·S]** Supprimer les 300 lignes de processeurs qui ne sont plus dans le registre.
54. **[P1·M]** Factoriser `loadPdfJs`, `pdfBlob`, `formatBytes` et la boucle de rendu de page dans un module commun.
55. **[P2·M]** Typer le résultat d'analyse au lieu de le transmettre dans une chaîne `__ANALYSIS_JSON__`.
56. **[P2·M]** Permettre l'annulation d'un traitement en cours (`AbortController`).
57. **[P2·S]** Retirer `QueryClientProvider` : aucune requête ne l'utilise.
58. **[P2·M]** Fixer un budget de poids par fichier JS, contrôlé à chaque build.
59. **[P2·M]** Précharger le moteur de l'outil dès le survol de sa carte.
60. **[P3·L]** Compiler MuPDF avec les seules fonctions utilisées pour passer sous 10 Mo.

## D. Qualité du code et tests (61–80)

61. **[P1·L]** Activer `strict`, `strictNullChecks` et `noImplicitAny`, puis corriger les erreurs par dossier.
62. **[P1·S]** Corriger les 14 erreurs ESLint restantes.
63. **[P1·S]** Réactiver la règle `no-unused-vars`.
64. **[P1·M]** Créer un jeu de fichiers d'essai : PDF simple, chiffré, numérisé, formulaire, 500 pages, corrompu.
65. **[P1·L]** Écrire un test unitaire par processeur, en commençant par les 15 outils les plus utilisés.
66. **[P1·M]** Tester `parsePageRanges` et les autres analyseurs de saisie sur les cas limites.
67. **[P1·M]** Réparer `playwright.config.ts`, qui importe un paquet absent.
68. **[P1·L]** Tests de bout en bout sur 5 parcours : fusionner, compresser, protéger, OCR, signer.
69. **[P2·M]** Test automatique d'accessibilité (axe) sur chaque page.
70. **[P2·M]** Captures de référence visuelles pour détecter les régressions de la charte.
71. **[P1·M]** Action GitHub : types, lint, tests et build à chaque demande de fusion.
72. **[P2·S]** Crochet de pré-validation : lint et types sur les fichiers modifiés.
73. **[P1·S]** Ajouter `catch` et message d'erreur à `PdfEditor.loadFile`, `exportPdf` et `CameraScanner.buildPdf`.
74. **[P1·S]** `SessionHistory` : traiter l'échec d'IndexedDB au lieu d'un chargement sans fin.
75. **[P2·S]** Remplacer les `@ts-ignore` par un fichier de déclaration de types pour qpdf.
76. **[P2·S]** Supprimer les `console.error` de production.
77. **[P2·M]** Centraliser les erreurs dans un type `ToolError` avec un code et un message destiné à l'utilisateur.
78. **[P2·S]** Retirer `lovable-tagger` et renommer le paquet `vite_react_shadcn_ts` en `docusur`.
79. **[P2·S]** Garder un seul fichier de verrouillage : `bun.lock`, `bun.lockb` et `package-lock.json` coexistent.
80. **[P2·M]** Réécrire le README : installation, architecture, ajout d'un outil, déploiement.

## E. Design et interface (81–100)

81. **[P1·M]** Créer le logotype DocuSûr dans la charte Kayzen, avec icône, favicon et icône masquable.
82. **[P1·M]** Produire une image de partage 1200×630 aux couleurs de la charte.
83. **[P1·M]** Harmoniser les pages légales : gabarit de lecture à 68 caractères, sommaire latéral collant.
84. **[P1·M]** Refondre la page d'un outil : fil d'Ariane, colonne d'options à droite, résultat en carte élevée.
85. **[P1·S]** Remplacer les couleurs d'icône par outil par un code à trois teintes de la charte, une par catégorie.
86. **[P2·M]** Illustrer chaque catégorie d'outils par un pictogramme dessiné sur mesure.
87. **[P2·M]** Héros de l'accueil : démonstration animée d'un fichier déposé puis traité, sans vidéo externe.
88. **[P2·S]** Ajouter une section « Comment ça marche » en trois étapes sur l'accueil.
89. **[P2·S]** Ajouter une foire aux questions en accordéon sur l'accueil et la page Tarifs.
90. **[P2·M]** États vides illustrés : historique vide, recherche sans résultat, page 404.
91. **[P1·S]** Refaire la page 404 en français, dans le gabarit, avec recherche d'outil.
92. **[P2·S]** Squelettes de chargement pendant l'arrivée d'un moteur lourd.
93. **[P2·M]** Barre de progression unifiée avec étape en cours et temps restant estimé.
94. **[P2·S]** Remplacer les confettis de fin par une animation sobre, cohérente avec la charte.
95. **[P2·S]** Faire glisser les couleurs lors du changement de thème.
96. **[P2·M]** Suivre le thème du système par défaut, avec un choix à trois positions.
97. **[P2·S]** Ajouter le bouton de retour en haut avec anneau de progression, comme sur le site Kayzen.
98. **[P2·M]** Bandeau « Un produit Kayzen » avec lien vers les autres applications de l'agence.
99. **[P3·M]** Documenter les composants dans une page de référence interne (boutons, cartes, bandeaux, champs).
100. **[P3·S]** Feuille de style d'impression pour les pages légales.

## F. Accessibilité (101–120)

101. **[P0·S]** Rendre la zone de dépôt focalisable et activable au clavier (bouton ou étiquette réels).
102. **[P1·S]** Ajouter un lien d'évitement « Aller au contenu ».
103. **[P1·S]** Déplacer le focus sur le titre de page à chaque changement de route.
104. **[P1·M]** Tiroir d'historique : rôle de dialogue, piège de focus, fermeture par Échap.
105. **[P1·S]** Annoncer la progression et les erreurs par une zone `aria-live`.
106. **[P1·M]** Signature : proposer la saisie au clavier et l'import d'une image.
107. **[P1·S]** Associer chaque étiquette à son champ dans `ToolOptions`.
108. **[P1·S]** Nommer le champ de recherche de la page Outils.
109. **[P1·S]** Nommer les boutons à icône seule (suppression de fichier, fermeture).
110. **[P1·S]** `aria-pressed` sur les filtres de catégorie et les outils de l'éditeur.
111. **[P1·S]** Rendre visibles au focus les boutons de suppression qui n'apparaissent qu'au survol.
112. **[P1·S]** Envelopper l'application dans `MotionConfig reducedMotion="user"`.
113. **[P1·S]** Corriger la hiérarchie des titres de la page Sécurité et retirer le `<main>` imbriqué.
114. **[P2·L]** Éditeur PDF : placer et déplacer les éléments au clavier.
115. **[P2·M]** Mode contraste renforcé, repris de la charte Kayzen.
116. **[P2·M]** Option de police Atkinson Hyperlegible et réglage de taille du texte.
117. **[P2·S]** Vérifier que chaque cible tactile atteint 44 pixels.
118. **[P2·M]** Mesurer tous les contrastes en clair et en sombre, et publier les résultats.
119. **[P2·M]** Rédiger et publier la déclaration d'accessibilité.
120. **[P3·L]** Faire auditer l'application avec un lecteur d'écran par un utilisateur concerné.

## G. Ergonomie des outils (121–140)

121. **[P1·M]** Aperçu des pages en vignettes avant traitement.
122. **[P1·M]** Réordonner les fichiers et les pages par glisser-déposer, avec équivalent clavier.
123. **[P1·S]** Coller un fichier depuis le presse-papiers.
124. **[P1·S]** Afficher la taille avant et après, et le gain en pourcentage.
125. **[P1·M]** Enchaîner un second outil sur le résultat sans le télécharger.
126. **[P2·L]** Chaînes d'outils enregistrables : par exemple fusionner, compresser, puis protéger.
127. **[P1·M]** Traitement par lot avec une file d'attente et un état par fichier.
128. **[P2·S]** Mémoriser les dernières options choisies pour chaque outil.
129. **[P2·S]** Épingler ses outils favoris sur l'accueil.
130. **[P2·S]** Afficher les outils récemment utilisés.
131. **[P1·S]** Recherche tolérante aux fautes et aux synonymes (« réduire » trouve « compresser »).
132. **[P2·S]** Raccourcis clavier documentés dans une fenêtre d'aide.
133. **[P1·M]** Éditeur PDF : remplacer `window.prompt` par une saisie en place.
134. **[P1·S]** Éditeur PDF : lever ou signaler la limite de 30 pages.
135. **[P1·S]** Éditeur PDF : aligner la taille de l'aperçu sur celle de l'export.
136. **[P2·M]** Annuler et rétablir dans l'éditeur.
137. **[P1·S]** Scanner : corriger la caméra qui reste allumée et l'aperçu absent après « Nouveau scan ».
138. **[P2·L]** Scanner : détection des bords et redressement de la perspective.
139. **[P1·S]** Messages d'erreur qui disent quoi faire, et non seulement ce qui a échoué.
140. **[P2·S]** Proposer un nom de fichier modifiable avant le téléchargement.

## H. Nouvelles fonctionnalités (141–160)

141. **[P1·L]** Signature électronique réelle par certificat (PAdES), avec vérification d'une signature existante.
142. **[P1·L]** Conversion PDF/A véritable, avec rapport de validation.
143. **[P2·L]** Remplir, créer et aplatir des formulaires PDF.
144. **[P2·M]** Caviardage définitif avec contrôle que le texte masqué a bien disparu.
145. **[P2·M]** Recherche de texte dans plusieurs PDF à la fois.
146. **[P2·M]** Extraire toutes les images d'un PDF dans une archive.
147. **[P2·M]** Ajouter, modifier et supprimer les signets et la table des matières.
148. **[P2·M]** Recadrer les marges et redimensionner les pages vers un format standard.
149. **[P2·M]** En-têtes et pieds de page personnalisés avec variables : date, numéro, titre.
150. **[P2·L]** Factures électroniques Factur-X : lecture et contrôle (génération faite, profil EN 16931), en vue de l'obligation française.
151. **[P2·M]** Convertir un courriel `.eml` en PDF (`postal-mime` est déjà installé mais inutilisé).
152. **[P2·L]** OCR dans d'autres langues, téléchargées à la demande.
153. **[P3·L]** Résumé et questions sur un document par un petit modèle exécuté dans le navigateur.
154. **[P3·L]** Traduction locale d'un PDF en conservant la mise en page.
155. **[P2·M]** Comparaison visuelle de deux versions, avec les écarts surlignés.
156. **[P2·M]** Empreinte SHA-256 et attestation d'intégrité téléchargeable.
157. **[P2·M]** Chiffrement de fichier par mot de passe pour un envoi sécurisé, déchiffrable sur DocuSûr.
158. **[P2·M]** Contrôle d'accessibilité d'un PDF : balisage, langue, textes de remplacement.
159. **[P3·M]** Extension de navigateur : clic droit sur un PDF pour l'ouvrir dans DocuSûr.
160. **[P3·L]** Application de bureau hors ligne (Tauri), pour les postes sans accès à Internet.

## I. Référencement, contenu et acquisition (161–180)

161. **[P0·S]** Définir une constante `SITE_URL = https://docusur.kayzen-lyon.com` et l'utiliser partout.
162. **[P0·S]** Rediriger `docusur.vercel.app` vers le domaine principal en 308.
163. **[P0·S]** Ajouter une balise canonique sur chaque route.
164. **[P0·S]** Régénérer le sitemap et `robots.txt` avec le bon domaine.
165. **[P1·M]** Prérendre les 80 routes en HTML statique : le contenu n'existe aujourd'hui qu'après exécution du script.
166. **[P1·S]** Renvoyer un vrai statut 404 pour les adresses inconnues.
167. **[P1·M]** Titre et description propres à chaque page.
168. **[P1·S]** Balises `og:image` et `twitter:image`.
169. **[P1·M]** Données structurées `Organization`, `WebSite` et `SoftwareApplication` présentes dans le HTML servi.
170. **[P1·L]** Un texte utile de 300 mots par outil : cas d'usage, étapes, questions fréquentes.
171. **[P2·M]** Données structurées `HowTo` et `FAQPage` sur les pages d'outils.
172. **[P2·L]** Pages comparatives factuelles : DocuSûr face aux services en ligne qui téléversent les fichiers.
173. **[P2·L]** Pages par métier : avocats, experts-comptables, santé, ressources humaines.
174. **[P2·L]** Guides pratiques : « caviarder un PDF correctement », « signer un contrat », « préparer un PDF/A ».
175. **[P2·S]** Fichier `llms.txt` décrivant le service pour les assistants d'IA.
176. **[P2·M]** Fil d'Ariane visible, doublé de ses données structurées.
177. **[P2·S]** Maillage interne : outils similaires et outils complémentaires sur chaque page.
178. **[P2·M]** Mesure d'audience sans cookie et auto-hébergée, ou aucune : à trancher et à écrire dans la politique.
179. **[P3·L]** Version anglaise, puis les langues déjà gérées sur le site Kayzen.
180. **[P3·M]** Journal des nouveautés public, alimenté à chaque mise en production.

## J. PWA, produit et exploitation (181–200)

181. **[P1·S]** Résoudre l'écart `.gitignore` : versionner les fichiers Tesseract ou les télécharger au build.
182. **[P1·S]** Confirmer et documenter le mode de déploiement, puis activer le déploiement automatique depuis `main`.
183. **[P1·M]** Bouton « Préparer le mode hors ligne » qui télécharge les moteurs choisis, avec leur poids affiché.
184. **[P1·S]** Indicateur « hors ligne » et liste des outils disponibles sans réseau.
185. **[P1·S]** Versionner `/tess` et `/tessdata` pour que le cache de 90 jours puisse être renouvelé.
186. **[P1·S]** Empêcher la mise en cache d'une page HTML à la place d'un fichier wasm manquant.
187. **[P2·S]** Exclure `/sitemap.xml`, `/robots.txt` et `/tess` du repli de navigation.
188. **[P2·S]** Compléter le manifeste : `id`, `scope`, vraie icône masquable, captures d'écran.
189. **[P2·M]** Ouvrir un PDF depuis l'explorateur de fichiers (`file_handlers`) et recevoir un partage (`share_target`).
190. **[P2·S]** Raccourcis d'application vers les quatre outils les plus utilisés.
191. **[P2·S]** Décaler la notification de mise à jour pour qu'elle ne recouvre plus d'autres éléments.
192. **[P1·M]** Décider du modèle économique : gratuit intégral, don, ou offre professionnelle réelle.
193. **[P2·L]** Si une offre payante est retenue : comptes, paiement, facturation et CGV conformes.
194. **[P2·L]** Offre « instance privée » : déploiement sous le domaine du client, à ses couleurs.
195. **[P2·M]** Formulaire de contact réel pour le bouton « Contacter notre expert sécurité », aujourd'hui inactif.
196. **[P2·S]** Rendre fonctionnel ou retirer le lien « Télécharger notre livre blanc ».
197. **[P2·M]** Collecte d'erreurs sans donnée personnelle ni nom de fichier, activée sur accord explicite.
198. **[P2·S]** Page d'état et numéro de version visibles dans le pied de page.
199. **[P2·M]** Canal de retour utilisateur : formulaire court « cet outil a-t-il fonctionné ? ».
200. **[P3·M]** Publier le code des processeurs sous licence libre pour rendre vérifiable la promesse « 100 % local ».

---

## Récapitulatif

| Priorité | Nombre | Contenu principal |
|---|---|---|
| P0 | 23 | Allégations, outils trompeurs, sécurité, domaine canonique, mentions légales |
| P1 | 85 | Fiabilité, workers, tests, accessibilité, ergonomie, SEO technique |
| P2 | 81 | Finitions visuelles, nouveaux outils, contenu, PWA avancée |
| P3 | 11 | Paris à plus long terme |
