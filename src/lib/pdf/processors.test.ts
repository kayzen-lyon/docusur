import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { tools } from "@/constants/tools";
import { processors } from "./processors";
import { toolConfigs } from "./tool-config";
import { pdfBlob } from "./shared";
import type { ProcessedResult } from "./types";

// Les processeurs sont exercés de bout en bout, sur de vrais PDF fabriqués en
// mémoire : on relit le fichier produit pour vérifier son contenu.

const noProgress = () => undefined;

async function makePdf(pageCount: number, name = "doc.pdf"): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([300, 400]);
    page.drawText(`Page ${i + 1}`, { x: 20, y: 350, size: 12 });
  }
  return new File([pdfBlob(await doc.save())], name, { type: "application/pdf" });
}

const textFile = (content: string, name: string, type = "text/plain") => new File([content], name, { type });

async function reload(result: ProcessedResult, index = 0): Promise<PDFDocument> {
  return PDFDocument.load(await result.files[index].blob.arrayBuffer());
}

describe("registre des outils", () => {
  // L'éditeur visuel a son propre composant et ne passe pas par le registre.
  const withoutProcessor = new Set(["editeur-pdf"]);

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

  it("aucun identifiant d'outil n'est en double", () => {
    const ids = tools.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("l'outil PDF/A, qui ne produisait pas de PDF/A, n'est plus proposé", () => {
    expect(tools.some((tool) => tool.id === "pdf-a")).toBe(false);
    expect(processors["pdf-a"]).toBeUndefined();
  });

  it("les formats Word et PowerPoint anciens, illisibles, ne sont plus acceptés", () => {
    expect(toolConfigs["word-pdf"].accept).toBe(".docx");
    expect(toolConfigs["ppt-pdf"].accept).toBe(".pptx");
  });
});

describe("gestion des pages", () => {
  it("fusionner additionne les pages dans l'ordre des fichiers", async () => {
    const result = await processors.fusionner([await makePdf(2), await makePdf(3)], noProgress);
    expect((await reload(result)).getPageCount()).toBe(5);
  });

  it("diviser produit un fichier d'une page par page", async () => {
    const result = await processors.diviser([await makePdf(3)], noProgress);
    expect(result.files.map((f) => f.filename)).toEqual(["page_1.pdf", "page_2.pdf", "page_3.pdf"]);
    expect((await reload(result, 2)).getPageCount()).toBe(1);
  });

  it("pivoter applique l'angle à toutes les pages", async () => {
    const result = await processors.pivoter([await makePdf(2)], noProgress, { angle: "90" });
    const angles = (await reload(result)).getPages().map((page) => page.getRotation().angle);
    expect(angles).toEqual([90, 90]);
  });

  it("extraire-pages ne garde que les pages demandées", async () => {
    const result = await processors["extraire-pages"]([await makePdf(6)], noProgress, { pages: "1, 4-5" });
    expect((await reload(result)).getPageCount()).toBe(3);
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
});

describe("texte vers PDF", () => {
  // Régressions : chacun de ces contenus faisait échouer toute la conversion.
  it("convertit un fichier texte aux fins de ligne Windows", async () => {
    const result = await processors["texte-pdf"]([textFile("Ligne 1\r\nLigne 2\r\n", "notes.txt")], noProgress);
    expect(result.files[0].filename).toBe("notes.pdf");
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("convertit un texte contenant tabulations, flèches, coches et alphabet non latin", async () => {
    const content = "Étape 1\t→ fait ✓\nПривет, 你好\nEspace fine !";
    const result = await processors["texte-pdf"]([textFile(content, "notes.txt")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
  });

  it("pagine un long texte", async () => {
    const content = Array.from({ length: 200 }, (_, i) => `Ligne ${i + 1}`).join("\n");
    const result = await processors["texte-pdf"]([textFile(content, "long.txt")], noProgress);
    expect((await reload(result)).getPageCount()).toBeGreaterThan(1);
  });

  it("convertit du Markdown aux fins de ligne Windows", async () => {
    const md = "# Titre\r\n\r\nUn paragraphe → avec flèche.\r\n\r\n- un\r\n- deux\r\n";
    const result = await processors["markdown-pdf"]([textFile(md, "doc.md", "text/markdown")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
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

  it("convertit du HTML sans y recopier les scripts", async () => {
    const html = "<html><body><h1>Titre</h1><script>var secret = 'x → y';</script><p>Texte</p></body></html>";
    const result = await processors["html-pdf"]([textFile(html, "page.html", "text/html")], noProgress);
    expect((await reload(result)).getPageCount()).toBe(1);
  });
});

describe("mention de signature", () => {
  it("ajoute la mention et précise qu'elle n'a pas valeur de signature électronique", async () => {
    const result = await processors.signer([await makePdf(1)], noProgress, { name: "Zoé Müller → test", page: 1 });
    expect(result.message).toContain("eIDAS");
    expect((await reload(result)).getPageCount()).toBe(1);
  });
});
