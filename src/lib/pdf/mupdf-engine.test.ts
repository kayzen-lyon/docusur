import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName } from "pdf-lib";
import { openPdf, redactTerms, savePdf } from "./mupdf-engine";

// Le moteur MuPDF (WebAssembly) est exercé pour de bon : on fabrique un PDF
// avec pdf-lib, on le caviarde, puis on relit le texte du fichier produit.

async function pdfWith(lines: string[], size = 12): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  lines.forEach((line, i) => {
    // Assez d'espace entre les mots : un bloc de caviardage ne touche pas ses voisins.
    page.drawText(line, { x: 20 + (i % 5) * 115, y: 780 - Math.floor(i / 5) * (size * 1.6), size });
  });
  return doc.save();
}

async function textOf(bytes: Uint8Array): Promise<string> {
  const doc = await openPdf(bytes);
  try {
    let text = "";
    for (let i = 0; i < doc.countPages(); i++) {
      const page = doc.loadPage(i);
      const structured = page.toStructuredText("");
      text += structured.asText();
      structured.destroy();
      page.destroy();
    }
    return text;
  } finally {
    doc.destroy();
  }
}

describe("caviardage MuPDF", () => {
  it("supprime réellement le texte recherché et garde le reste", async () => {
    const doc = await openPdf(await pdfWith(["Dossier", "SECRET-42", "public"]));
    const report = await redactTerms(doc, ["SECRET-42"]);
    const result = savePdf(doc, "garbage=compact");
    doc.destroy();

    expect(report).toEqual({ hits: 1, incomplete: false });
    const text = await textOf(result);
    expect(text).not.toContain("SECRET");
    expect(text).toContain("Dossier");
    expect(text).toContain("public");
  });

  it("ne laisse aucune occurrence au-delà du plafond de 500 résultats par recherche", async () => {
    const doc = await openPdf(await pdfWith(Array.from({ length: 620 }, () => "ZQX7"), 3.5));
    const report = await redactTerms(doc, ["ZQX7"]);
    const result = savePdf(doc, "garbage=compact");
    doc.destroy();

    // Une seule recherche en rend 500 au plus : il a fallu une seconde passe.
    expect(report.hits).toBeGreaterThan(500);
    expect(report.incomplete).toBe(false);
    expect(await textOf(result)).not.toContain("ZQX7");
  });

  it("censure un terme quelles que soient ses majuscules", async () => {
    const doc = await openPdf(await pdfWith(["Dupont", "DUPONT", "dupont", "voisin"]));
    const report = await redactTerms(doc, ["dupont"]);
    const result = savePdf(doc, "garbage=compact");
    doc.destroy();

    expect(report.incomplete).toBe(false);
    const text = await textOf(result);
    expect(text).not.toMatch(/dupont/i);
    expect(text).toContain("voisin");
  });

  it("ne signale rien quand le terme est absent", async () => {
    const doc = await openPdf(await pdfWith(["Bonjour"]));
    const pages: number[] = [];
    const report = await redactTerms(doc, ["introuvable"], (index) => { pages.push(index); });
    doc.destroy();
    expect(report).toEqual({ hits: 0, incomplete: false });
    expect(pages).toEqual([0]);
  });

  it("savePdf rend des octets indépendants de la mémoire du moteur", async () => {
    const doc = await openPdf(await pdfWith(["Copie"]));
    const bytes = savePdf(doc);
    doc.destroy();
    const reloaded = await PDFDocument.load(bytes);
    expect(reloaded.getPageCount()).toBe(1);
    expect(reloaded.catalog.has(PDFName.of("Pages"))).toBe(true);
  });
});
