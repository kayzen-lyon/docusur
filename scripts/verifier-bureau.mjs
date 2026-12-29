// Essaie les outils dans l'application Windows construite :
//   npm run windows && node scripts/verifier-bureau.mjs [chemin de DocuSur.exe]
// L'application est ouverte avec un profil jetable et pilotée par le protocole
// de débogage de WebView2. Chaque outil reçoit un fichier d'essai et doit
// aboutir, sans erreur dans la page ni requête vers l'extérieur.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import JSZip from "jszip";
import { degrees, PDFDocument, PDFString, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import * as XLSX from "xlsx";

const EXE = path.resolve(process.argv[2] ?? "src-tauri/target/release/DocuSur.exe");
const HEIC = process.env.PHOTO_HEIC;
const PORT = 9333;
const ORIGINE = "http://docusur.localhost";

async function pdf(pages, { champ = false, image, piece, annotation = false } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((texte, i) => {
    const page = doc.addPage([595, 842]);
    page.drawText(texte, { x: 60, y: 780, size: 16, font });
    page.drawText("Contact : jean.dupont@example.com, page " + (i + 1), { x: 60, y: 750, size: 12, font });
  });
  const premiere = doc.getPage(0);
  if (champ) {
    const texte = doc.getForm().createTextField("nom");
    texte.setText("Dupont");
    texte.addToPage(premiere, { x: 60, y: 600, width: 200, height: 24 });
  }
  if (image) premiere.drawImage(await doc.embedPng(image), { x: 60, y: 200, width: 300, height: 300 });
  if (piece) await doc.attach(Buffer.from("bonjour"), "note.txt", { mimeType: "text/plain" });
  if (annotation) {
    const lien = doc.context.obj({
      Type: "Annot", Subtype: "Link", Rect: [60, 700, 200, 720], Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: "https://example.com/" },
    });
    const note = doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: [300, 700, 320, 720], Contents: PDFString.of("Note") });
    premiere.node.addAnnot(doc.context.register(lien));
    premiere.node.addAnnot(doc.context.register(note));
  }
  return Buffer.from(await doc.save());
}

/** Page de texte inclinée de 3°, comme un scan posé de travers. */
async function penche() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  for (let i = 0; i < 30; i++) {
    page.drawText("Ligne de texte pour mesurer l'inclinaison de la page, encore et encore.", { x: 60, y: 760 - i * 22, size: 11, font, rotate: degrees(-3) });
  }
  return Buffer.from(await doc.save());
}

async function epub() {
  const z = new JSZip();
  z.file("mimetype", "application/epub+zip");
  z.file("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  z.file("c.opf", '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">1</dc:identifier><dc:title>Essai</dc:title><dc:language>fr</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>');
  z.file("a.xhtml", '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Un</title></head><body><h1>Chapitre</h1><p>Texte du chapitre.</p></body></html>');
  return z.generateAsync({ type: "nodebuffer" });
}

async function office(principal, fichiers) {
  const z = new JSZip();
  z.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${principal}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  z.file("_rels/.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${principal}"/></Relationships>`);
  for (const [nom, contenu] of Object.entries(fichiers)) z.file(nom, contenu);
  return z.generateAsync({ type: "nodebuffer" });
}

async function preparerFichiers() {
  const qr = await QRCode.toBuffer("https://docusur.kayzen-lyon.com/essai", { width: 300, margin: 2 });
  const classeur = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(classeur, XLSX.utils.aoa_to_sheet([["Nom", "Ville"], ["Alice", "Lyon"]]), "Feuille1");
  const trois = ["Le contrat de location, SECRET-42", "Deuxieme page du document", "Troisieme page du document"];
  return {
    "a.pdf": await pdf(trois, { champ: true, image: qr, piece: true, annotation: true }),
    "b.pdf": await pdf(["Un autre document"]),
    "penche.pdf": await penche(),
    "modele.pdf": await pdf(["Modele"], { champ: true }),
    "photo.png": qr,
    "d.docx": await office("word/document.xml", { "word/document.xml": '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Bonjour depuis Word.</w:t></w:r></w:p></w:body></w:document>' }),
    "p.pptx": await office("ppt/presentation.xml", { "ppt/slides/slide1.xml": '<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Titre</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>' }),
    "t.xlsx": XLSX.write(classeur, { type: "buffer", bookType: "xlsx" }),
    "t.csv": Buffer.from("nom,ville\nAlice,Lyon\nBob,Paris\n"),
    "t.html": Buffer.from("<!doctype html><title>Essai</title><h1>Titre</h1><p>Paragraphe.</p>"),
    "t.txt": Buffer.from("Ligne une.\nLigne deux.\n"),
    "t.md": Buffer.from("# Titre\n\nUn **paragraphe**.\n"),
    "t.json": Buffer.from('{"nom":"Alice"}'),
    "l.epub": await epub(),
    ...(HEIC ? { "photo.heic": readFileSync(HEIC) } : {}),
  };
}

/** Fichiers à donner quand « a.pdf » seul ne convient pas. */
const ENTREES = {
  fusionner: ["a.pdf", "b.pdf"], entrelacer: ["a.pdf", "b.pdf"], comparer: ["a.pdf", "b.pdf"], "comparer-visuel": ["a.pdf", "b.pdf"],
  redresser: ["penche.pdf"],
  publipostage: ["modele.pdf", "t.csv"], "filigrane-image": ["a.pdf", "photo.png"],
  "jpg-pdf": ["photo.png"], numeriser: ["photo.png"], "image-compresser": ["photo.png"], "image-convertir": ["photo.png"],
  "image-pivoter": ["photo.png"], "lire-qr": ["photo.png"], "heic-jpg": ["photo.heic"],
  "word-pdf": ["d.docx"], "ppt-pdf": ["p.pptx"], "excel-pdf": ["t.xlsx"], "html-pdf": ["t.html"], "texte-pdf": ["t.txt"],
  "markdown-pdf": ["t.md"], "csv-pdf": ["t.csv"], "json-pdf": ["t.json"], "epub-pdf": ["l.epub"],
};

/** Éditeurs à l'écran : on vérifie qu'ils ouvrent le document. */
const EDITEURS = new Set(["editeur-pdf", "remplir-formulaire", "signets", "censurer-zones"]);

/** Valeur d'un champ obligatoire, d'après l'outil. */
const VALEURS = {
  organiser: "3, 1, 2", "extraire-pages": "1", "supprimer-pages": "2", "dupliquer-pages": "1", censurer: "SECRET-42",
  "qr-code": "https://example.com", proteger: "Essai-2026-solide",
};

/** Aucun champ n'est obligatoire seul, mais il en faut au moins un. */
const UN_CHAMP_AU_MOINS = new Set(["entete-pied", "metadonnees"]);

/** Refus attendus : le fichier d'essai n'a pas ce que l'outil cherche. */
const REFUS = {
  deverrouiller: /pas protégé|n'est pas|aucun|déjà/i,
  "verifier-signature": /aucune signature/i,
  "extraire-tableaux": /aucun tableau/i,
  "pages-blanches": /aucune page/i,
};

async function essayer(page, id, fichiers) {
  await page.goto(`${ORIGINE}/outils/${id}`, { waitUntil: "load" });
  await page.locator("main h1").waitFor();
  if (id === "scanner-camera") return "ouvert";
  if (id === "facture-devis") {
    await page.getByRole("button", { name: "Créer la facture" }).waitFor();
    return "formulaire ouvert";
  }
  const entrees = (ENTREES[id] ?? ["a.pdf"]).map((nom) => ({ name: nom, mimeType: "application/octet-stream", buffer: fichiers[nom] }));
  if (entrees.some((e) => !e.buffer)) return "sans fichier d'essai";

  const champ = page.locator('main input[type="file"]').first();
  if (EDITEURS.has(id)) {
    await champ.setInputFiles(entrees);
    await page.locator("main canvas, main img, main textarea, main input[type=text]").first().waitFor({ timeout: 20_000 });
    return "document ouvert";
  }
  const lancer = page.getByRole("button", { name: "Lancer le traitement" });
  await lancer.waitFor();
  if (await champ.count()) await champ.setInputFiles(entrees);

  if (id === "signer-certificat") await page.locator("main select").first().selectOption({ index: 1 });
  if (id === "signature-manuscrite") {
    const zone = page.locator("main canvas").first();
    await zone.scrollIntoViewIfNeeded();
    const b = await zone.boundingBox();
    await page.mouse.move(b.x + 20, b.y + 20);
    await page.mouse.down();
    await page.mouse.move(b.x + 120, b.y + 60, { steps: 8 });
    await page.mouse.up();
  }
  // Les champs obligatoires encore vides sont ceux qui bloquent le lancement.
  const vides = page.locator('main input[type="text"], main input[type="password"], main textarea');
  if (UN_CHAMP_AU_MOINS.has(id)) await vides.first().fill("Essai");
  for (let i = 0; i < (await vides.count()); i++) {
    if (!(await lancer.getAttribute("aria-disabled"))) break;
    if ((await vides.nth(i).inputValue()) === "") await vides.nth(i).fill(VALEURS[id] ?? "Essai");
  }
  if (await lancer.getAttribute("aria-disabled")) {
    throw new Error(`lancement bloqué : ${await page.locator("main [role=status]").first().innerText()}`);
  }
  await lancer.click();

  const fini = page.getByRole("heading", { name: /traitement terminé|analyse/i });
  const rate = page.locator("main [role=alert]");
  await fini.or(rate).first().waitFor({ timeout: 60_000 });
  if (await rate.count()) {
    const message = (await rate.first().innerText()).replace(/\s+/g, " ");
    if (REFUS[id]?.test(message)) return "refus attendu";
    throw new Error(message.slice(0, 200));
  }
  return "réussi";
}

async function connecter() {
  for (let i = 0; i < 40; i++) {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("L'application n'a pas répondu.");
}

if (!existsSync(EXE)) throw new Error(`Application introuvable : ${EXE}`);
const profil = mkdtempSync(path.join(tmpdir(), "docusur-essai-"));
const app = spawn(EXE, [], {
  env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: profil, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
});
let echecs = 0;
try {
  const navigateur = await connecter();
  const contexte = navigateur.contexts()[0];
  const page = contexte.pages()[0] ?? (await contexte.waitForEvent("page"));
  await page.waitForURL(`${ORIGINE}/**`);

  let erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  // Le script du compte KAYZEN est volontairement bloqué hors ligne.
  page.on("console", (m) => m.type() === "error" && !m.text().includes("kayzen-lyon.com") && erreurs.push(m.text()));
  // Le site prend le relais d'un moteur en panne : ici, la panne doit se voir.
  page.on("console", (m) => m.text().startsWith("Moteur natif en échec") && erreurs.push(m.text()));
  page.on("response", (r) => /^https?:/.test(r.url()) && !r.url().startsWith(ORIGINE) && erreurs.push(`requête externe ${r.url()}`));

  await page.goto(`${ORIGINE}/outils`, { waitUntil: "load" });
  await page.locator('main a[href^="/outils/"]').first().waitFor();
  const ids = [...new Set(await page.locator('main a[href^="/outils/"]').evaluateAll((liens) => liens.map((l) => l.getAttribute("href").split("/").pop())))];
  const choisis = process.env.OUTILS ? process.env.OUTILS.split(",") : ids;
  const fichiers = await preparerFichiers();
  const bilan = {};
  for (const id of choisis) {
    erreurs = [];
    let etat;
    try {
      etat = await essayer(page, id, fichiers);
      if (erreurs.length) throw new Error([...new Set(erreurs)].join(" | "));
    } catch (e) {
      etat = "échec";
      echecs++;
      console.error(`✗ ${id} : ${e.message.split("\n")[0]}`);
    }
    bilan[etat] = [...(bilan[etat] ?? []), id];
  }
  console.warn(`${choisis.length} outils essayés`);
  for (const [etat, liste] of Object.entries(bilan)) console.warn(`  ${etat} : ${liste.length}${liste.length < 9 ? ` (${liste.join(", ")})` : ""}`);
  await navigateur.close();
} finally {
  app.kill();
  await new Promise((r) => setTimeout(r, 1500));
  try { rmSync(profil, { recursive: true, force: true, maxRetries: 5 }); } catch { /* profil encore verrouillé par WebView2 */ }
}
process.exit(echecs ? 1 : 0);
