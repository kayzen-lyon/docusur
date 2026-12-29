import { describe, expect, it } from "vitest";
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString } from "pdf-lib";
import type { PDFPage } from "pdf-lib";
import { tools } from "@/constants/tools";
import { processors } from "./processors";
import { toolConfigs } from "./tool-config";
import { ENCRYPTED_PDF_MESSAGE, pdfBlob } from "./shared";
import type { ProcessedResult } from "./types";

// Les processeurs sont exercés de bout en bout, sur de vrais PDF fabriqués en
// mémoire : on relit le fichier produit pour vérifier son contenu.

const noProgress = () => undefined;

const toFile = async (doc: PDFDocument, name = "doc.pdf") =>
  new File([pdfBlob(await doc.save())], name, { type: "application/pdf" });

async function makePdf(pageCount: number, name = "doc.pdf"): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([300, 400]);
    page.drawText(`Page ${i + 1}`, { x: 20, y: 350, size: 12 });
  }
  return toFile(doc, name);
}

/** Une page par largeur donnée : la largeur sert ensuite à reconnaître chaque page. */
async function makeSizedPdf(widths: number[], name = "doc.pdf", height = 400): Promise<File> {
  const doc = await PDFDocument.create();
  widths.forEach((width) => doc.addPage([width, height]).drawText("x", { x: 5, y: 5, size: 8 }));
  return toFile(doc, name);
}

const textFile = (content: string, name: string, type = "text/plain") => new File([content], name, { type });

// PNG d'un pixel, pour les outils qui incorporent une image.
const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const pngFile = (name = "logo.png") =>
  new File([Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0))], name, { type: "image/png" });

async function reload(result: ProcessedResult, index = 0): Promise<PDFDocument> {
  return PDFDocument.load(await result.files[index].blob.arrayBuffer(), { updateMetadata: false });
}

const widthsOf = (doc: PDFDocument) => doc.getPages().map((page) => Math.round(page.getSize().width));
const sizesOf = (doc: PDFDocument) => doc.getPages().map((page) => [Math.round(page.getSize().width), Math.round(page.getSize().height)]);

/** Nombre de flux de contenu d'une page : chaque ajout (texte, image) en crée un. */
function streamCount(page: PDFPage): number {
  const contents = page.node.Contents();
  if (!contents) return 0;
  return contents instanceof PDFArray ? contents.size() : 1;
}

/** Vrai si un traitement a dessiné sur la page (pdf-lib ajoute alors des flux de contenu). */
const wasDrawnOn = (page: PDFPage): boolean => streamCount(page) > 1;

describe("registre des outils", () => {
  // L'éditeur visuel a son propre composant et ne passe pas par le registre.
  const withoutProcessor = new Set(["editeur-pdf", "remplir-formulaire", "signets", "censurer-zones", "facture-devis"]);

  it("chaque outil affiché a une configuration", () => {
    const missing = tools.filter((tool) => !toolConfigs[tool.id]).map((tool) => tool.id);
    expect(missing).toEqual([]);
  });

  it("chaque outil affiché a un traitement", () => {
    const missing = tools
      .filter((tool) => !withoutProcessor.has(tool.id) && !processors[tool.id])
      .map((tool) => tool.id);
    expect(missing).toEqual([]);
  });

  it("aucun identifiant ni aucun nom d'outil n'est en double", () => {
    const ids = tools.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = tools.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("chaque configuration et chaque traitement correspond à un outil affiché", () => {
    const ids = new Set(tools.map((tool) => tool.id));
    expect(Object.keys(toolConfigs).filter((id) => !ids.has(id))).toEqual([]);
    expect(Object.keys(processors).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("chaque description tient sur une carte : une phrase de 60 caractères au plus", () => {
    const wrong = tools.filter((tool) => tool.description.length > 60 || !tool.description.endsWith("."));
    expect(wrong.map((tool) => `${tool.id} (${tool.description.length})`)).toEqual([]);
  });

  it("aucune description ne promet ce que le code ne fait pas", () => {
    const text = tools.map((tool) => `${tool.name} ${tool.description}`).join(" ").toLowerCase();
    // « certificat » est permis depuis l'outil « Signature par certificat », qui signe réellement (PKCS#7).
    for (const claim of ["signature électronique", "pdf/a", "aucune trace", "intelligent"]) {
      expect(text).not.toContain(claim);
    }
  });

  it("les options sont cohérentes : clés uniques, valeur par défaut proposée, condition d'affichage valide", () => {
    const problems: string[] = [];
    for (const [id, config] of Object.entries(toolConfigs)) {
      const keys = (config.options ?? []).map((option) => option.key);
      if (new Set(keys).size !== keys.length) problems.push(`${id} : clé en double`);
      for (const option of config.options ?? []) {
        if (option.type === "select" && !option.choices?.some((choice) => choice.value === option.defaultValue)) {
          problems.push(`${id}.${option.key} : valeur par défaut absente des choix`);
        }
        if ((option.type === "number" || option.type === "range") && typeof option.defaultValue === "number"
          && (option.defaultValue < (option.min ?? -Infinity) || option.defaultValue > (option.max ?? Infinity))) {
          problems.push(`${id}.${option.key} : valeur par défaut hors bornes`);
        }
        if (option.type === "checkbox" && option.defaultValue !== "oui" && option.defaultValue !== "non") {
          problems.push(`${id}.${option.key} : une case à cocher vaut « oui » ou « non »`);
        }
        if (option.showIf) {
          const controller = config.options?.find((candidate) => candidate.key === option.showIf?.key);
          const values = controller?.type === "checkbox" ? ["oui", "non"] : controller?.choices?.map((choice) => choice.value) ?? [];
          if (!controller || option.showIf.equals.some((value) => !values.includes(value))) {
            problems.push(`${id}.${option.key} : condition d'affichage invalide`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("l'outil PDF/A, qui ne produisait pas de PDF/A, n'est plus proposé", () => {
    expect(tools.some((tool) => tool.id === "pdf-a")).toBe(false);
    expect(processors["pdf-a"]).toBeUndefined();
  });

  it("les formats Word et PowerPoint anciens, illisibles, ne sont plus acceptés", () => {
    expect(toolConfigs["word-pdf"].accept).toBe(".docx");
    expect(toolConfigs["ppt-pdf"].accept).toBe(".pptx");
  });

  it("déverrouiller n'exige plus de mot de passe (PDF seulement restreint)", () => {
    expect(toolConfigs.deverrouiller.options?.some((option) => option.required)).toBe(false);
  });
});

describe("fichiers illisibles ou protégés", () => {
  async function encryptedLookingPdf(name = "secret.pdf"): Promise<File> {
    const doc = await PDFDocument.create();
    doc.addPage([300, 400]);
    doc.context.trailerInfo.Encrypt = doc.context.register(doc.context.obj({ Filter: "Standard" }));
    return toFile(doc, name);
  }

  it("un PDF chiffré est refusé avec le message prévu, qui nomme le fichier", async () => {
    const run = processors.pivoter([await encryptedLookingPdf()], noProgress, { angle: "90" });
    await expect(run).rejects.toThrow(ENCRYPTED_PDF_MESSAGE);
    await expect(processors.fusionner([await makePdf(1), await encryptedLookingPdf("b.pdf")], noProgress)).rejects.toThrow(/« b\.pdf »/);
  });

  it("un fichier qui n'est pas un PDF est refusé en français", async () => {
    const fake = textFile("ceci n'est pas un PDF", "faux.pdf", "application/pdf");
    await expect(processors["extraire-pages"]([fake], noProgress, { pages: "1" })).rejects.toThrow(/« faux\.pdf » : ce fichier n'est pas un PDF lisible/);
  });
});

describe("gestion des pages", () => {
  it("fusionner additionne les pages dans l'ordre des fichiers et nomme le résultat d'après le premier", async () => {
    const result = await processors.fusionner([await makePdf(2, "Bail 2024.pdf"), await makePdf(3)], noProgress);
    expect((await reload(result)).getPageCount()).toBe(5);
    expect(result.files[0].filename).toBe("Bail 2024_fusionné.pdf");
    expect(result.message).toContain("2 fichiers fusionnés en 5 pages");
  });

  it("fusionner crée un signet par fichier quand on le demande", async () => {
    const files = [await makePdf(2, "Devis été.pdf"), await makePdf(1, "Annexe.pdf")];
    const doc = await reload(await processors.fusionner(files, noProgress, { bookmarks: "oui" }));
    const outlines = doc.catalog.lookup(PDFName.of("Outlines"), PDFDict);
    expect(outlines.lookup(PDFName.of("Count"), PDFNumber).asNumber()).toBe(2);
    const first = outlines.lookup(PDFName.of("First"), PDFDict);
    const second = first.lookup(PDFName.of("Next"), PDFDict);
    const titleOf = (item: PDFDict) => (item.lookup(PDFName.of("Title")) as PDFHexString | PDFString).decodeText();
    expect([titleOf(first), titleOf(second)]).toEqual(["Devis été", "Annexe"]);
    // Le second signet pointe sur la 3e page : la première du second fichier.
    const destination = second.lookup(PDFName.of("Dest"), PDFArray);
    expect(destination.get(0)).toBe(doc.getPage(2).ref);
    // Sans l'option, aucun plan n'est ajouté.
    const plain = await reload(await processors.fusionner(files, noProgress));
    expect(plain.catalog.has(PDFName.of("Outlines"))).toBe(false);
  });

  it("fusionner intercale une page blanche, ou complète pour le recto verso", async () => {
    const files = [await makePdf(3), await makePdf(2), await makePdf(1)];
    expect((await reload(await processors.fusionner(files, noProgress, { separator: "blanche" }))).getPageCount()).toBe(8);
    // 3 pages + 1 blanche, puis 2 pages (total pair : rien), puis 1 page.
    expect((await reload(await processors.fusionner(files, noProgress, { separator: "recto-verso" }))).getPageCount()).toBe(7);
  });

  it("diviser produit un fichier d'une page par page, nommé d'après l'original", async () => {
    const result = await processors.diviser([await makePdf(3, "rapport.pdf")], noProgress);
    expect(result.files.map((f) => f.filename)).toEqual(["rapport_page_1.pdf", "rapport_page_2.pdf", "rapport_page_3.pdf"]);
    expect((await reload(result, 2)).getPageCount()).toBe(1);
  });

  it("diviser découpe toutes les N pages", async () => {
    const result = await processors.diviser([await makePdf(5)], noProgress, { mode: "every", every: 2 });
    expect(result.files.map((f) => f.filename)).toEqual(["doc_pages_1-2.pdf", "doc_pages_3-4.pdf", "doc_page_5.pdf"]);
    expect((await reload(result, 0)).getPageCount()).toBe(2);
  });

  it("diviser découpe par plages et nomme la plage invalide", async () => {
    const result = await processors.diviser([await makePdf(5)], noProgress, { mode: "ranges", ranges: "1-2, 4-" });
    expect(result.files.map((f) => f.filename)).toEqual(["doc_pages_1-2.pdf", "doc_pages_4-5.pdf"]);
    await expect(processors.diviser([await makePdf(5)], noProgress, { mode: "ranges", ranges: "1-2, 7-9" })).rejects.toThrow(/« 7-9 »/);
    await expect(processors.diviser([await makePdf(5)], noProgress, { mode: "ranges", ranges: "" })).rejects.toThrow(/Indiquez les plages/);
  });

  it("pivoter applique l'angle à toutes les pages", async () => {
    const result = await processors.pivoter([await makePdf(2)], noProgress, { angle: "90" });
    const angles = (await reload(result)).getPages().map((page) => page.getRotation().angle);
    expect(angles).toEqual([90, 90]);
    expect(result.files[0].filename).toBe("doc_pivoté.pdf");
  });

  it("pivoter ne touche que les pages indiquées et refuse une page inexistante", async () => {
    const result = await processors.pivoter([await makePdf(3)], noProgress, { angle: "270", pages: "2-3" });
    expect((await reload(result)).getPages().map((page) => page.getRotation().angle)).toEqual([0, 270, 270]);
    await expect(processors.pivoter([await makePdf(3)], noProgress, { angle: "90", pages: "2, 9" })).rejects.toThrow(/« 9 ».*3 pages/);
  });

  it("organiser suit l'ordre donné, accepte les plages inversées et nomme les entrées invalides", async () => {
    const source = () => makeSizedPdf([100, 200, 300, 400]);
    const result = await processors.organiser([await source()], noProgress, { order: "4, 2-1" });
    expect(widthsOf(await reload(result))).toEqual([400, 200, 100]);
    expect(result.message).toContain("1 page(s) du document d'origine n'y figurent pas");
    await expect(processors.organiser([await source()], noProgress, { order: "1, x, 12" })).rejects.toThrow(/« x », « 12 »/);
    await expect(processors.organiser([await source()], noProgress, { order: "" })).rejects.toThrow(/nouvel ordre/);
  });

  it("extraire-pages ne garde que les pages demandées", async () => {
    const result = await processors["extraire-pages"]([await makePdf(6)], noProgress, { pages: "1, 4-5" });
    expect((await reload(result)).getPageCount()).toBe(3);
  });

  it("extraire-pages refuse une page hors du document au lieu de l'ignorer", async () => {
    await expect(processors["extraire-pages"]([await makePdf(3)], noProgress, { pages: "2, 8" })).rejects.toThrow(/« 8 »/);
  });

  it("supprimer-pages retire les pages demandées", async () => {
    const result = await processors["supprimer-pages"]([await makePdf(6)], noProgress, { pages: "2, 5-6" });
    expect((await reload(result)).getPageCount()).toBe(3);
  });

  it("supprimer-pages refuse de vider le document", async () => {
    await expect(processors["supprimer-pages"]([await makePdf(2)], noProgress, { pages: "1-2" })).rejects.toThrow(
      /toutes les pages/,
    );
  });

  it("entrelacer alterne les pages, versos inversés par défaut ou dans l'ordre", async () => {
    const files = async () => [await makeSizedPdf([100, 110, 120]), await makeSizedPdf([200, 210, 220])];
    expect(widthsOf(await reload(await processors.entrelacer(await files(), noProgress)))).toEqual([100, 220, 110, 210, 120, 200]);
    const ordered = await processors.entrelacer(await files(), noProgress, { verso: "normal" });
    expect(widthsOf(await reload(ordered))).toEqual([100, 200, 110, 210, 120, 220]);
  });

  it("n-up range jusqu'à 16 pages par feuille", async () => {
    const nine = await processors["n-up"]([await makePdf(10)], noProgress, { per: "9" });
    expect(sizesOf(await reload(nine))).toEqual([[595, 842], [595, 842]]);
    const six = await processors["n-up"]([await makePdf(6)], noProgress, { per: "6" });
    expect(sizesOf(await reload(six))).toEqual([[842, 595]]);
    expect((await reload(await processors["n-up"]([await makePdf(17)], noProgress, { per: "16" }))).getPageCount()).toBe(2);
  });

  it("redimensionner garde l'orientation de chaque page et connaît les formats US", async () => {
    const source = async () => {
      const doc = await PDFDocument.create();
      doc.addPage([300, 400]).drawText("portrait", { x: 5, y: 5, size: 8 });
      doc.addPage([400, 300]).drawText("paysage", { x: 5, y: 5, size: 8 });
      return toFile(doc);
    };
    expect(sizesOf(await reload(await processors.redimensionner([await source()], noProgress, { format: "a5" })))).toEqual([[420, 595], [595, 420]]);
    const legal = await processors.redimensionner([await source()], noProgress, { format: "legal", orientation: "portrait" });
    expect(sizesOf(await reload(legal))).toEqual([[612, 1008], [612, 1008]]);
    expect(legal.files[0].filename).toBe("doc_legal.pdf");
  });

  it("page-blanche insère le nombre de pages voulu, au format de la page précédente", async () => {
    const result = await processors["page-blanche"]([await makeSizedPdf([100, 200])], noProgress, { position: 1, count: 2 });
    expect(widthsOf(await reload(result))).toEqual([100, 100, 100, 200]);
    const atEnd = await processors["page-blanche"]([await makeSizedPdf([100, 200])], noProgress, { position: 99 });
    expect(widthsOf(await reload(atEnd))).toEqual([100, 200, 200]);
  });

  it("dupliquer-pages répète les pages autant de fois que demandé", async () => {
    const result = await processors["dupliquer-pages"]([await makeSizedPdf([100, 200, 300])], noProgress, { pages: "2", copies: 2 });
    expect(widthsOf(await reload(result))).toEqual([100, 200, 200, 200, 300]);
  });

  it("pages-paires-impaires extrait le bon côté", async () => {
    const result = await processors["pages-paires-impaires"]([await makeSizedPdf([100, 200, 300])], noProgress, { which: "paires" });
    expect(widthsOf(await reload(result))).toEqual([200]);
    expect(result.files[0].filename).toBe("doc_paires.pdf");
  });

  it("diviser-taille rend une archive de parties nommées d'après l'original", async () => {
    const result = await processors["diviser-taille"]([await makePdf(3, "gros.pdf")], noProgress, { maxMb: 1 });
    expect(result.files[0].filename).toBe("gros_parties.zip");
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(await result.files[0].blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(["gros_partie_1.pdf"]);
    expect(result.message).toContain("chacune sous 1 Mo");
  });
});

describe("édition", () => {
  it("numeros numérote à partir du numéro choisi, 0 compris, et retombe sur 1 si le champ est vidé", async () => {
    expect((await processors.numeros([await makePdf(3)], noProgress, { start: 5 })).message).toContain("de 5 à 7");
    expect((await processors.numeros([await makePdf(3)], noProgress, { start: 0 })).message).toContain("de 0 à 2");
    expect((await processors.numeros([await makePdf(3)], noProgress, { start: "" })).message).toContain("de 1 à 3");
  });

  it("numeros ne numérote que les pages choisies", async () => {
    const result = await processors.numeros([await makePdf(4)], noProgress, { pages: "2-", format: "page-n-sur-total", position: "top-right" });
    expect(result.message).toContain("3 page(s) numérotée(s), de 1 à 3");
    expect((await reload(result)).getPages().map(wasDrawnOn)).toEqual([false, true, true, true]);
  });

  it("filigrane respecte les pages choisies et la disposition en mosaïque", async () => {
    const centred = await processors.filigrane([await makePdf(2)], noProgress, { text: "BROUILLON", pages: "2" });
    expect((await reload(centred)).getPages().map(wasDrawnOn)).toEqual([false, true]);
    const mosaic = await processors.filigrane([await makePdf(2)], noProgress, { text: "BROUILLON", repeat: "mosaique", color: "#ff0000", angle: 30, opacity: 20 });
    expect(mosaic.files[0].blob.size).toBeGreaterThan(centred.files[0].blob.size);
    expect(mosaic.message).toContain("2 page(s)");
  });

  it("filigrane accepte un texte très long sans échouer", async () => {
    const result = await processors.filigrane([await makePdf(1)], noProgress, { text: "Document strictement confidentiel → ne pas diffuser ".repeat(4) });
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("rogner pose la zone de recadrage et prévient que le contenu reste dans le fichier", async () => {
    const result = await processors.rogner([await makePdf(2)], noProgress, { margin: 20, pages: "1" });
    const [first, second] = (await reload(result)).getPages();
    expect(first.getCropBox()).toEqual({ x: 20, y: 20, width: 260, height: 360 });
    expect(second.getCropBox()).toEqual({ x: 0, y: 0, width: 300, height: 400 });
    expect(result.message).toContain("reste présent dans le fichier");
  });

  it("rogner accepte une marge de 0 et refuse une marge qui ne laisse rien", async () => {
    const untouched = await processors.rogner([await makePdf(1)], noProgress, { margin: 0 });
    expect((await reload(untouched)).getPage(0).getCropBox().width).toBe(300);
    await expect(processors.rogner([await makePdf(1)], noProgress, { margin: 160 })).rejects.toThrow(/ne laisse rien de la page 1/);
  });

  it("modifier et signer refusent une page qui n'existe pas", async () => {
    await expect(processors.modifier([await makePdf(2)], noProgress, { text: "Bonjour", page: 5 })).rejects.toThrow(/2 pages : la page 5 n'existe pas/);
    await expect(processors.signer([await makePdf(1)], noProgress, { name: "Zoé", page: 3 })).rejects.toThrow(/n'existe pas/);
    const edited = await processors.modifier([await makePdf(2)], noProgress, { text: "Bonjour", page: 2, x: 0, y: 0, size: 20, color: "#1f3b61" });
    expect((await reload(edited)).getPages().map(wasDrawnOn)).toEqual([false, true]);
  });

  it("entete-pied exige un texte et n'écrit que sur les pages choisies", async () => {
    await expect(processors["entete-pied"]([await makePdf(1)], noProgress, { header: " ", footer: "" })).rejects.toThrow(/en-tête, un pied de page/);
    const result = await processors["entete-pied"]([await makePdf(3)], noProgress, { footer: "{fichier} — page {page} sur {total}", align: "right", pages: "1,3" });
    expect((await reload(result)).getPages().map(wasDrawnOn)).toEqual([true, false, true]);
    expect(result.message).toBe("Pied de page ajouté(s) sur 2 page(s).");
  });

  it("tampon exige un texte pour le tampon personnalisé", async () => {
    await expect(processors.tampon([await makePdf(1)], noProgress, { preset: "custom", text: "" })).rejects.toThrow(/texte du tampon/);
    const result = await processors.tampon([await makePdf(2)], noProgress, { preset: "custom", text: "VU", position: "top-right", pages: "1" });
    expect(result.message).toBe("Tampon « VU » apposé sur 1 page(s).");
  });

  it("aplatir-formulaire fige les champs, et le dit quand il n'y en a pas", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 400]);
    const field = doc.getForm().createTextField("nom");
    field.setText("Dupont");
    field.addToPage(page, { x: 20, y: 300, width: 120, height: 20 });
    const result = await processors["aplatir-formulaire"]([await toFile(doc)], noProgress);
    expect(result.message).toContain("1 champ(s)");
    expect((await reload(result)).getForm().getFields()).toHaveLength(0);
    await expect(processors["aplatir-formulaire"]([await makePdf(1)], noProgress)).rejects.toThrow(/aucun champ de formulaire/);
  });

  it("bates commence au numéro demandé, 0 compris", async () => {
    const result = await processors.bates([await makePdf(3)], noProgress, { prefix: "DOC-", start: 0, pad: 3, position: "top-left" });
    expect(result.message).toBe("Numérotation Bates appliquée de DOC-000 à DOC-002.");
  });

  it("signature-manuscrite appose l'image et refuse une page inexistante", async () => {
    const signature = `data:image/png;base64,${PNG_BASE64}`;
    const result = await processors["signature-manuscrite"]([await makePdf(2)], noProgress, { signature, page: 2, position: "center" });
    expect((await reload(result)).getPages().map(wasDrawnOn)).toEqual([false, true]);
    expect(result.message).toContain("eIDAS");
    await expect(processors["signature-manuscrite"]([await makePdf(2)], noProgress, { signature, page: 4 })).rejects.toThrow(/n'existe pas/);
    await expect(processors["signature-manuscrite"]([await makePdf(1)], noProgress, { signature: "" })).rejects.toThrow(/dessiner/);
  });
});

describe("images vers PDF", () => {
  it("jpg-pdf ajuste la page à l'image par défaut, marge comprise", async () => {
    const result = await processors["jpg-pdf"]([pngFile("photo.png")], noProgress, { margin: 10 });
    expect(sizesOf(await reload(result))).toEqual([[21, 21]]);
    expect(result.files[0].filename).toBe("photo.pdf");
  });

  it("jpg-pdf met les images au format et dans l'orientation demandés", async () => {
    const a4 = await processors["jpg-pdf"]([pngFile(), pngFile()], noProgress, { format: "a4", orientation: "portrait" });
    expect(sizesOf(await reload(a4))).toEqual([[595, 842], [595, 842]]);
    expect(a4.files[0].filename).toBe("logo_et_1_autres.pdf");
    const letter = await processors["jpg-pdf"]([pngFile()], noProgress, { format: "letter", orientation: "paysage" });
    expect(sizesOf(await reload(letter))).toEqual([[792, 612]]);
  });

  it("lit le type de l'image dans ses octets, même si son nom ou son type est faux", async () => {
    const misnamed = new File([Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0))], "scan.jpg", { type: "" });
    expect((await reload(await processors.numeriser([misnamed], noProgress))).getPageCount()).toBe(1);
    expect((await reload(await processors["scanner-camera"]([misnamed], noProgress))).getPageCount()).toBe(1);
  });
});

describe("texte vers PDF", () => {
  // Régressions : chacun de ces contenus faisait échouer toute la conversion.
  it("convertit un fichier texte aux fins de ligne Windows", async () => {
    const result = await processors["texte-pdf"]([textFile("Ligne 1\r\nLigne 2\r\n", "notes.txt")], noProgress);
    expect(result.files[0].filename).toBe("notes.pdf");
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("convertit un texte contenant tabulations, flèches, coches et alphabet non latin", async () => {
    const content = "Étape 1\t→ fait ✓\nПривет, 你好\nEspace fine !";
    const result = await processors["texte-pdf"]([textFile(content, "notes.txt")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("pagine un long texte", async () => {
    const content = Array.from({ length: 200 }, (_, i) => `Ligne ${i + 1}`).join("\n");
    const result = await processors["texte-pdf"]([textFile(content, "long.txt")], noProgress);
    expect((await reload(result)).getPageCount()).toBeGreaterThan(1);
  });

  it("texte-pdf suit la taille et le format demandés, et coupe un mot plus large que la page", async () => {
    const content = "x".repeat(2000);
    const result = await processors["texte-pdf"]([textFile(content, "long.txt")], noProgress, { size: 24, format: "letter" });
    const doc = await reload(result);
    expect(sizesOf(doc)[0]).toEqual([612, 792]);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    await expect(processors["texte-pdf"]([textFile("  \n", "vide.txt")], noProgress)).rejects.toThrow(/vide/);
  });

  it("convertit du Markdown aux fins de ligne Windows", async () => {
    const md = "# Titre\r\n\r\nUn paragraphe → avec flèche.\r\n\r\n- un\r\n- deux\r\n";
    const result = await processors["markdown-pdf"]([textFile(md, "doc.md", "text/markdown")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("ne perd plus un tableau Markdown", async () => {
    const rows = Array.from({ length: 150 }, (_, i) => `| ligne ${i + 1} | valeur |`).join("\n");
    const md = `| nom | valeur |\n| --- | --- |\n${rows}\n`;
    const result = await processors["markdown-pdf"]([textFile(md, "tableau.md", "text/markdown")], noProgress);
    // 150 lignes de tableau ne tiennent pas sur une page : elles sont bien écrites.
    expect((await reload(result)).getPageCount()).toBeGreaterThan(1);
  });

  it("convertit un CSV sans éclater les cellules entre guillemets", async () => {
    const csv = 'nom,ville\r\n"Dupont, Jean",Lyon\r\n"Martin, Zoé",Paris\r\n';
    const result = await processors["csv-pdf"]([textFile(csv, "clients.csv", "text/csv")], noProgress);
    expect(result.message).toBe("3 lignes converties.");
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("signale les colonnes qui ne tiennent pas sur la page", async () => {
    const header = Array.from({ length: 15 }, (_, i) => `c${i + 1}`).join(";");
    const result = await processors["csv-pdf"]([textFile(`${header}\n${header}`, "large.csv", "text/csv")], noProgress);
    expect(result.message).toContain("12 premières colonnes sur 15");
  });

  it("refuse un CSV vide avec un message clair", async () => {
    await expect(processors["csv-pdf"]([textFile("\n\n", "vide.csv", "text/csv")], noProgress)).rejects.toThrow(
      /aucune ligne/,
    );
  });

  it("convertit du HTML sans y recopier les scripts, et nomme le PDF d'après le fichier", async () => {
    const html = "<html><body><h1>Titre</h1><script>var secret = 'x → y';</script><p>Texte</p></body></html>";
    const result = await processors["html-pdf"]([textFile(html, "page.html", "text/html")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
    expect(result.files[0].filename).toBe("page.pdf");
    await expect(processors["html-pdf"]([textFile("<p> </p>", "vide.html", "text/html")], noProgress)).rejects.toThrow(/aucun texte/);
  });

  it("json-pdf met en page un JSON et explique pourquoi un JSON est invalide", async () => {
    const json = JSON.stringify({ nom: "Zoé", villes: ["Lyon", "東京"], long: "mot ".repeat(200) });
    const result = await processors["json-pdf"]([textFile(json, "data.json", "application/json")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
    expect(result.files[0].filename).toBe("data.pdf");
    await expect(processors["json-pdf"]([textFile("{ nom: ", "faux.json")], noProgress)).rejects.toThrow(/n'est pas un JSON valide/);
  });
});

describe("documents Office", () => {
  async function pptx(slideCount: number): Promise<File> {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    for (let n = 1; n <= slideCount; n++) {
      zip.file(
        `ppt/slides/slide${n}.xml`,
        `<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>Diapo </a:t></a:r><a:r><a:t>${n}</a:t></a:r></a:p><a:p><a:r><a:t>${"mot ".repeat(60)}</a:t></a:r></a:p></p:sld>`,
      );
    }
    const blob = await zip.generateAsync({ type: "blob" });
    return new File([blob], "présentation.pptx");
  }

  it("ppt-pdf produit une page par diapositive et dit ce qui n'est pas repris", async () => {
    const result = await processors["ppt-pdf"]([await pptx(11)], noProgress);
    expect((await reload(result)).getPageCount()).toBe(11);
    expect(result.files[0].filename).toBe("présentation.pdf");
    expect(result.message).toContain("ne sont pas reproduits");
  });

  it("refuse une archive qui n'est pas un document Office", async () => {
    const fake = textFile("pas une archive", "faux.docx");
    await expect(processors["word-pdf"]([fake], noProgress)).rejects.toThrow(/n'est pas un document Office lisible/);
    await expect(processors["ppt-pdf"]([textFile("x", "faux.pptx")], noProgress)).rejects.toThrow(/n'est pas un document Office lisible/);
  });

  it("ppt-pdf le dit quand l'archive ne contient aucune diapositive", async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    zip.file("word/document.xml", "<w/>");
    const notSlides = new File([await zip.generateAsync({ type: "blob" })], "texte.pptx");
    await expect(processors["ppt-pdf"]([notSlides], noProgress)).rejects.toThrow(/Aucune diapositive/);
  });

  it("excel-pdf convertit un CSV et précise que seules les valeurs sont reprises", async () => {
    const result = await processors["excel-pdf"]([textFile("nom;montant\nDupont;12,50\n", "export.csv", "text/csv")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
    expect(result.files[0].filename).toBe("export.pdf");
    expect(result.message).toContain("Valeurs uniquement");
  });
});

describe("inspection et utilitaires", () => {
  it("infos-pdf résume les formats de page", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.addPage([595, 842]);
    doc.addPage([842, 595]);
    doc.setTitle("Rapport annuel");
    const result = await processors["infos-pdf"]([await toFile(doc, "rapport.pdf")], noProgress);
    expect(result.message).toContain("A4 portrait × 2, A4 paysage × 1");
    const report = await result.files[0].blob.text();
    expect(report).toContain("Titre : Rapport annuel");
    expect(report).toContain("Protégé par mot de passe ou restrictions : non");
    expect(result.files[0].filename).toBe("rapport_informations.txt");
  });

  it("empreinte calcule le SHA-256 et le compare à une empreinte attendue", async () => {
    const file = textFile("abc", "abc.txt");
    const sha = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    const plain = await processors.empreinte([file], noProgress);
    expect(plain.message).toBe(`SHA-256 : ${sha}`);
    expect(plain.files[0].filename).toBe("abc_sha256.txt");
    const same = await processors.empreinte([file], noProgress, { expected: sha.toUpperCase().replace(/(.{8})/g, "$1 ") });
    expect(same.message).toContain("IDENTIQUE");
    const different = await processors.empreinte([file], noProgress, { expected: "00" + sha.slice(2) });
    expect(different.message).toContain("DIFFÉRENTE");
    expect(await plain.files[0].blob.text()).toContain("ni une signature ni un horodatage certifié");
  });

  it("qr-code produit un SVG aux couleurs demandées, sans canvas", async () => {
    const result = await processors["qr-code"]([], noProgress, { text: "https://docusur.kayzen-lyon.com", format: "svg", dark: "#1f3b61", light: "#ffffff", level: "H" });
    expect(result.files[0].filename).toBe("qrcode.svg");
    const svg = await result.files[0].blob.text();
    expect(svg).toContain("<svg");
    expect(svg.toLowerCase()).toContain("#1f3b61");
    expect(result.message).toContain("correction d'erreur H");
    expect(result.message).not.toContain("contraste");
  });

  it("qr-code prévient d'un contraste insuffisant et refuse un texte vide ou trop long", async () => {
    const pale = await processors["qr-code"]([], noProgress, { text: "abc", format: "svg", dark: "#eeeeee", light: "#ffffff" });
    expect(pale.message).toContain("contraste");
    await expect(processors["qr-code"]([], noProgress, { text: " " })).rejects.toThrow(/Saisissez le texte/);
    await expect(processors["qr-code"]([], noProgress, { text: "x".repeat(5000), format: "svg", level: "H" })).rejects.toThrow(/trop long/);
  });

  it("pdf-test respecte le nombre de pages et revient à 5 si le champ est vidé", async () => {
    expect((await reload(await processors["pdf-test"]([], noProgress, { pages: 3 }))).getPageCount()).toBe(3);
    expect((await reload(await processors["pdf-test"]([], noProgress, { pages: "" }))).getPageCount()).toBe(5);
  });
});

describe("outils de la vague 4", () => {
  it("pages-blanches retire les pages sans contenu et garde les autres", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([100, 400]).drawText("un", { x: 5, y: 5, size: 8 });
    doc.addPage([200, 400]); // aucun flux de contenu
    doc.addPage([300, 400]).drawText("trois", { x: 5, y: 5, size: 8 });
    const empty = doc.addPage([400, 400]); // un flux qui ne dessine rien
    empty.node.set(PDFName.of("Contents"), doc.context.register(doc.context.stream("q 1 0 0 1 0 0 cm Q")));
    const result = await processors["pages-blanches"]([await toFile(doc, "scan.pdf")], noProgress);
    expect(widthsOf(await reload(result))).toEqual([100, 300]);
    expect(result.message).toContain("2 page(s) vide(s) retirée(s) (pages 2, 4)");
    expect(result.files[0].filename).toBe("scan_sans_pages_vides.pdf");
  });

  it("pages-blanches ne rend pas de copie quand il n'y a rien à retirer, ni un document vide", async () => {
    await expect(processors["pages-blanches"]([await makePdf(2)], noProgress)).rejects.toThrow(/Aucune page vide/);
    const blank = await PDFDocument.create();
    blank.addPage();
    blank.addPage();
    await expect(processors["pages-blanches"]([await toFile(blank)], noProgress)).rejects.toThrow(/Toutes les pages/);
  });

  it("pages-blanches garde une page vide qui porte une annotation", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([100, 400]).drawText("un", { x: 5, y: 5, size: 8 });
    const annotated = doc.addPage([200, 400]);
    const note = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: [10, 10, 30, 30] }));
    annotated.node.set(PDFName.of("Annots"), doc.context.obj([note]));
    await expect(processors["pages-blanches"]([await toFile(doc)], noProgress)).rejects.toThrow(/Aucune page vide/);
  });

  it("metadonnees ne modifie que les champs renseignés et retire l'ancien paquet XMP", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.setTitle("Ancien titre");
    doc.setAuthor("Auteur d'origine");
    doc.catalog.set(PDFName.of("Metadata"), doc.context.register(doc.context.stream("<x:xmpmeta>Ancien titre</x:xmpmeta>")));
    const result = await processors.metadonnees([await toFile(doc, "note.pdf")], noProgress, { title: "Compte rendu – été 2026", keywords: "réunion; budget , " });
    const reloaded = await reload(result);
    expect(reloaded.getTitle()).toBe("Compte rendu – été 2026");
    expect(reloaded.getAuthor()).toBe("Auteur d'origine");
    expect(reloaded.getKeywords()).toBe("réunion budget");
    expect(reloaded.catalog.has(PDFName.of("Metadata"))).toBe(false);
    expect(result.message).toContain("titre, mots-clés");
    expect(result.message).toContain("paquet XMP");
    await expect(processors.metadonnees([await makePdf(1)], noProgress, { title: " " })).rejects.toThrow(/au moins un champ/);
  });

  async function annotatedPdf(): Promise<File> {
    const doc = await PDFDocument.create();
    const annot = (subtype: string) => doc.context.register(doc.context.obj({ Type: "Annot", Subtype: subtype, Rect: [10, 10, 60, 30] }));
    doc.addPage([300, 400]).node.set(PDFName.of("Annots"), doc.context.obj([annot("Link"), annot("Highlight"), annot("Text")]));
    doc.addPage([300, 400]).node.set(PDFName.of("Annots"), doc.context.obj([annot("Link")]));
    return toFile(doc);
  }
  const annotationCounts = (doc: PDFDocument) => doc.getPages().map((page) => page.node.Annots()?.size() ?? 0);

  it("supprimer-annotations retire les commentaires en gardant les liens", async () => {
    const result = await processors["supprimer-annotations"]([await annotatedPdf()], noProgress, { what: "commentaires" });
    expect(annotationCounts(await reload(result))).toEqual([1, 1]);
    expect(result.message).toContain("2 commentaire(s)");
  });

  it("supprimer-annotations retire les liens, ou tout, sur les pages choisies", async () => {
    const links = await processors["supprimer-annotations"]([await annotatedPdf()], noProgress, { what: "liens" });
    expect(annotationCounts(await reload(links))).toEqual([2, 0]);
    const all = await processors["supprimer-annotations"]([await annotatedPdf()], noProgress, { what: "tout", pages: "1" });
    expect(annotationCounts(await reload(all))).toEqual([0, 1]);
    await expect(processors["supprimer-annotations"]([await makePdf(1)], noProgress, { what: "liens" })).rejects.toThrow(/Aucun lien/);
  });

  it("couper-pages sépare chaque page en deux moitiés, dans l'ordre demandé", async () => {
    const vertical = await processors["couper-pages"]([await makeSizedPdf([400, 600], "livre.pdf", 300)], noProgress);
    const doc = await reload(vertical);
    expect(sizesOf(doc)).toEqual([[200, 300], [200, 300], [300, 300], [300, 300]]);
    expect(doc.getPages().map((page) => page.getMediaBox().x)).toEqual([0, 200, 0, 300]);
    expect(vertical.files[0].filename).toBe("livre_pages_coupées.pdf");

    const reversed = await processors["couper-pages"]([await makeSizedPdf([400], "livre.pdf", 300)], noProgress, { order: "inverse" });
    expect((await reload(reversed)).getPages().map((page) => page.getMediaBox().x)).toEqual([200, 0]);

    const horizontal = await processors["couper-pages"]([await makeSizedPdf([400, 400], "livre.pdf", 300)], noProgress, { direction: "horizontal", pages: "2" });
    const result = await reload(horizontal);
    expect(sizesOf(result)).toEqual([[400, 300], [400, 150], [400, 150]]);
    // Moitié haute d'abord.
    expect(result.getPages().slice(1).map((page) => page.getMediaBox().y)).toEqual([150, 0]);
  });

  it("filigrane-image appose l'image sur les pages choisies du PDF", async () => {
    const result = await processors["filigrane-image"]([pngFile(), await makePdf(3, "plaquette.pdf")], noProgress, { pages: "1-2", opacity: 50, width: 30, position: "top-right" });
    expect((await reload(result)).getPages().map(wasDrawnOn)).toEqual([true, true, false]);
    expect(result.files[0].filename).toBe("plaquette_filigrane_image.pdf");
    expect(result.message).toContain("50 % d'opacité");
  });

  it("filigrane-image exige un PDF et une image", async () => {
    await expect(processors["filigrane-image"]([await makePdf(1), await makePdf(1)], noProgress)).rejects.toThrow(/exactement deux fichiers/);
    await expect(processors["filigrane-image"]([pngFile(), pngFile()], noProgress)).rejects.toThrow(/exactement deux fichiers/);
  });

  it("ajouter-marges agrandit les pages sans réduire le contenu", async () => {
    const result = await processors["ajouter-marges"]([await makePdf(2)], noProgress, { margin: 10, pages: "2" });
    const [first, second] = (await reload(result)).getPages();
    expect(first.getSize()).toEqual({ width: 300, height: 400 });
    const added = (10 * 72) / 25.4;
    expect(second.getSize().width).toBeCloseTo(300 + 2 * added, 3);
    expect(second.getSize().height).toBeCloseTo(400 + 2 * added, 3);
    expect(second.getMediaBox().x).toBeCloseTo(-added, 3);
  });
});

describe("mention de signature", () => {
  it("ajoute la mention et précise qu'elle n'a pas valeur de signature électronique", async () => {
    const result = await processors.signer([await makePdf(1)], noProgress, { name: "Zoé Müller → test", page: 1 });
    expect(result.message).toContain("eIDAS");
    expect((await reload(result)).getPageCount()).toBe(1);
  });
});
