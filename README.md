<h1 align="center">DocuSûr</h1>

<p align="center"><b>Outils PDF, images et Office qui s'exécutent dans votre navigateur : fusionner, convertir, compresser, signer… sans compte et sans téléverser vos fichiers. Une alternative locale à iLovePDF et Smallpdf.</b></p>

<p align="center">
  <a href="https://docusur.kayzen-lyon.com"><img src="https://img.shields.io/badge/Site-docusur.kayzen--lyon.com-B7481F" alt="Site : docusur.kayzen-lyon.com"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licence-AGPL--3.0-1F3B61" alt="Licence : AGPL-3.0"></a>
  <a href="https://docusur.kayzen-lyon.com"><img src="https://img.shields.io/badge/Plateformes-Web%20%C2%B7%20Windows%20%C2%B7%20Android-0BBE6D" alt="Plateformes : Web, Windows, Android"></a>
</p>

<p align="center">
  <a href="https://docusur.kayzen-lyon.com"><img src="docs/captures/apercu-site.png" alt="Capture d'écran du site DocuSûr" width="860"></a>
</p>

Suite d'outils PDF qui travaille sur votre appareil, dans le navigateur ou dans les applications Windows et Android : les fichiers traités ne sont jamais téléversés.

- Site : https://docusur.kayzen-lyon.com
- Éditeur : KAYZEN — voir les mentions légales du site
- État du projet : `AUDIT-2026-11-13.md` · Suite prévue : `ROADMAP.md`

## Ce que fait l'application

87 outils répartis en six familles, chacune avec sa page : organiser (fusionner, diviser, réordonner, compresser, réparer), convertir (Word, Excel, PowerPoint, images, texte, Markdown, CSV, HTML), modifier (éditeur de PDF, factures et devis, formulaires, numérotation, filigrane, tampon), signer et protéger (signature, chiffrement AES-256, caviardage, anonymisation), scanner et images (numérisation, OCR, conversion d'images, QR code), analyser et extraire (comparaison, tableaux, images, pièces jointes). Les familles sont décrites dans `src/lib/seo/families.ts`.

Tout le traitement a lieu dans l'onglet, ou dans l'application installée. Le serveur ne sert que les fichiers du site.

## Pile technique

| Rôle | Outil |
|---|---|
| Interface | React 18, TypeScript, Vite 7, Tailwind CSS 3, react-router 6 |
| Manipulation PDF | pdf-lib, avec fontkit et DejaVu Sans pour le texte Unicode |
| Rendu et extraction | pdf.js |
| Caviardage, réparation, métadonnées | MuPDF (WebAssembly) |
| Chiffrement, compression sans perte | qpdf (WebAssembly) |
| OCR | Tesseract.js, moteur et langues auto-hébergés |
| Formats Office | mammoth, docx, SheetJS, pptxgenjs, JSZip |
| Application installable | vite-plugin-pwa |
| Application Windows | Tauri 2, moteur PDF en Rust |
| Application Android | Capacitor 9, scanner et navigation propres au téléphone |

Les licences des composants sont listées sur la page `/licences` du site.

## Applications

Les applications réutilisent les traitements du site, sans son habillage. Windows ouvre directement les outils ; Android a ses propres écrans, pensés pour le doigt.

| Application | Commande | Résultat |
|---|---|---|
| Windows (Tauri, Rust requis) | `npm run windows` | `src-tauri/target/release/bundle/nsis/` |
| Extensions Chrome et Firefox | `node extension/build.mjs` | `extension/release/docusur-chrome.zip`, `docusur-firefox.zip` |
| Android (Capacitor, JDK 21 et SDK Android requis) | `npm install --prefix mobile`, `npm run android`, puis `gradlew assembleRelease` dans `mobile/android` | APK non signé, à aligner avec `zipalign` puis à signer avec `mobile/signer.ps1` |

La clé de signature Android n'est pas dans le dépôt : sans elle, une nouvelle version ne
pourrait pas remplacer l'application déjà installée.

L'installateur Windows et l'APK Android sont publiés dans les [versions GitHub](https://github.com/kayzen-lyon/docusur/releases) ;
la page `/installer` du site pointe vers la dernière.

### Application Android

L'application s'ouvre sur un bouton : scanner un document. Le reste tient en cinq onglets (Accueil, Outils, Scanner, Documents, Réglages), placés sur le côté sur une tablette.

<p align="center">
  <img src="docs/captures/application-android.png" alt="Application Android : accueil avec le bouton Scanner, page scannée, texte reconnu, liste des outils" width="860">
</p>

- **Scanner** : la feuille est repérée dans l'image, redressée et nettoyée ; les coins se corrigent au doigt. Le résultat est un PDF d'une ou plusieurs pages.
- **Lire le texte** : une photo suffit pour obtenir un texte à copier, à partager ou à enregistrer en PDF cherchable. La lecture (français et anglais) se fait sur l'appareil.
- **Documents** : ce que l'application enregistre va dans `Documents/DocuSûr`, et se rouvre depuis l'onglet Documents.

La détection de la feuille est écrite dans ce dépôt (`src/lib/mobile/geometrie.ts`, `traitement.ts`) : les bibliothèques de Google prévues pour cela sont propriétaires, donc incompatibles avec la licence AGPL.

Ces écrans remplacent ceux du site quand `isNativeApp()` (`src/lib/native.ts`) est vrai. Pour les essayer sans téléphone, `e2e/mobile.spec.ts` les ouvre dans un navigateur avec une fausse caméra.

## Licence

DocuSûr est publié sous licence [GNU AGPL-3.0](LICENSE), celle de MuPDF qu'il intègre.
Toute version modifiée mise à disposition, y compris en ligne, doit l'être avec son code
source, sous la même licence. © KAYZEN EI.

## Démarrer

```bash
npm ci
```

```bash
npm run dev
```

Le serveur de développement écoute sur le port 8080.

| Commande | Effet |
|---|---|
| `npm run build` | Régénère le sitemap, puis construit dans `dist/` |
| `npm run preview` | Sert `dist/` avec les en-têtes de sécurité de production |
| `npm test` | Lance les tests unitaires (Vitest) |
| `npm run lint` | Lance ESLint |
| `npm run test:e2e` | Lance les parcours complets (Playwright), dont ceux de l'application Android |
| `npm run windows` | Construit l'installateur Windows |
| `npm run android` | Construit l'interface et la copie dans le projet Android |
| `node scripts/gen-brand.mjs` | Régénère logos, favicons, icônes et images de partage à partir de `brand/logo-source.jpeg` |
| `node scripts/gen-fixtures.mjs` | Fabrique des fichiers d'essai dans `dist/fixtures` |

## Organisation du code

```
src/
  constants/tools.ts        Liste des outils affichés (identifiant, nom, catégorie)
  lib/site.ts               Domaine canonique et identité de l'éditeur — source unique
  lib/pdf/
    tool-config.ts          Formats acceptés et options de chaque outil
    processors.ts           Registre des traitements et outils historiques
    new-tools*.ts           Outils ajoutés par vagues
    engine-processors.ts    Traitements adossés à MuPDF, qpdf et Tesseract
    shared.ts               Fonctions communes, testées dans shared.test.ts
  lib/mobile/               Scanner : détection de la feuille, redressement, texte, documents enregistrés
  components/docusur/       En-tête, pied de page, zone de dépôt, vues de traitement
    mobile/                 Écrans de l'application Android (accueil, scanner, documents, réglages)
  pages/                    Une page par route
  index.css                 Charte graphique KAYZEN : couleurs, typographie, boutons
src-tauri/                  Application Windows et son moteur en Rust
mobile/                     Projet Android (Capacitor) et script de signature
extension/                  Extensions Chrome et Firefox
e2e/                        Parcours complets (Playwright)
```

### Ajouter un outil

1. Le déclarer dans `src/constants/tools.ts`.
2. Décrire ses formats et ses options dans `src/lib/pdf/tool-config.ts`.
3. Écrire son traitement, de type `ProcessorFn`, et l'inscrire dans le registre de `processors.ts`.
4. Ajouter un test dans `src/lib/pdf/processors.test.ts`. Un test vérifie déjà que tout outil affiché a une configuration et un traitement.

Deux règles à respecter :

- Charger pdf-lib par `loadPdfLib()` de `shared.ts`, jamais par un import direct : c'est ce qui rend l'écriture de texte tolérante aux caractères que les polices standard ne connaissent pas.
- Pour un PDF créé à partir de texte, utiliser `embedTextFonts()` afin d'obtenir une police Unicode.

## Charte graphique

L'interface suit la charte de kayzen-lyon.com : navy `#1F3B61`, terracotta `#B7481F`, polices Outfit (titres, boutons) et Plus Jakarta Sans (texte) servies depuis `public/fonts`. Les jetons de couleur, l'échelle typographique et les classes `.btn`, `.eyebrow`, `.band-navy` et `.card-*` sont dans `src/index.css` ; les ombres et les rayons dans `tailwind.config.ts`.

## Sécurité et confidentialité

- `public/_headers` définit la politique de sécurité du contenu et l'interdiction d'encadrement par un site tiers, appliquées par Cloudflare. `vite preview` applique les mêmes en-têtes, pour tester en local ce qui sera en ligne.
- Aucune ressource n'est chargée depuis un autre domaine : polices, moteurs WebAssembly et données OCR sont servis par le site.
- Le navigateur conserve uniquement le thème, le cache de l'application et un historique des noms de fichiers traités, effacé au bout d'une heure.

Toute affirmation publiée sur le site doit pouvoir être vérifiée dans ce dépôt.

## Déploiement

Le site est servi par Cloudflare (Worker `docusur`, configuration dans `wrangler.jsonc`) ; IONOS gère le nom de domaine. Les données OCR (`public/tess`, `public/tessdata`, environ 60 Mo) ne sont pas versionnées : un déploiement doit donc partir d'un poste qui les possède.

```bash
npm run build
npx wrangler versions upload --preview-alias refonte
```

La première commande construit le site et le prérendu, la seconde publie une version de préversion. La mise en production se fait ensuite avec `npx wrangler versions deploy <identifiant>@100% -y`, après contrôle de la préversion.

---

<!-- kayzen-ecosysteme -->
## Écosystème KAYZEN

Ce projet fait partie des outils publiés par [KAYZEN](https://www.kayzen-lyon.com), agence web et studio produit à Lyon (Tarek Belhadj).
Autres outils : [Kleaner](https://kleaner.kayzen-lyon.com) (nettoyeur PC) · [KAYZEN Flux](https://flux.kayzen-lyon.com) (vidéos et musiques) · [DocuSûr](https://docusur.kayzen-lyon.com) (PDF locaux) · [Kreate](https://kreate.kayzen-lyon.com) (DESIGN.md) · [Konsent](https://konsent.kayzen-lyon.com) (audit RGPD) · [Kloud](https://kloud.kayzen-lyon.com) (Telegram en lecteur) · [Sillage](https://sillage.kayzen-lyon.com) (audience sans cookie) · [Nexus](https://nexus.kayzen-lyon.com) (SEO et IA) · [Sentinel](https://sentinel.kayzen-lyon.com) (pentest IA) · [Omnillink](https://omnillink.kayzen-lyon.com) (API de liens) · [Kosmos](https://kosmos.kayzen-lyon.com) (astronomie).

Un site, une application ou un outil sur mesure ? [Parlons-en](https://www.kayzen-lyon.com/contact) · contact@kayzen-lyon.fr
