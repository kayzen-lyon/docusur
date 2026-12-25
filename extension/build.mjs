// Construit les extensions Chrome et Firefox à partir du site (dossier dist) :
//   npm run build && node extension/build.mjs
// Résultat : extension/release/docusur-chrome-<version>.zip et
// docusur-firefox-<version>.zip, prêts à être déposés sur le Chrome Web Store
// et sur addons.mozilla.org. Tout tourne dans l'onglet de l'extension.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const DIST = join(ROOT, "dist");
const OUT = join(HERE, "release");
const { version } = JSON.parse(readFileSync(join(ROOT, "src-tauri", "tauri.conf.json"), "utf8"));

// Inutiles dans une extension : pages prérendues pour le référencement,
// service worker du site, fichiers propres à l'hébergement.
const SKIP = /^(_headers|sw\.js|sw-cleanup\.js|workbox-[^/]+\.js|robots\.txt|sitemap\.xml|llms\.txt|404\.html|index\.html|manifest\.webmanifest|kayzen-docusur\.vcf|og-image[^/]*|qr\/.*|a-propos\/.*|automatisations\/.*|cgv\/.*|licences\/.*|mentions-legales\/.*|outils\/.*|politique-de-confidentialite\/.*|securite\/.*|tarifs\/.*)$/;

function files(folder) {
  return readdirSync(folder, { recursive: true })
    .map((entry) => join(folder, String(entry)))
    .filter((file) => statSync(file).isFile());
}

const shell = readFileSync(join(DIST, "app-shell.html"), "utf8");
if (!shell.includes('<script type="module"')) throw new Error("app-shell.html : script principal introuvable");
const appHtml = shell
  .replace(/<link rel="manifest"[^>]*>\s*/, "")
  .replace('<script type="module"', '<script src="/boot.js"></script>\n    <script type="module"');

const common = {
  manifest_version: 3,
  name: "DocuSûr – outils PDF 100 % locaux",
  short_name: "DocuSûr",
  version,
  description: "Fusionner, compresser, signer, modifier, OCR… Tous les outils PDF dans le navigateur, sans envoi de fichier.",
  homepage_url: "https://docusur.kayzen-lyon.com",
  icons: { 16: "favicon-16.png", 32: "favicon-32.png", 48: "favicon-48.png", 128: "icon-192.png" },
  action: { default_title: "Ouvrir DocuSûr", default_icon: { 16: "favicon-16.png", 32: "favicon-32.png" } },
  permissions: [],
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  },
};
const manifests = {
  chrome: { ...common, minimum_chrome_version: "116", background: { service_worker: "background.js" } },
  firefox: {
    ...common,
    background: { scripts: ["background.js"] },
    browser_specific_settings: { gecko: { id: "docusur@kayzen-lyon.com", strict_min_version: "128.0", data_collection_permissions: { required: ["none"] } } },
  },
};

mkdirSync(OUT, { recursive: true });
for (const [browser, manifest] of Object.entries(manifests)) {
  const zip = new JSZip();
  for (const file of files(DIST)) {
    const name = relative(DIST, file).replace(/\\/g, "/");
    if (SKIP.test(name) || name === "app-shell.html") continue;
    zip.file(name, readFileSync(file));
  }
  zip.file("app.html", appHtml);
  zip.file("boot.js", readFileSync(join(HERE, "boot.js")));
  zip.file("background.js", readFileSync(join(HERE, "background.js")));
  zip.file("LICENSE", readFileSync(join(ROOT, "LICENSE")));
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  const target = join(OUT, `docusur-${browser}.zip`);
  writeFileSync(target, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log(`${relative(ROOT, target)} : ${(statSync(target).size / 1e6).toFixed(1)} Mo`);
}
