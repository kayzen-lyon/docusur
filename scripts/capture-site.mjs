// Prend les captures de l'accueil sur le site en ligne (lecture seule) :
//   node scripts/capture-site.mjs
// - src/assets/captures/mur/*.webp      : vignettes 480 px du mur en perspective
// - src/assets/captures/familles/*.webp : catalogue filtré par famille, 16/9 entier
// À relancer après un changement visible des pages, une fois en ligne.
// Rien n'est retouché : chaque image est la page telle qu'elle s'affiche.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://docusur.kayzen-lyon.com";
const here = path.dirname(fileURLToPath(import.meta.url));
const out = (dir) => {
  const full = path.join(here, "../src/assets/captures", dir);
  mkdirSync(full, { recursive: true });
  return full;
};

// Identifiants et familles lus dans la liste des outils du site.
const source = readFileSync(path.join(here, "../src/constants/tools.ts"), "utf8");
const tools = [...source.matchAll(/\{ id: "([^"]+)".*?category: "([^"]+)" \}/g)].map((m) => ({ id: m[1], category: m[2] }));
const families = [...new Set(tools.map((t) => t.category))];
// Huit outils par famille pour le mur, plus les pages principales.
const wallPaths = [
  "/", "/outils", "/securite", "/tarifs", "/a-propos",
  ...families.flatMap((f) => tools.filter((t) => t.category === f).slice(0, 8).map((t) => `/outils/${t.id}`)),
];

// CHROME=chemin/vers/chrome.exe pour utiliser un navigateur déjà installé.
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, reducedMotion: "reduce" });

async function shot(url) {
  await page.goto(SITE + url, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  return page.screenshot({ type: "png" });
}

const wallDir = out("mur");
for (const [index, url] of wallPaths.entries()) {
  const name = `${String(index + 1).padStart(2, "0")}-${url.replace(/^\/(outils\/)?/, "").replace(/\W+/g, "-") || "accueil"}`;
  await sharp(await shot(url)).resize({ width: 480 }).webp({ quality: 72 }).toFile(path.join(wallDir, `${name}.webp`));
  console.log("mur", name);
}

const familyDir = out("familles");
for (const [index, family] of families.entries()) {
  const png = await shot(`/outils?categorie=${encodeURIComponent(family)}`);
  await sharp(png).webp({ quality: 80 }).toFile(path.join(familyDir, `${index + 1}.webp`));
  console.log("famille", index + 1, family);
}

await browser.close();
