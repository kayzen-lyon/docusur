# Application Windows en Tauri 2 et Rust — conception

Date : 25 décembre 2026. Statut : validée ; **étape 1 réalisée, publiée en version 1.1.0** ;
**étape 2 réalisée, version 1.2.0 prête, non publiée**.
Choix déjà validé par Tarek : Tauri + Rust, plutôt que Flutter + Rust.

## Intention

Remplacer l'application Windows actuelle (Electron, installateur de 152 Mo) par
une application plus légère, dont le moteur en Rust traite les gros fichiers et
les lots mieux qu'un navigateur, et qui s'intègre à Windows : clic droit,
« Ouvrir avec », dossiers surveillés.

## Objectifs

- Les 86 outils sont présents dès la première version publiée.
- Installateur visé : moins de 60 Mo, données OCR comprises. À mesurer à l'étape 1.
- Un PDF trop lourd pour le navigateur est traité sans charger toute l'interface.
- Tout fonctionne hors connexion. Aucun document ne quitte l'ordinateur.
- Une seule interface à maintenir pour le site et pour Windows.

## Hors périmètre

- macOS, Linux et mobile (l'application Android reste sous Capacitor).
- Nouveaux outils : cette refonte reprend l'existant.
- Assistant d'IA local, synchronisation, compte obligatoire.

## Approches étudiées

| Approche | Pour | Contre |
|---|---|---|
| **A. Tauri 2, interface React actuelle, moteur Rust progressif** (retenue) | Les 86 outils marchent dès le départ ; une seule interface ; Rust là où il apporte un gain | L'affichage dépend de WebView2, fourni par Windows |
| B. Flutter + Rust | Rendu identique partout, animations fluides | Interface et moteur à réécrire en entier ; deux interfaces à maintenir |
| C. Tauri avec tout le moteur réécrit d'un bloc | Pas de période mixte | Rien de livrable avant la fin ; risque de régression sur 86 outils |

## Architecture

```
desktop/                 ancienne enveloppe Electron, retirée à la fin de l'étape 1
src-tauri/
  crates/moteur/         bibliothèque Rust : aucune dépendance à Tauri, testable seule
  src/                   application : fenêtre, commandes, intégration Windows
src/lib/moteur/          côté interface : choisit Rust ou WebAssembly
```

**Le point de jonction.** Tous les outils passent déjà par la même fonction :
`processors[id](fichiers, progression, options)`. Une table
`moteurNatif` la complète : si l'application tourne sous Windows et qu'un outil
a une version Rust, elle est appelée ; sinon, la version WebAssembly actuelle
continue de fonctionner. Le site ne change pas.

**Les fichiers.** Pour un outil en Rust, l'interface transmet un chemin et non le
contenu : le document ne transite pas par la mémoire de l'interface. Le résultat
est écrit dans un dossier temporaire de l'application, puis enregistré là où
l'utilisateur le demande. L'original n'est jamais modifié. Le dossier temporaire
est vidé à la fermeture et au démarrage suivant.

**Les traitements.** Chacun s'exécute hors du fil de l'interface, envoie sa
progression et peut être annulé réellement, ce que la version web ne permet pas.

**Les erreurs.** Le moteur renvoie un code et un message en français. Un fichier
abîmé ou protégé par mot de passe donne une explication, jamais un arrêt.

## Étapes

Chaque étape produit une version installable.

1. **Remplacement d'Electron.** Tauri sert le site prérendu, avec la politique de
   sécurité actuelle, une seule instance et les liens externes dans le navigateur.
   Les 86 outils tournent avec leur moteur WebAssembly. On mesure ici l'installateur,
   la mémoire et le temps d'ouverture, comparés à la version Electron.
2. **Moteur Rust**, dans cet ordre : compresser, fusionner, diviser et extraire ;
   rendu des pages en images ; censure ; OCR ; exécution par lots.
   Un outil ne bascule que si ses résultats passent les mêmes contrôles que la
   version WebAssembly, et s'il est plus rapide sur un jeu de fichiers mesuré.
3. **Intégration Windows.** « Ouvrir avec DocuSûr », clic droit dans l'Explorateur
   (compresser, fusionner la sélection, convertir), dossiers surveillés reliés aux
   automatisations, impression.
4. **Interface Windows.** Barre de titre intégrée, raccourcis clavier, visionneuse
   fluide pour les longs documents, mode compact du catalogue.

## Mesures de l'étape 1

Relevées le 25 décembre 2026 sur le même poste (Windows 10, 16 Go), médiane de cinq ouvertures.

| | Electron 1.0 | Tauri 1.1 |
|---|---|---|
| Installateur | 160 Mo | 28 Mo |
| Place sur le disque | 440 Mo | 54 Mo |
| Mémoire privée à l'accueil | 344 Mo | 291 Mo |
| Ouverture, jusqu'au premier affichage | 0,40 s | 0,58 s |

L'ouverture est plus lente d'environ 0,2 s : c'est le démarrage de WebView2, et
quatre réglages essayés n'y changent rien de net. La page, elle, s'affiche plus vite
(0,10 s contre 0,14 s). Tarek a validé la publication malgré cet écart.

Deux défauts d'Electron sont corrigés : la conversion HEIC, bloquée par la politique
de sécurité, et l'appareil photo, toujours refusé. Les favoris et réglages de la
version 1.0 ne sont pas repris : ils sont enregistrés dans Electron.

## Résultats de l'étape 2

Durées relevées dans l'application le 25 décembre 2026, du clic à l'affichage du résultat,
avec un rapport de 200 pages et un scan de 8 pages.

| Traitement | Moteur du site | Rust | Retenu |
|---|---|---|---|
| Compresser en images, rapport | 9,6 s | 2,7 s | Rust |
| Compresser en images, scan | 2,0 à 5,4 s | 0,6 à 0,8 s | Rust |
| Convertir en JPG, rapport | 12,1 s | 3,2 s | Rust |
| Reconnaître le texte, scan | 15,2 s | 3,9 s | Rust |
| Censurer, rapport | 1,2 à 2,0 s | 1,0 à 1,1 s | Rust |
| Extraire 100 pages | 0,8 s | 0,4 à 0,7 s | Rust |
| Diviser en 200 fichiers | la page s'arrête (2 essais sur 2) | 3,1 à 3,8 s | Rust |
| Compresser sans perte, rapport | 0,7 à 0,9 s | 0,7 à 0,9 s | site |
| Compresser sans perte, scan | 0,1 à 0,2 s | 0,6 à 0,9 s | site |
| Fusionner 3 documents | 0,9 à 1,0 s | 1,4 à 1,6 s | site |

Le trajet du document vers le moteur coûte 0,1 à 0,6 s : la fusion et la compression
sans perte, déjà rapides, restent donc sur le moteur du site. Leur version Rust existe
et servira au clic droit de l'Explorateur (étape 3), où ce trajet disparaît.
À résultat comparé : mêmes pages, même texte et mêmes liens. Le site n'ayant pas pu
diviser le rapport, ce résultat-là n'a été contrôlé que par les tests du moteur.

Écarts avec la conception :
- Le moteur tourne dans un processus séparé : un document qui le fait planter n'arrête
  pas l'application. Un moteur est tenu prêt d'avance, car Windows met 0,25 s à le lancer.
- L'interface dépose le document et reçoit un numéro, au lieu de transmettre un chemin.
- En cas de panne du moteur, la version du site prend le relais. `verifier-bureau.mjs`
  la signale désormais comme un échec.
- La barre de titre de l'étape 4 est avancée : barre et boutons dessinés par l'application,
  menu du clic droit, messages d'enregistrement, confirmation avant de fermer pendant un
  traitement, avancement dans la barre des tâches, taille et place de la fenêtre retenues.
- L'application s'ouvre sur les outils, sans le bandeau publicitaire du site.

Installateur : 32 Mo (28 Mo en 1.1).

Défaut trouvé en comparant les moteurs, et corrigé sur le site : depuis MuPDF 1.28.6,
la censure ignorait les mots écrits avec une autre casse que le terme saisi.

## Bibliothèques

- `tauri` 2.13 et ses extensions officielles (instance unique, ouverture, dialogue).
- `mupdf` 0.8 : rendu, censure, annotations, formulaires, chiffrement. Le site
  l'emploie déjà en WebAssembly, sous la même licence AGPL que DocuSûr.
- `qpdf` 0.3 pour la structure des fichiers, si MuPDF ne suffit pas.
- OCR : moteur Tesseract de MuPDF, avec les données françaises déjà embarquées.

## Sécurité

- L'interface n'a accès qu'à une liste fermée de commandes, sans exécution de programme.
- Les chemins viennent d'un dialogue, d'un dépôt ou de Windows ; le moteur les vérifie.
- Aucune connexion par défaut. La recherche de mise à jour est un geste de l'utilisateur.

## Contrôles

- Tests Rust du moteur sur des fichiers réels, abîmés et protégés.
- Test de parité : même fichier, mêmes options, résultat Rust comparé au résultat WebAssembly
  (nombre de pages, texte extrait, images rendues).
- Pour la censure : le texte supprimé doit être introuvable dans le fichier produit.
- Parcours complet dans l'application installée, sur un compte Windows sans droits d'administrateur.

## Limites à connaître

- **Avertissement Windows.** Sans certificat de signature, SmartScreen affiche un
  avertissement à l'installation, comme aujourd'hui. Un certificat est en général
  payant : rien ne sera acheté sans accord.
- **Licence.** MuPDF impose de publier le code. C'est déjà le cas de DocuSûr ; une
  version au code fermé demanderait une licence commerciale.
- **WebView2** est présent sur Windows 10 et 11 à jour. L'installateur le télécharge
  s'il manque ; un poste ancien sans Internet demandera une installation à part.
- **Compilation.** `mupdf` demande libclang sous Windows : `scripts/avec-moteur.mjs` l'installe.

## Décisions prises pour avancer

- Même identifiant d'application (`com.kayzen.docusur`), pour succéder à la version actuelle.
- Installation pour l'utilisateur seul, sans droits d'administrateur.
- Windows 10 et 11, 64 bits.
- Pas de publication de l'étape 1 si elle fait moins bien qu'Electron sur l'un des points mesurés.
