# Automatisations — conception

Date : 13 décembre 2026 · Branche : `feat/automatisations`

## Intention

Permettre d'enregistrer un enchaînement d'outils DocuSûr (une « automatisation »,
par exemple « compresser → purger les métadonnées → protéger ») et de le rejouer
en un clic sur de nouveaux fichiers, sans que rien ne quitte le navigateur.
Inspiré du « Pipeline » de Stirling-PDF, mais 100 % local.

**Pourquoi :** les professionnels répètent les mêmes traitements. C'est aussi
la première fonction qui donne une vraie raison de prendre Premium, au-delà de
l'OCR et des plafonds de taille.

## Objectifs

- Créer, modifier, renommer, supprimer et lancer des automatisations.
- Ne proposer à chaque étape que les outils compatibles avec la sortie de l'étape précédente.
- Lancer une automatisation sur un lot de fichiers, soit fichier par fichier, soit sur le lot entier.
- Proposer quelques modèles prêts à l'emploi.
- Exporter et importer une automatisation dans un fichier, pour la partager.
- Ouvert à tous, avec des limites dans l'offre gratuite.

## Hors périmètre

- Déclenchement automatique (dossier surveillé, planification) : impossible sans serveur ni accès au disque.
- Embranchements ou conditions (« si le fichier dépasse 5 Mo… ») : la recette est une simple liste d'étapes.
- Synchronisation des recettes entre appareils : pas de compte ni de serveur. L'export/import suffit.
- Outils interactifs dans une recette : l'éditeur PDF visuel, le scanner caméra et la signature manuscrite.

## Ce qui serait un échec, même si ça « marche »

- Un mot de passe, des termes à censurer ou un nom de signataire écrits sur le
  disque (localStorage, IndexedDB, fichier exporté). Cela violerait la règle de
  confidentialité du site (`src/lib/ux/option-persistence.ts`).
- Un fichier rendu à moitié traité sans le dire : si une étape échoue, l'utilisateur doit le savoir.
- Un appel réseau pendant l'exécution.
- Une interface figée pendant de longs traitements, sans progression visible.

## Contraintes tirées du code existant

- Tous les traitements ont la même signature : `ProcessorFn(files, onProgress, options) → { files: [{ blob, filename }] }`
  (`src/lib/pdf/types.ts`, registre `processors` dans `src/lib/pdf/processors.ts`). La sortie d'une étape
  devient l'entrée de la suivante, après conversion de chaque `blob` en `File` portant son `filename`.
- `compatibleTools()` (`src/lib/ux/file-intake.ts`) décide déjà, à partir des noms de fichiers, quels outils
  acceptent un résultat. Il sert aujourd'hui à « Continuer avec un autre outil ».
- La configuration de chaque outil (`src/lib/pdf/tool-config.ts`) donne les formats acceptés, le nombre de fichiers
  (`multiple`, `minFiles`, `maxFiles`), les options et `noInput`. **Elle ne dit pas ce que l'outil produit.**
- Réglages « neutres » mémorisables : `select`, `number`, `range`, `checkbox`, `color`. Réglages sensibles,
  jamais écrits : `text`, `password`, `signature` (`isPersistableOption`).
- Offres : `src/lib/premium/plans.ts` (source unique des chiffres) et `limits.ts` (messages de blocage).
  Si `VITE_PREMIUM_ENABLED` est absent, aucun plafond gratuit ne s'applique. Seul l'OCR est réservé à Premium.
- JSZip est déjà une dépendance, pour livrer plusieurs fichiers dans un ZIP.

## Approches envisagées

1. **Recettes enregistrées sur une page dédiée** (retenue). Une page `/automatisations` avec un éditeur d'étapes et un
   lanceur. Elle réutilise les traitements, les options et la compatibilité existants, et ajoute seulement la déclaration
   des formats de sortie. C'est la plus lisible pour l'utilisateur et la plus simple à tester.
2. **Enregistrer en faisant.** On utilise les outils normalement, puis « Enregistrer cet enchaînement » à la fin d'une
   série de « Continuer avec… ». Plus magique, mais fragile : l'historique se perd au rechargement, et on ne peut ni
   modifier une étape ni préparer une recette sans fichier.
3. **Éditeur visuel en nœuds**, comme Stirling. Puissant, mais lourd à construire, peu accessible au clavier et au
   lecteur d'écran, et inutile tant que les recettes restent linéaires.

Choix validé : l'approche 1, ouverte à tous avec des limites en gratuit.

## Conception

### Ce que voit l'utilisateur

- **Navigation :** une entrée « Automatisations » dans l'en-tête, vers `/automatisations`.
- **Liste :** les recettes enregistrées (nom, étapes résumées en pastilles, bouton « Lancer », menu modifier /
  dupliquer / exporter / supprimer), un bouton « Nouvelle automatisation », un bouton « Importer », et une section
  « Modèles » proposant 3 recettes prêtes à copier.
- **Éditeur :** un nom, le type de fichier de départ (PDF, image, Word…), puis une liste verticale d'étapes.
  « Ajouter une étape » ouvre un sélecteur limité aux outils compatibles. Chaque étape montre le formulaire d'options
  habituel (`ToolOptions`). Les champs sensibles affichent « Demandé au lancement » au lieu d'un champ de saisie.
  On peut supprimer et réordonner les étapes, au clavier comme à la souris. Si un réordonnancement rend une étape
  incompatible, elle est signalée en erreur et l'enregistrement est bloqué.
- **Lanceur :** zone de dépôt, choix « Chaque fichier séparément » / « Tous les fichiers ensemble » (proposé seulement
  si la première étape accepte plusieurs fichiers), puis un formulaire regroupant les valeurs sensibles de toutes les
  étapes. Pendant l'exécution : l'étape en cours, la progression et un bouton « Annuler ». À la fin : les fichiers
  produits, téléchargeables un par un ou en ZIP, et « Continuer avec un autre outil » comme ailleurs.

### Règles

- **Formats de sortie :** chaque outil déclare ce qu'il produit (nouveau champ `produces` dans `ToolConfig`).
  Comme le format dépend parfois d'un réglage (`pdf-jpg` donne `.jpg` ou `.png`), `produces` est une fonction des
  options qui renvoie une extension, par exemple `(o) => o.format === 'png' ? '.png' : '.jpg'`, ou une simple
  chaîne quand le format est fixe. L'éditeur revérifie les étapes suivantes chaque fois qu'une étape est ajoutée,
  déplacée ou que l'un de ses réglages change. Un outil sans `produces` ne peut être que la dernière étape.
  *(Choix du concepteur.)*
- **Outils exclus :** `noInput`, les outils interactifs (`editeur-pdf`, `scanner-camera`), ceux qui ont une option
  `signature` (`signature-manuscrite`) et ceux qui attendent deux fichiers de types différents (`filigrane-image`).
  *(Choix du concepteur pour ce dernier cas : pas de fichier supplémentaire par étape dans la première version.)*
- **Nombre de fichiers :** en mode « séparément », chaque fichier parcourt la recette seul. En mode « ensemble », le lot
  entier entre dans la première étape. **Éclatement automatique :** si une étape produit plusieurs fichiers et que
  l'étape suivante n'en accepte qu'un (`multiple: false`), l'étape suivante est appliquée à chacun d'eux, et ainsi de
  suite (par exemple `diviser → compresser` compresse chaque morceau). Si une étape accepte plusieurs fichiers, elle
  reçoit tous ceux de l'étape précédente. L'exécution ne s'arrête que si une étape multi-fichiers en reçoit plus que
  son `maxFiles` ou moins que son `minFiles` (par exemple `comparer` ou `entrelacer`, qui en veulent exactement 2) ;
  le message le dit clairement. *(Choix du concepteur.)*
- **Erreurs :** la première erreur arrête le fichier en cours. Le message nomme l'étape et l'outil. En mode
  « séparément », les autres fichiers continuent, et le bilan final indique lesquels ont échoué. Aucun fichier
  partiellement traité n'est proposé.
- **Réglages sensibles, champ par champ** *(décision de l'éditeur du site)* : un nouveau marqueur `sensitive: true`
  sur `ToolOption` désigne ce qui n'est jamais écrit dans une recette ni dans un export, et donc toujours demandé au
  lancement : les champs `password` et `signature` (toujours sensibles, quel que soit le marqueur), les termes à
  censurer, le nom du signataire, le contenu d'un QR code, et tout autre texte libre susceptible de contenir une donnée
  personnelle. Les textes non secrets (texte du filigrane, en-tête et pied de page, plages de pages comme « 2-5 »,
  texte du tampon) sont enregistrés dans la recette. Le constructeur passe en revue chaque option `text` des 75 outils
  et marque celles qui sont sensibles ; en cas de doute, il la marque sensible. La mémorisation des réglages sur les
  pages d'outil (`option-persistence.ts`) ne change pas.
- **Stockage :** les recettes sont dans `localStorage` (clé `docusur:automatisations`), avec seulement les réglages
  neutres. Le format est versionné (`version: 1`) pour pouvoir le faire évoluer.
- **Export / import :** un fichier `.docusur.json` contenant la même chose que le stockage, donc jamais de valeur
  sensible. À l'import, les identifiants d'outil inconnus et les options invalides sont rejetés avec un message.
- **Offres** (chiffres à ajouter dans `plans.ts`) :
  - Gratuit : 1 recette enregistrée, 3 fichiers par lancement. Les modèles restent utilisables sans être enregistrés.
  - Recettes en trop *(décision de l'éditeur du site)* : quand un abonnement Premium s'arrête, rien n'est supprimé.
    Toutes les recettes restent visibles, exportables et supprimables, mais seule la plus récemment utilisée peut être
    lancée ou modifiée ; les autres affichent « Réservé à Premium ». Un utilisateur gratuit peut importer une recette ;
    si elle dépasse sa limite, elle arrive dans cet état verrouillé. La règle s'applique donc à l'affichage, au
    lancement, à la modification et à l'import, pas seulement à la création. Chaque recette garde sa date de dernière
    utilisation pour cela.
  - Premium, ou offre désactivée : pas de plafond de recettes. Les plafonds techniques s'appliquent comme ailleurs.
  - Une recette qui contient l'OCR peut être créée par tout le monde, mais son lancement est bloqué en gratuit,
    avec le même message que l'outil OCR.
  - Les plafonds de taille par fichier et par lot de l'offre en cours s'appliquent aux fichiers déposés.
- **Confidentialité :** aucun appel réseau. Les fichiers intermédiaires ne vivent qu'en mémoire et sont libérés à la fin.

### Modèles proposés

- « Préparer pour envoi » : compresser → purger les métadonnées → protéger.
- « Dossier numéroté » : fusionner → numéros de pages → filigrane.
- « Anonymiser un document » : masquer les données personnelles → purger les métadonnées.

## Laissé au constructeur

- Le découpage en modules (par exemple `src/lib/automations/` pour le modèle, la validation et l'exécution, plus des
  composants dans `src/components/docusur/automations/`).
- La valeur de `produces` pour chacun des 75 outils, à relever dans leur traitement.
- L'aspect exact, dans la charte existante (composants `ui`, catégories de couleurs).
- Les tests : moteur d'exécution, validation des recettes et import en tests unitaires ; un parcours de bout en bout
  « créer une recette, la lancer, télécharger ».
- Les mentions SEO et l'entrée dans le sitemap de la nouvelle page.
