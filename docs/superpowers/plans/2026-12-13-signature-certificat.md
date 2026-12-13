# Signature par certificat — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ajouter l'outil « Signature par certificat » (id `signer-certificat`), qui signe un PDF avec un .p12/.pfx ou un certificat de test auto-signé, dans le navigateur.

**Architecture:** un module chargé à la demande, `src/lib/pdf/certificate-sign.ts`, pose le gabarit de signature avec pdf-lib (`@signpdf/placeholder-pdf-lib`) puis signe avec `@signpdf/signpdf` + `@signpdf/signer-p12` (node-forge). Le polyfill `buffer` est installé sur `globalThis` dans ce module seulement. L'outil est branché comme les autres (liste, configuration, registre des processeurs).

**Tech Stack:** React 18, TypeScript, Vite 7, pdf-lib, node-forge 1.4.4, @signpdf 4.1.0, buffer 6.0.3, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-signature-certificat-design.md`

## Global Constraints

- Tout dans le navigateur ; le code de signature n'est jamais dans le chargement initial (entrée ≤ 62 ko, JS initial ≤ 195 ko : `npm run check:bundle`).
- Mot de passe : option `password` ; nom, motif, lieu, contact : `sensitive: true`.
- Signature `adbe.pkcs7.detached`, SHA-256. Fichier produit : `outputName(pdf, 'signé')`.
- Messages d'erreur en français, actionnables.
- Outil exclu des automatisations (`EXCLUDED` de `src/lib/automations/catalog.ts`).
- Licences ajoutées à `OPEN_SOURCE_LIBS` : `@signpdf` (MIT), `node-forge` (BSD-3-Clause).

## Review Focus

- Mauvais mot de passe ou fichier .p12 corrompu : message « Mot de passe du certificat incorrect, ou fichier de certificat illisible. », pas une trace technique.
- Certificat et PDF déposés dans n'importe quel ordre : l'outil les reconnaît à leur extension.
- PDF chiffré : renvoi vers « Déverrouiller PDF » (message partagé `ENCRYPTED_PDF_MESSAGE`).
- Page de signature visible au-delà de la dernière page : erreur « La page N n'existe pas… ».
- Nom avec accents (« Hélène Dupré ») dans le certificat auto-signé et le cadre visible.

---

### Task 1: module de signature

**Files:**
- Create: `src/lib/pdf/certificate-sign.ts`, `src/lib/pdf/certificate-sign.test.ts`
- Modify: `package.json`, `package-lock.json`

**Interfaces — Produces:**
- `createSelfSignedP12(commonName: string, passphrase: string): Promise<Uint8Array>`
- `signWithCertificate: ProcessorFn` — options : `certSource` ('fichier' | 'auto'), `password`, `commonName`, `reason`, `location`, `contact`, `visible` ('oui' | 'non'), `page` (nombre), `position` (valeurs de `CORNERS_AND_CENTER`).

- [ ] Tests (Vitest) : signe avec un certificat auto-signé et vérifie que l'empreinte SHA-256 des plages `/ByteRange` égale l'attribut `messageDigest` du PKCS#7 et que le CN est le nom donné (accents compris) ; signe avec un .p12 fourni + bon mot de passe ; mauvais mot de passe → message ci-dessus ; mode fichier sans certificat → « Ajoutez votre certificat (.p12 ou .pfx). » ; aucun PDF → « Ajoutez le PDF à signer. » ; signature visible page 3 d'un PDF de 2 pages → « n'existe pas » ; PDF qui porte déjà un champ /Sig → le message mentionne « ne sont plus valides ».
- [ ] Implémenter ; lancer `npx vitest run src/lib/pdf/certificate-sign.test.ts` → PASS.
- [ ] Commit.

### Task 2: branchement de l'outil

**Files:** `src/constants/tools.ts`, `src/lib/pdf/tool-config.ts`, `src/lib/pdf/processors.ts`, `src/lib/automations/catalog.ts`, `src/components/docusur/sections/engines.ts`, tests existants concernés.

- [ ] Ajouter l'outil (catégorie « Sécurité », icône `FileKey`), sa configuration (`accept: '.pdf,.p12,.pfx'`, `multiple: true`, `minFiles: 1`, `maxFiles: 2`, options ci-dessus avec `showIf`), le processeur chargé à la demande, l'exclusion des automatisations, les licences.
- [ ] `npx vitest run`, `npm run lint`, `npm run build && npm run check:bundle`, `npx playwright test` → tout vert.
- [ ] Commit.
