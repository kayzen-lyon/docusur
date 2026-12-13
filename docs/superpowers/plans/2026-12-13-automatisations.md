# Automatisations — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** une page `/automatisations` pour créer, enregistrer, partager et lancer des recettes d'outils DocuSûr enchaînés, entièrement dans le navigateur.

**Architecture :** un module pur `src/lib/automations/` (catalogue des outils automatisables, validation, stockage, plafonds, moteur d'exécution) testé unitairement, puis une page React qui le réutilise avec les composants existants (`ToolOptions`, `FileUploadZone`, `ProcessingView`). Les traitements restent ceux du registre `processors`.

**Tech Stack :** React 18, TypeScript, Vite 7, Vitest (jsdom), Playwright, JSZip (déjà présent).

**Spec :** `docs/superpowers/specs/2026-12-13-automatisations-design.md` — à lire avant toute tâche.

## Global Constraints

- Aucun appel réseau pendant la création ou l'exécution d'une recette.
- Jamais de valeur sensible écrite dans `localStorage` ni dans un fichier exporté. Est sensible : toute option `password` ou `signature`, et toute option portant `sensitive: true`.
- Clé de stockage : `docusur:automatisations` ; format versionné `version: 1`.
- Extension des fichiers exportés : `.docusur.json`.
- Offre gratuite : 1 recette enregistrée, 3 fichiers par lancement. Premium ou offre désactivée (`VITE_PREMIUM_ENABLED` absent) : pas de plafond de recettes, plafonds techniques existants pour les fichiers. Tous les chiffres vivent dans `src/lib/premium/plans.ts`.
- Outils exclus : `noInput`, `editeur-pdf`, `scanner-camera`, tout outil ayant une option `signature` (`signature-manuscrite`), `filigrane-image`.
- Textes de l'interface en français, ton et vocabulaire des pages existantes ; aucune mention « IA ».
- Les pages d'outil et `option-persistence.ts` ne changent pas de comportement.
- Base de tests au départ : 22 fichiers, 446 tests verts (`npx vitest run`). Ils doivent le rester.

## Review Focus

1. **Stockage corrompu ou d'une autre version** (`localStorage` illisible, `version: 2`) : la page s'affiche avec une liste vide et un avertissement, sans planter ni écraser les données. → test dans la tâche 3.
2. **Import d'un fichier contenant des valeurs sensibles** (fichier modifié à la main) : elles sont retirées à l'import, jamais enregistrées. → test dans la tâche 3.
3. **Une étape qui ne produit aucun fichier** (par exemple « retirer les pages vides » sur un PDF tout blanc) : erreur nommant l'étape, pas de résultat vide présenté comme un succès. → test dans la tâche 5.
4. **Noms de fichiers en double après éclatement** (`diviser` puis `compresser` donne plusieurs `compressé.pdf`) : chaque fichier reste téléchargeable, le ZIP n'écrase rien. → test dans la tâche 5 (noms rendus uniques par le moteur).
5. **Annulation au milieu d'un lot** : aucun fichier proposé, ni du fichier en cours ni des précédents. → test dans la tâche 5.

---

### Task 1 : déclarer les sorties et les options sensibles des outils

**Files :**
- Modify : `src/lib/pdf/types.ts`, `src/lib/pdf/tool-config.ts`
- Create : `src/lib/automations/catalog.ts`
- Test : `src/lib/automations/catalog.test.ts`

**Interfaces :**
- Produces :
  - `ToolOption.sensitive?: boolean`
  - `ToolConfig.produces?: string | ((options: Record<string, string | number>) => string)` — une extension avec le point, ex. `'.pdf'`.
  - `isSensitiveOption(option: ToolOption): boolean`
  - `isAutomatable(toolId: string): boolean`
  - `outputExtension(toolId: string, options: OptionValues): string | null` — `null` si l'outil n'a pas de `produces`.
  - `startingExtensions(): string[]` — extensions acceptées par au moins un outil automatisable, triées, `.pdf` en premier.
  - `toolsAccepting(extension: string): Tool[]` — outils automatisables dont `accept` contient l'extension, dans l'ordre de `src/constants/tools.ts`.
  - `OptionValues` est le type existant de `src/lib/ux/option-persistence.ts`.

- [ ] **Step 1 : écrire les tests qui échouent** (`catalog.test.ts`)
  - `isSensitiveOption` vrai pour `{type:'password'}`, `{type:'signature'}`, `{type:'text', sensitive:true}` ; faux pour `{type:'text'}`.
  - les options `searchText` (censurer), `name` (signer), `text` de `qr-code`, `expected` (empreinte) sont sensibles ; `text` de `filigrane`, `header` et `footer` de `entete-pied`, `pages` de `extraire-pages` ne le sont pas.
  - `isAutomatable` faux pour `editeur-pdf`, `scanner-camera`, `signature-manuscrite`, `filigrane-image`, `qr-code`, `pdf-test` ; vrai pour `compresser`, `fusionner`, `proteger`.
  - chaque outil automatisable a un `produces`, sauf ceux dont la sortie n'est pas un fichier réutilisable (le test liste explicitement ces exceptions ; au minimum `empreinte`, `infos-pdf`, `analyse-structure`).
  - `outputExtension('pdf-jpg', {format:'png'})` vaut `'.png'`, `outputExtension('compresser', {})` vaut `'.pdf'`.
  - `startingExtensions()[0]` vaut `'.pdf'` ; `toolsAccepting('.pdf')` contient `compresser` et pas `jpg-pdf`.

- [ ] **Step 2 : lancer `npx vitest run src/lib/automations/catalog.test.ts`** — attendu : échec (module absent).

- [ ] **Step 3 : implémenter**
  - Ajouter les deux champs aux types.
  - Dans `tool-config.ts`, renseigner `produces` pour chaque outil à partir de ce que produit réellement son traitement (lire `processors.ts`, `engine-processors.ts`, `new-tools*.ts`), en fonction des options quand le format en dépend.
  - Passer en revue **chaque** option `type: 'text'` des 75 outils et poser `sensitive: true` sur toute saisie pouvant contenir une donnée personnelle ou un secret (en cas de doute : sensible). Les métadonnées `author`, `title`, `subject`, `keywords` sont sensibles.
  - `catalog.ts` réutilise `acceptedExtensions` / `isAcceptedName` de `src/lib/ux/file-intake.ts` (les exporter si besoin) et `tools` / `toolConfigs`.

- [ ] **Step 4 : relancer le test ciblé puis `npx vitest run`** — attendu : tout vert (446 + nouveaux).

- [ ] **Step 5 : commit** — `git commit -m "feat(automatisations): sorties et options sensibles des outils"` (fichiers de la tâche uniquement).

### Task 2 : modèle de recette et validation

**Files :**
- Create : `src/lib/automations/types.ts`, `src/lib/automations/recipe.ts`
- Test : `src/lib/automations/recipe.test.ts`

**Interfaces :**
- Consumes : tâche 1.
- Produces :
  ```ts
  // types.ts
  export interface RecipeStep { toolId: string; options: OptionValues }
  export interface Recipe {
    id: string;            // crypto.randomUUID()
    name: string;
    input: string;         // extension de départ, ex. '.pdf'
    steps: RecipeStep[];
    createdAt: number;     // ms epoch
    lastUsedAt: number;    // ms epoch, = createdAt à la création
  }
  export type RunMode = 'separate' | 'together';
  export type Secrets = Record<number, OptionValues>; // index d'étape → valeurs sensibles
  export interface RecipeIssue { stepIndex: number; message: string }
  ```
  - `createRecipe(name: string, input: string, now?: number): Recipe`
  - `stepInputExtension(recipe: Recipe, stepIndex: number): string | null` — extension entrant dans l'étape (`input` pour 0, sinon sortie de l'étape précédente ; `null` si inconnue).
  - `stepCandidates(recipe: Recipe, stepIndex: number): Tool[]` — `toolsAccepting(stepInputExtension(...))`, vide si `null`.
  - `validateRecipe(recipe: Recipe): RecipeIssue[]` — vide si la recette est lançable.
  - `storableOptions(toolId: string, options: OptionValues): OptionValues` — retire les options sensibles et les clés inconnues de l'outil.
  - `sensitiveFields(recipe: Recipe): { stepIndex: number; option: ToolOption }[]` — dans l'ordre des étapes, en ne gardant que les options visibles (`isOptionVisible`).

- [ ] **Step 1 : écrire les tests qui échouent** (`recipe.test.ts`)
  - recette sans étape → un problème `stepIndex: -1`, message « Ajoutez au moins une étape. »
  - `pdf → compresser → pdf-jpg` valide ; `pdf → pdf-jpg → compresser` donne un problème à l'index 1 (format `.jpg` refusé par compresser).
  - étape d'un outil non automatisable ou inconnu → problème à son index.
  - étape suivant un outil sans `produces` → problème à l'index de cette étape.
  - option requise non sensible manquante (ex. `pages` vide pour `extraire-pages`) → problème ; option requise **sensible** manquante (mot de passe de `proteger`) → **pas** de problème.
  - changer `format` de `pdf-jpg` de `jpg` à `png` modifie `stepInputExtension(recipe, 2)`.
  - `storableOptions('proteger', {password:'x', ...neutres})` ne contient pas `password`.
  - `sensitiveFields` sur `censurer → proteger` renvoie `searchText` (0) puis `password` (1).

- [ ] **Step 2 : lancer le test** — attendu : échec.
- [ ] **Step 3 : implémenter `recipe.ts`.**
- [ ] **Step 4 : relancer le test ciblé puis la suite** — attendu : vert.
- [ ] **Step 5 : commit** — `feat(automatisations): modèle et validation des recettes`.

### Task 3 : stockage, export et import

**Files :**
- Create : `src/lib/automations/storage.ts`
- Test : `src/lib/automations/storage.test.ts`

**Interfaces :**
- Consumes : tâche 2.
- Produces :
  - `STORAGE_KEY = 'docusur:automatisations'`, `FORMAT_VERSION = 1`
  - `loadRecipes(): { recipes: Recipe[]; warning: string | null }`
  - `saveRecipes(recipes: Recipe[]): void` — passe chaque étape par `storableOptions` avant écriture.
  - `exportRecipe(recipe: Recipe): { blob: Blob; filename: string }` — nom `<nom-en-minuscules-sans-accents-tirets>.docusur.json`.
  - `parseRecipeFile(text: string, now?: number): { recipe: Recipe } | { error: string }` — nouvel `id`, `createdAt = now`, `lastUsedAt = 0` (jamais utilisée : en offre gratuite, une recette importée arrive verrouillée si une autre existe déjà, comme le veut la spec).
  - Format JSON (stockage et export) : `{ "version": 1, "recipes": Recipe[] }` ; un export contient une seule recette.

- [ ] **Step 1 : écrire les tests qui échouent**
  - aller-retour `saveRecipes` / `loadRecipes` conserve nom, étapes et options neutres, et retire `password`.
  - `localStorage` contenant `"{pas du json"` → `recipes: []`, `warning` non nul, et la valeur stockée n'est pas écrasée par le chargement.
  - `version: 2` → `recipes: []`, `warning` « créées avec une version plus récente ».
  - `parseRecipeFile` d'un export modifié contenant `"password": "secret"` → la recette importée ne contient pas `password` (Review Focus 2).
  - `parseRecipeFile` d'un outil inconnu → `{ error }` nommant l'identifiant ; d'un texte non JSON → `{ error }`.
  - `exportRecipe` d'une recette « Préparer pour envoi » → `filename` `preparer-pour-envoi.docusur.json`.

- [ ] **Step 2 : lancer le test** — attendu : échec.
- [ ] **Step 3 : implémenter `storage.ts`.** L'import passe par `validateRecipe` mais n'échoue que pour un outil inconnu ou un JSON invalide ; une recette importée incomplète reste importable et s'affiche avec ses problèmes.
- [ ] **Step 4 : relancer** — attendu : vert.
- [ ] **Step 5 : commit** — `feat(automatisations): stockage local, export et import`.

### Task 4 : plafonds de l'offre

**Files :**
- Modify : `src/lib/premium/plans.ts`, `src/lib/premium/limits.ts`
- Create : `src/lib/automations/limits.ts`
- Test : `src/lib/automations/limits.test.ts`

**Interfaces :**
- Consumes : tâche 2 ; `PlanState`, `PlanBlock`, `planBlockFor`, `isFreePlan` existants.
- Produces :
  - `plans.ts` : `AUTOMATION_LIMITS: Record<PlanId, { maxRecipes: number; maxFilesPerRun: number }>` = free `{ maxRecipes: 1, maxFilesPerRun: 3 }`, premium `{ maxRecipes: Infinity, maxFilesPerRun: TECHNICAL_LIMITS.maxFilesPerTask }`.
  - `limits.ts` (premium) : `PlanBlockKind` gagne `'automation-locked'` et `'automation-limit'`.
  - `automations/limits.ts` :
    - `lockedRecipeIds(recipes: Recipe[], state: PlanState): Set<string>` — vide hors offre gratuite ; sinon toutes sauf la plus récemment utilisée (égalité départagée par `createdAt` le plus récent).
    - `canCreateRecipe(recipes: Recipe[], state: PlanState): PlanBlock | null`
    - `recipeRunBlock(recipe: Recipe, files: {name:string;size:number}[], state: PlanState, locked: Set<string>): PlanBlock | null` — ordre : verrouillée ; plus de `maxFilesPerRun` fichiers ; puis `planBlockFor(step.toolId, files, state, toolName)` pour chaque étape (couvre l'OCR et les tailles).

- [ ] **Step 1 : écrire les tests qui échouent**
  - offre désactivée (`enabled:false`) : 5 recettes, aucune verrouillée, création permise, 10 fichiers acceptés.
  - gratuit avec 3 recettes : seule la plus récemment utilisée est déverrouillée ; `canCreateRecipe` renvoie un blocage `automation-limit`.
  - gratuit : une recette utilisée (`lastUsedAt > 0`) plus une recette importée (`lastUsedAt = 0`) → l'importée est verrouillée ; une recette importée seule → déverrouillée.
  - gratuit : 4 fichiers → blocage `file-count` mentionnant « 3 fichiers » ; recette contenant `ocr` → blocage `premium-tool`.
  - premium : aucune verrouillée, 4 fichiers acceptés.
- [ ] **Step 2 : lancer** — attendu : échec.
- [ ] **Step 3 : implémenter.** Messages dans le ton de `limits.ts` : verrouillée → « Avec l'offre gratuite, seule votre automatisation la plus récemment utilisée peut être lancée ou modifiée. Les autres restent disponibles à l'export. » ; limite → « L'offre gratuite permet d'enregistrer 1 automatisation. Supprimez-la ou passez à Premium pour en enregistrer davantage. »
- [ ] **Step 4 : relancer la suite complète** (les tests premium existants doivent rester verts).
- [ ] **Step 5 : commit** — `feat(automatisations): plafonds de l'offre gratuite`.

### Task 5 : moteur d'exécution

**Files :**
- Create : `src/lib/automations/runner.ts`
- Test : `src/lib/automations/runner.test.ts`

**Interfaces :**
- Consumes : tâches 1–2, `processors`, `toolConfigs`, `ProcessorFn`, `ProcessedFile`.
- Produces :
  ```ts
  export interface RunProgress { fileIndex: number; fileCount: number; stepIndex: number; stepCount: number; percent: number; status: string }
  export interface StepFailure { stepIndex: number; toolId: string; message: string }
  export type FileOutcome =
    | { source: string; files: ProcessedFile[] }
    | { source: string; failure: StepFailure };
  export interface RunReport { outcomes: FileOutcome[]; cancelled: boolean }
  export async function runRecipe(
    recipe: Recipe, files: File[], mode: RunMode, secrets: Secrets,
    options: { onProgress?: (p: RunProgress) => void; signal?: AbortSignal; registry?: Record<string, ProcessorFn> },
  ): Promise<RunReport>
  ```
  - `registry` par défaut : `processors` ; les tests injectent de faux traitements.
  - `source` : nom du fichier d'origine en mode `separate`, `'lot'` en mode `together`.

- [ ] **Step 1 : écrire les tests qui échouent** (faux traitements dans `registry`)
  - mode `separate`, 2 fichiers, 2 étapes : 2 résultats ; les options passées à chaque étape sont les options neutres fusionnées avec `secrets[index]`.
  - éclatement : étape A (multi-sortie) rend 3 fichiers, étape B `multiple:false` est appelée 3 fois ; étape B `multiple:true` est appelée 1 fois avec les 3.
  - étape `multiple:true` avec `maxFiles: 2` recevant 3 fichiers → `failure` à cet index, message citant l'outil et le nombre attendu.
  - mode `separate`, le traitement échoue pour le 1er fichier seulement → 1er `failure`, 2e réussi.
  - une étape qui rend 0 fichier → `failure` « n'a produit aucun fichier » (Review Focus 3).
  - éclatement produisant trois `compressé.pdf` → noms finaux uniques via `uniqueNames` existant (Review Focus 4).
  - `signal` annulé pendant l'étape 1 du 2e fichier → `{ outcomes: [], cancelled: true }` (Review Focus 5).
  - `percent` croissant de 0 à 100.
- [ ] **Step 2 : lancer** — attendu : échec.
- [ ] **Step 3 : implémenter.** Entre deux étapes, `new File([blob], filename, { type: blob.type })`. Vérifier `signal.aborted` avant chaque appel de traitement. Exporter `uniqueNames` depuis son module actuel s'il ne l'est pas.
- [ ] **Step 4 : relancer** — attendu : vert.
- [ ] **Step 5 : commit** — `feat(automatisations): moteur d'exécution des recettes`.

### Task 6 : page, liste, modèles et navigation

**Files :**
- Create : `src/lib/automations/templates.ts`, `src/hooks/use-recipes.ts`, `src/pages/AutomationsPage.tsx`, `src/components/docusur/automations/RecipeList.tsx`
- Modify : `src/App.tsx` (route `automatisations`), `src/components/docusur/Header.tsx` (`NAV_LINKS` et `MOBILE_LINKS`, entrée « Automatisations » avant « Tarifs »), `src/lib/seo/routes.ts` (page `/automatisations` : titre, description, sitemap)
- Test : `src/lib/automations/templates.test.ts`, `src/pages/AutomationsPage.test.tsx`

**Interfaces :**
- Consumes : tâches 2–4, `usePremium()`.
- Produces :
  - `TEMPLATES: { id: string; name: string; description: string; recipe: Omit<Recipe, 'id' | 'createdAt' | 'lastUsedAt'> }[]` — les trois modèles de la spec, avec leurs étapes exactes.
  - `useRecipes(): { recipes: Recipe[]; warning: string | null; save(r: Recipe): void; remove(id: string): void; markUsed(id: string): void; importText(text: string): string | null /* message d'erreur */ }` — synchronisé entre onglets via l'événement `storage`.
  - État de page : `view: { kind: 'list' } | { kind: 'edit'; recipe: Recipe } | { kind: 'run'; recipe: Recipe }`.

- [ ] **Step 1 : tests qui échouent**
  - chaque modèle passe `validateRecipe` sans problème.
  - rendu de la page sans recette : titre « Automatisations », les 3 modèles, bouton « Nouvelle automatisation ».
  - avec 2 recettes en offre gratuite (store premium simulé) : l'une affiche « Réservé à Premium » et son bouton « Lancer » est désactivé ; « Exporter » reste actif.
  - stockage corrompu : l'avertissement s'affiche.
- [ ] **Step 2 : lancer** — attendu : échec.
- [ ] **Step 3 : implémenter** la liste (nom, pastilles d'étapes, Lancer, menu Modifier / Dupliquer / Exporter / Supprimer avec confirmation `alert-dialog`), Importer (`<input type="file" accept=".json">`), section Modèles (« Utiliser » ouvre le lanceur sans enregistrer ; « Copier dans mes automatisations » enregistre si `canCreateRecipe`).
- [ ] **Step 4 : relancer la suite + `npm run lint`** — attendu : vert, aucune nouvelle erreur.
- [ ] **Step 5 : commit** — `feat(automatisations): page et liste des automatisations`.

### Task 7 : éditeur de recette

**Files :**
- Create : `src/components/docusur/automations/RecipeEditor.tsx`
- Test : `src/components/docusur/automations/RecipeEditor.test.tsx`

**Interfaces :**
- Consumes : tâches 1–2, `ToolOptions` (`{ options, values, onChange }`).
- Produces : `<RecipeEditor recipe={Recipe} onSave={(r: Recipe) => void} onCancel={() => void} />`

- [ ] **Step 1 : tests qui échouent**
  - « Ajouter une étape » après `compresser` ne propose pas `jpg-pdf`.
  - l'étape `proteger` affiche « Demandé au lancement » et aucun champ mot de passe.
  - passer une étape `pdf-jpg` avant `compresser` (bouton « Monter ») affiche l'erreur de l'étape et désactive « Enregistrer ».
  - changer l'option `format` de `pdf-jpg` revalide les étapes suivantes.
  - « Enregistrer » appelle `onSave` avec des options passées par `storableOptions`.
- [ ] **Step 2 : lancer** — attendu : échec.
- [ ] **Step 3 : implémenter.** Liste ordonnée ; boutons « Monter », « Descendre », « Retirer » par étape (pas de glisser-déposer), libellés accessibles nommant l'étape ; sélecteur d'étape en `command` (palette existante `cmdk`) filtré par `stepCandidates` ; `ToolOptions` reçoit les options de l'outil **sans** les options sensibles ; erreurs de `validateRecipe` sous l'étape concernée (`role="alert"`). Choix du type de départ via `startingExtensions()` (verrouillé dès qu'une étape existe).
- [ ] **Step 4 : relancer + lint** — attendu : vert.
- [ ] **Step 5 : commit** — `feat(automatisations): éditeur de recette`.

### Task 8 : lanceur et résultats

**Files :**
- Create : `src/components/docusur/automations/RecipeRunner.tsx`
- Test : `src/components/docusur/automations/RecipeRunner.test.tsx`

**Interfaces :**
- Consumes : tâches 2, 4, 5 ; `FileUploadZone`, `ToolOptions`, `ProcessingView` (`progress`, `status`, `result`, `error`, `onReset`, `onCancel`, `inputFiles`).
- Produces : `<RecipeRunner recipe={Recipe} locked={boolean} onDone={(id: string) => void} onBack={() => void} />` — `onDone` sert à `markUsed`.

- [ ] **Step 1 : tests qui échouent** (moteur simulé)
  - le choix « Chaque fichier séparément / Tous les fichiers ensemble » n'apparaît que si la 1re étape a `multiple: true` ; sinon le mode est `separate`.
  - les champs sensibles de toutes les étapes sont regroupés, intitulés « Étape N · <outil> · <libellé> », et « Lancer » reste désactivé tant qu'un champ sensible requis est vide.
  - un blocage de `recipeRunBlock` s'affiche et désactive « Lancer ».
  - rapport avec un échec : `ProcessingView` reçoit les fichiers réussis et un message « 1 fichier sur 2 n'a pas pu être traité : « b.pdf », étape 2 (Compresser PDF) : … ».
  - après une exécution réussie, `onDone(recipe.id)` est appelé.
- [ ] **Step 2 : lancer** — attendu : échec.
- [ ] **Step 3 : implémenter.** Les valeurs sensibles vivent seulement dans l'état du composant et sont effacées après l'exécution et au démontage. Annuler = `AbortController.abort()`.
- [ ] **Step 4 : relancer + lint** — attendu : vert.
- [ ] **Step 5 : commit** — `feat(automatisations): lanceur et résultats`.

### Task 9 : parcours de bout en bout et vérification finale

**Files :**
- Create : `e2e/automations.spec.ts` (sur le modèle de `e2e/tool-run.spec.ts` et `e2e/helpers.ts`)

- [ ] **Step 1 : écrire le parcours** : ouvrir `/automatisations`, créer « Test » (`.pdf` → `compresser` → `proteger`), enregistrer, recharger la page (la recette est toujours là), lancer sur un PDF d'essai avec un mot de passe, télécharger ; vérifier qu'aucune requête réseau hors origine n'a eu lieu pendant l'exécution, et que `localStorage['docusur:automatisations']` ne contient pas le mot de passe.
- [ ] **Step 2 : lancer `npx playwright test e2e/automations.spec.ts`** — attendu : vert.
- [ ] **Step 3 : vérifications globales** : `npx vitest run`, `npm run lint`, `npm run build` — attendu : tout vert, build sans erreur.
- [ ] **Step 4 : contrôle visuel** dans le navigateur (`npm run dev`, port 8080) : liste, éditeur, lanceur, en clair et en sombre, en largeur mobile.
- [ ] **Step 5 : commit** — `test(automatisations): parcours de bout en bout`.
