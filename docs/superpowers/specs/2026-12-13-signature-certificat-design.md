# Signature par certificat — conception

Date : 13 décembre 2026. Inspirée de l'outil « Sign with Certificate » de Stirling-PDF.

## Intention

Permettre de signer numériquement un PDF avec un certificat, sans envoyer
ni le PDF ni le certificat à un serveur. Le PDF signé est reconnu par Acrobat
(signataire, date, et alerte si le fichier est modifié après la signature).
Public visé : les professionnels qui ont déjà un certificat (d'entreprise,
eIDAS) au format .p12 / .pfx. Pour essayer sans certificat, un certificat de
test auto-signé peut être créé à la volée (choix validé le 13 décembre 2026).

## Objectifs

- Nouvel outil gratuit « Signature par certificat » (id `signer-certificat`,
  catégorie Sécurité), page prérendue comme les autres outils.
- Entrées : un PDF, et un fichier .p12 / .pfx sauf en mode auto-signé.
- Options :
  - Certificat : « Mon certificat (.p12 / .pfx) » (défaut) ou « Certificat de test auto-signé ».
  - Mot de passe du certificat (mode fichier ; champ mot de passe, jamais enregistré).
  - Nom du signataire (mode auto-signé, obligatoire, sensible).
  - Motif, Lieu, Contact : facultatifs, sensibles.
  - Signature visible : non par défaut ; si oui, page et position (coins ou centre).
- Sortie : `<nom>-signé.pdf`, signature `adbe.pkcs7.detached`, empreinte SHA-256.
- Message de résultat : qui a signé ; en mode auto-signé, rappel qu'Acrobat
  affichera « identité inconnue » et que ce certificat n'a pas de valeur juridique ;
  si le PDF portait déjà des signatures, rappel qu'elles ne sont plus valides.

## Hors périmètre

- Vérifier une signature existante (autre outil Stirling, plus tard si besoin).
- Télécharger le certificat auto-signé pour le réutiliser.
- Certificats PEM ou JKS, cartes à puce, horodatage (TSA), PAdES LTV.
- L'outil n'entre pas dans les automatisations (il faut un certificat à chaque fois).

## Contraintes

- Tout dans le navigateur ; le code de signature est chargé seulement à
  l'ouverture de l'outil (budget de la première visite inchangé, 62 ko d'entrée).
- Le mot de passe, le nom, le motif, le lieu et le contact ne sont jamais
  écrits dans le stockage local ni dans un export.
- Messages d'erreur en français et actionnables :
  certificat manquant, mot de passe incorrect ou fichier illisible,
  PDF chiffré (renvoyer vers « Déverrouiller PDF »), page inexistante.
- Licences des nouvelles bibliothèques ajoutées à la page /licences.

## Approches envisagées

1. **@signpdf + node-forge** (retenue) : bibliothèques MIT / BSD-3 éprouvées ;
   le gabarit de signature est posé avec pdf-lib, déjà présent. Demande un
   polyfill `Buffer` dans le module chargé à la demande.
2. **MuPDF** (déjà présent) : sa version JavaScript n'expose pas la signature.
   Écartée.
3. **PKI.js + WebCrypto** : plus moderne mais plus de code à écrire nous-mêmes
   pour le PKCS#7 et la lecture du .p12. Écartée.

## Choix laissés au constructeur (décidés ici)

- Certificat auto-signé : clé RSA 2048 générée par WebCrypto (rapide), certificat
  X.509 valable un an construit avec node-forge, emballé en .p12 en mémoire.
- Signature visible : texte dessiné avec pdf-lib dans un cadre (nom tiré du
  certificat, date, motif) et champ de signature posé sur ce cadre ; signature
  invisible sinon (cadre de taille nulle).
- Le PDF est réenregistré par pdf-lib avant signature : une signature
  antérieure est invalidée, d'où le message.
