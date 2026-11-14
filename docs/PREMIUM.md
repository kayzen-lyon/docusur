# Mettre en service l'offre Premium de DocuSûr

Ce guide s'adresse à l'éditeur du site, sans connaissance technique particulière.
Il décrit tout ce qu'il faut faire, dans l'ordre, pour vendre l'abonnement Premium
(7 € par mois ou 48 € par an).

**Tant que ces étapes ne sont pas faites, rien ne change sur le site** : l'offre
reste invisible et le service de paiement répond « pas encore disponible ».

Comptez environ une heure, hors délai de validation de votre compte par Stripe.

---

## Comment ça marche, en bref

- **Stripe** encaisse les paiements et tient la liste des abonnés. DocuSûr n'a ni
  base de données ni compte utilisateur.
- Après son paiement, le client voit s'afficher une **clé de licence** (un long
  code commençant par `DS1.`). Elle est enregistrée sur son appareil. Il peut la
  copier pour activer Premium sur un autre appareil.
- Régulièrement, le site vérifie auprès de Stripe que l'abonnement est toujours
  actif. Si le client résilie ou si son paiement échoue, Premium s'arrête tout seul.
- Le client gère lui-même sa carte, ses factures et sa résiliation dans le
  **portail client** de Stripe, accessible depuis la page Premium du site.

---

## Étape 1 — Créer le compte Stripe

1. Allez sur <https://dashboard.stripe.com/register> et créez un compte avec
   l'adresse e-mail de l'entreprise.
2. Renseignez les informations de KAYZEN (forme juridique, SIRET, adresse, RIB
   pour recevoir les virements). Stripe peut demander une pièce d'identité.
3. Activez la **double authentification** sur le compte (Stripe la propose à
   l'inscription) : ce compte donne accès à l'argent de l'entreprise.

En haut du tableau de bord, un interrupteur permet de passer du **mode test**
(aucun argent réel, pour essayer) au **mode réel**. Faites d'abord toutes les
étapes 2 à 6 en **mode test**.

> Attention : le mode test et le mode réel sont deux mondes séparés. Le produit,
> les prix, le portail et les clés créés en mode test n'existent pas en mode
> réel : il faudra les recréer (étape 7).

## Étape 2 — Créer le produit et ses deux prix

1. Menu **Catalogue de produits** → **Ajouter un produit**.
2. Nom : `DocuSûr Premium`. Description : à votre convenance (elle apparaît sur
   la page de paiement).
3. Premier prix : **Récurrent**, `7,00 €`, période de facturation **Mensuelle**.
4. Cliquez sur **Ajouter un autre prix** : **Récurrent**, `48,00 €`, période
   **Annuelle**.
5. Enregistrez. Ouvrez ensuite le produit, cliquez sur chacun des deux prix et
   copiez son **identifiant** : il commence par `price_`. Notez bien lequel est
   le mensuel et lequel est l'annuel.

Les montants affichés sur le site (7 € et 48 €) sont écrits dans le code du
site : si vous changez un prix dans Stripe, faites aussi modifier le site, sinon
la page des tarifs et la page de paiement ne diront pas la même chose.

## Étape 3 — Activer le portail client

1. **Paramètres** (roue dentée) → **Facturation** → **Portail client**.
2. Autorisez au minimum : mettre à jour le moyen de paiement, consulter
   l'historique des factures, **résilier l'abonnement**.
3. Pour la résiliation, choisissez « à la fin de la période de facturation » :
   le client garde Premium jusqu'à la date qu'il a déjà payée.
4. Renseignez les liens vers vos conditions de vente et votre politique de
   confidentialité, puis **enregistrez** (sans enregistrement, le portail reste
   inactif et le bouton « Gérer mon abonnement » du site renvoie une erreur).

## Étape 4 — Activer les reçus par e-mail

**Paramètres** → **E-mails clients** (rubrique « Activité de l'entreprise ») :
cochez **Paiements réussis** et, si proposé, les e-mails de renouvellement
d'abonnement et d'échec de paiement.

En mode test, Stripe n'envoie pas ces e-mails : c'est normal.

## Étape 5 — Générer les clés de licence

Ces deux clés servent à fabriquer des licences infalsifiables. Elles n'ont rien
à voir avec Stripe.

1. Ouvrez un terminal dans le dossier du projet et lancez :

   ```
   node scripts/gen-licence-keys.mjs
   ```

2. Le script affiche deux longues lignes : la **clé privée**
   (`LICENCE_PRIVATE_KEY`) et la **clé publique** (`VITE_LICENCE_PUBLIC_KEY`).
   Il n'écrit rien sur le disque.
3. Copiez-les immédiatement dans un gestionnaire de mots de passe.

Règles importantes :

- La **clé privée est un secret**. Ne l'envoyez jamais par e-mail, ne
  l'enregistrez dans aucun fichier du projet.
- Ne relancez pas le script une fois le service ouvert : une nouvelle paire de
  clés rendrait **toutes les licences déjà vendues invalides**. (Seule exception :
  si la clé privée a fuité.)
- Utilisez la même paire en test et en réel, ou deux paires distinctes, mais
  toujours la clé privée et la clé publique **issues du même lancement** dans un
  même environnement.

## Étape 6 — Saisir les variables dans Vercel, puis tester

### 6.1 Récupérer la clé secrète Stripe de test

Dans Stripe, en mode test : **Développeurs** → **Clés API** → **Clé secrète** →
« Révéler ». Elle commence par `sk_test_`.

### 6.2 Saisir les variables pour l'environnement « Preview »

Dans Vercel : projet DocuSûr → **Settings** → **Environment Variables**. Pour
chaque ligne ci-dessous, cochez uniquement **Preview** :

| Nom | Valeur |
| --- | --- |
| `STRIPE_SECRET_KEY` | la clé `sk_test_…` (cochez « Sensitive ») |
| `STRIPE_PRICE_MONTHLY` | l'identifiant `price_…` du prix mensuel de test |
| `STRIPE_PRICE_YEARLY` | l'identifiant `price_…` du prix annuel de test |
| `LICENCE_PRIVATE_KEY` | la clé privée de l'étape 5 (cochez « Sensitive ») |
| `VITE_LICENCE_PUBLIC_KEY` | la clé publique de l'étape 5 |
| `VITE_PREMIUM_ENABLED` | `true` |

Les variables ne sont prises en compte qu'au **déploiement suivant** : refaites
un déploiement d'aperçu après les avoir saisies.

### 6.3 Faire un achat de test

1. Ouvrez l'adresse de l'aperçu (elle se termine par `.vercel.app`).
2. Allez sur la page **Tarifs**, choisissez une offre : vous arrivez sur la
   page de paiement Stripe, en français.
3. Payez avec la carte de test : numéro `4242 4242 4242 4242`, n'importe quelle
   date future, n'importe quel code à 3 chiffres, n'importe quel nom.
4. Vous revenez sur le site : la clé de licence s'affiche et Premium est actif.
5. Vérifiez dans Stripe (mode test) : **Clients** → le client → son abonnement →
   rubrique **Métadonnées** : la ligne `docusur_licence_key` contient la clé.
6. Sur le site, page Premium → « Gérer mon abonnement » : le portail Stripe
   s'ouvre. Résiliez, puis vérifiez que l'accès Premium prend fin à la date prévue.
7. Essayez aussi la carte `4000 0000 0000 0002` (paiement refusé) : aucun accès
   Premium ne doit être accordé.

## Étape 7 — Passer en réel

1. Dans Stripe, basculez en **mode réel** et refaites les étapes 2, 3 et 4
   (produit, deux prix, portail, e-mails). Les identifiants `price_…` sont
   différents de ceux du mode test.
2. **Développeurs** → **Clés API** : copiez la clé secrète réelle (`sk_live_…`).
   Une **clé restreinte** (`rk_live_…`) est aussi acceptée et limite les dégâts
   en cas de fuite ; elle doit au moins pouvoir écrire les sessions Checkout,
   les abonnements et les sessions du portail client. Cette liste de droits
   n'a pas été vérifiée : essayez-la d'abord en mode test (`rk_test_…`) et, au
   moindre refus, revenez à la clé secrète standard.
3. Dans Vercel, ajoutez les six mêmes variables en cochant cette fois
   uniquement **Production**, avec les valeurs réelles.
4. Redéployez la production.
5. Faites un vrai achat avec votre propre carte, vérifiez tout le parcours,
   puis remboursez-vous et résiliez depuis Stripe.

**Pour suspendre la vente** à tout moment : passez `VITE_PREMIUM_ENABLED` à une
autre valeur que `true` (ou supprimez-la) et redéployez. Les abonnés existants
ne sont pas facturés différemment pour autant : pour arrêter les prélèvements,
il faut résilier les abonnements dans Stripe.

---

## Au quotidien

**Un client a perdu sa clé de licence.** Dans Stripe : **Clients** → cherchez
son e-mail → ouvrez son abonnement → **Métadonnées** → copiez la valeur de
`docusur_licence_key` et envoyez-la-lui. Il la colle sur la page Premium du site.

**Un client demande un remboursement.** Remboursez le paiement dans Stripe et
résiliez l'abonnement « immédiatement ». L'accès Premium de ses appareils
s'éteint au plus tard 14 jours après (voir les limites ci-dessous).

**Un paiement échoue au renouvellement.** Stripe relance automatiquement. Le
client garde Premium pendant un délai de grâce de 2 jours après la date
d'échéance, puis l'accès se coupe jusqu'à régularisation.

---

## Ce qui n'est PAS fait (à savoir avant d'ouvrir)

- **La clé de licence n'est pas envoyée par e-mail.** Elle s'affiche une seule
  fois après le paiement et reste enregistrée sur l'appareil. Si le client ne la
  note pas, il doit vous écrire, et vous la retrouvez dans Stripe (voir
  ci-dessus). Le reçu de paiement, lui, est bien envoyé par Stripe.
- **La limitation des abus est simple.** Le service refuse un visiteur qui
  envoie trop de demandes en une minute, mais ce comptage est propre à chaque
  serveur et repart de zéro régulièrement. Il ne résiste pas à une attaque
  organisée ; pour cela, il faudrait activer le pare-feu de Vercel.
- **Les plafonds de l'offre gratuite sont contournables.** DocuSûr traite les
  fichiers dans le navigateur du visiteur : les limites (taille, nombre de
  fichiers, OCR réservé) y sont donc aussi appliquées. Un utilisateur technique
  peut les contourner. Les licences, elles, ne peuvent pas être fabriquées sans
  la clé privée.
- **Une licence se partage.** La même clé fonctionne sur plusieurs appareils,
  sans limite de nombre. Rien n'empêche un client de la donner à quelqu'un.
- **Une résiliation n'est pas instantanée sur les appareils.** Un droit d'usage
  déjà délivré reste valable jusqu'à sa date de fin : au plus la fin de la
  période payée plus 2 jours, et jamais plus de 14 jours.
- **Pas de notification automatique de Stripe vers le site** (« webhook ») :
  l'état de l'abonnement est relu chez Stripe à chaque vérification, ce qui
  suffit pour ce fonctionnement.
- **Pas de gestion de la TVA** (franchise en base, art. 293 B du CGI), pas de
  codes promotionnels, pas de période d'essai.
- **Les mentions légales de la vente** (conditions générales de vente, droit de
  rétractation pour un service numérique) sont à rédiger et à publier par
  l'éditeur : elles ne font pas partie de ce service.
- **Rien n'a encore été essayé avec le vrai Stripe.** Le service a été vérifié
  avec des réponses Stripe simulées. L'étape 6 (achat de test) est donc
  indispensable avant toute ouverture.

---

## Pour le développeur

- Routes : `api/checkout.ts`, `api/licence.ts`, `api/portal.ts` ; code commun
  dans `api/_lib/` ; tests dans `api/_tests/` (`npx vitest run --project api`).
- Contrat partagé avec le navigateur : `src/lib/premium/contract.ts`.
- Modèle des variables : `.env.example`. Vérification des types :
  `npm run typecheck:api`.
- Origines acceptées : `https://docusur.kayzen-lyon.com` partout ; en dehors de
  la production, l'adresse `*.vercel.app` du déploiement et `localhost`.
- Les abonnements créés par le site portent la métadonnée `app = docusur` ;
  une session de paiement d'un autre produit du même compte Stripe est refusée.
