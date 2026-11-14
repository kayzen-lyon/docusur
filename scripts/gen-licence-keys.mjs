// Génère la paire de clés qui signe les licences Premium (ECDSA P-256).
//
//   node scripts/gen-licence-keys.mjs
//
// Les deux valeurs sont seulement AFFICHÉES : rien n'est écrit sur le disque.
// À coller dans Vercel (Settings → Environment Variables), voir docs/PREMIUM.md.
//
//   LICENCE_PRIVATE_KEY      clé privée, PKCS#8 en base64 — SECRÈTE, côté serveur
//   VITE_LICENCE_PUBLIC_KEY  clé publique, SPKI en base64 — incluse dans le site
//
// Relancer ce script crée une NOUVELLE paire : les licences déjà remises aux
// clients ne seraient plus reconnues. À ne faire qu'une fois, sauf fuite de
// la clé privée.

import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const privateBase64 = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
const publicBase64 = publicKey.export({ format: "der", type: "spki" }).toString("base64");

process.stdout.write(
  [
    "",
    "Clés de licence DocuSûr — à copier dans Vercel, puis à ne conserver nulle part ailleurs",
    "que dans un gestionnaire de mots de passe.",
    "",
    "1) Variable LICENCE_PRIVATE_KEY (SECRÈTE — ne jamais la partager ni l'enregistrer dans le projet) :",
    "",
    privateBase64,
    "",
    "2) Variable VITE_LICENCE_PUBLIC_KEY (publique) :",
    "",
    publicBase64,
    "",
    "Les deux valeurs vont ensemble : si vous relancez ce script, remplacez les deux.",
    "",
  ].join("\n"),
);
