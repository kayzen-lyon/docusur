import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PDFDocument, PDFName } from "pdf-lib";
import { processors } from "./processors";
import { ENCRYPTED_PDF_MESSAGE, looksEncrypted, pdfBlob } from "./shared";
import type { ProcessedResult } from "./types";

// Les moteurs WebAssembly (qpdf, MuPDF) tournent ici pour de bon. Le navigateur
// charge qpdf.wasm par fetch : on le sert depuis node_modules, rien d'autre.

const noProgress = () => undefined;

beforeAll(() => {
  const wasm = readFileSync(resolve(process.cwd(), "node_modules/@jspawn/qpdf-wasm/qpdf.wasm"));
  vi.stubGlobal("fetch", async (input: unknown) => {
    if (String(input).includes("qpdf.wasm")) {
      return new Response(wasm, { headers: { "content-type": "application/wasm" } });
    }
    throw new Error("Requête réseau inattendue pendant un test : " + String(input));
  });
});

async function makePdf(lines: string[], name = "contrat.pdf", setup?: (doc: PDFDocument) => void): Promise<File> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 500]);
  lines.forEach((line, i) => page.drawText(line, { x: 30, y: 440 - i * 40, size: 14 }));
  setup?.(doc);
  return new File([pdfBlob(await doc.save())], name, { type: "application/pdf" });
}

const bytesOf = async (result: ProcessedResult, index = 0) => new Uint8Array(await result.files[index].blob.arrayBuffer());
const asFile = async (result: ProcessedResult, name = "resultat.pdf") =>
  new File([result.files[0].blob], name, { type: "application/pdf" });

describe("protéger et déverrouiller (qpdf)", () => {
  it("chiffre le PDF, qui ne s'ouvre plus sans mot de passe", async () => {
    const result = await processors.proteger([await makePdf(["Confidentiel"])], noProgress, { password: "Tr0ub4dour&3xyz" });
    expect(result.files[0].filename).toBe("contrat_protégé.pdf");
    expect(looksEncrypted(await bytesOf(result))).toBe(true);
    await expect(PDFDocument.load(await bytesOf(result))).rejects.toThrow(/encrypted/);
    expect(result.message).not.toContain("faible");
  });

  it("signale un mot de passe faible sans refuser le chiffrement", async () => {
    const result = await processors.proteger([await makePdf(["x"])], noProgress, { password: "abc" });
    expect(result.message).toContain("Mot de passe faible");
  });

  it("déverrouille avec le bon mot de passe et refuse le mauvais", async () => {
    const locked = await asFile(await processors.proteger([await makePdf(["Bonjour"])], noProgress, { password: "sésame 42" }));
    await expect(processors.deverrouiller([locked], noProgress, { password: "faux" })).rejects.toThrow(/Mot de passe incorrect/);
    await expect(processors.deverrouiller([locked], noProgress, {})).rejects.toThrow(/demande un mot de passe/);

    const unlocked = await processors.deverrouiller([locked], noProgress, { password: "sésame 42" });
    expect(looksEncrypted(await bytesOf(unlocked))).toBe(false);
    expect((await PDFDocument.load(await bytesOf(unlocked))).getPageCount()).toBe(1);
    expect(unlocked.message).toContain("sans mot de passe");
  });

  it("applique les restrictions avec un mot de passe propriétaire, retirables sans mot de passe d'ouverture… vide", async () => {
    const result = await processors.proteger([await makePdf(["Bonjour"])], noProgress, {
      password: "ouverture-1234", ownerPassword: "proprietaire-5678", allowPrint: "non", allowCopy: "non", allowModify: "oui",
    });
    expect(result.message).toContain("impression, copie du texte");
    expect(result.message).toContain("dépend du lecteur PDF");
    // Le mot de passe propriétaire ouvre aussi le fichier.
    const unlocked = await processors.deverrouiller([await asFile(result)], noProgress, { password: "proprietaire-5678" });
    expect(looksEncrypted(await bytesOf(unlocked))).toBe(false);
  });

  it("refuse des restrictions sans mot de passe propriétaire distinct", async () => {
    await expect(
      processors.proteger([await makePdf(["x"])], noProgress, { password: "abcdefgh1", allowPrint: "non" }),
    ).rejects.toThrow(/mot de passe propriétaire différent/);
  });

  it("refuse un mot de passe commençant par un tiret au lieu d'échouer obscurément", async () => {
    await expect(processors.proteger([await makePdf(["x"])], noProgress, { password: "-secret" })).rejects.toThrow(/tiret/);
  });

  it("dit qu'un PDF déjà protégé doit d'abord être déverrouillé", async () => {
    const locked = await asFile(await processors.proteger([await makePdf(["x"])], noProgress, { password: "premier-mdp-1" }));
    await expect(processors.proteger([locked], noProgress, { password: "second-mdp-2" })).rejects.toThrow(/déjà protégé/);
  });

  it("rend un message clair pour un fichier qui n'est pas un PDF", async () => {
    const fake = new File(["ceci n'est pas un PDF"], "faux.pdf", { type: "application/pdf" });
    await expect(processors.proteger([fake], noProgress, { password: "abcdefgh1" })).rejects.toThrow(/pas un PDF valide/);
    await expect(processors.deverrouiller([fake], noProgress, {})).rejects.toThrow(/pas un PDF valide/);
  });

  it("signale qu'un PDF non protégé n'avait rien à déverrouiller", async () => {
    const result = await processors.deverrouiller([await makePdf(["libre"])], noProgress, {});
    expect(result.message).toContain("Aucune protection détectée");
  });

  it("les autres outils nomment un PDF chiffré au lieu d'échouer en anglais", async () => {
    const locked = await asFile(await processors.proteger([await makePdf(["x"])], noProgress, { password: "abcdefgh1" }), "verrou.pdf");
    await expect(processors.pivoter([locked], noProgress, { angle: "90" })).rejects.toThrow(ENCRYPTED_PDF_MESSAGE);
    await expect(processors.pivoter([locked], noProgress, { angle: "90" })).rejects.toThrow(/verrou\.pdf/);
    await expect(processors.censurer([locked], noProgress, { searchText: "x" })).rejects.toThrow(/protégé par mot de passe/);
    await expect(processors.compresser([locked], noProgress, { level: "sans-perte" })).rejects.toThrow(/protégé par mot de passe/);
  });
});

describe("compresser sans perte (qpdf)", () => {
  it("rend un PDF lisible, ou l'original s'il n'y a aucun gain", async () => {
    const source = await makePdf(Array.from({ length: 8 }, (_, i) => `Ligne ${i + 1} — texte répété, texte répété, texte répété`));
    const result = await processors.compresser([source], noProgress, { level: "sans-perte" });
    expect((await PDFDocument.load(await bytesOf(result))).getPageCount()).toBe(1);
    expect(result.files[0].blob.size).toBeLessThanOrEqual(source.size);
    expect(["contrat_compressé.pdf", "contrat.pdf"]).toContain(result.files[0].filename);
  });
});

describe("censurer, purger, réparer (MuPDF)", () => {
  it("censurer retire le texte du fichier et nomme le résultat d'après l'original", async () => {
    const result = await processors.censurer([await makePdf(["Client : Dupont", "Montant : 1200"])], noProgress, { searchText: "Dupont, Durand" });
    expect(result.files[0].filename).toBe("contrat_censuré.pdf");
    expect(result.message).toContain("1 occurrence(s)");
    // Le résultat est relu par l'outil d'extraction de MuPDF : le mot a disparu.
    await expect(processors.censurer([await asFile(result)], noProgress, { searchText: "Dupont" })).rejects.toThrow(/Aucune occurrence/);
    await expect(processors.censurer([await asFile(result)], noProgress, { searchText: "Montant" })).resolves.toBeTruthy();
  });

  it("censurer ne rend pas de fichier « censuré » quand rien n'a été trouvé", async () => {
    await expect(processors.censurer([await makePdf(["Bonjour"])], noProgress, { searchText: "absent" })).rejects.toThrow(/rien n'a été censuré/);
    await expect(processors.censurer([await makePdf(["Bonjour"])], noProgress, { searchText: " , " })).rejects.toThrow(/saisir le texte/);
  });

  it("purge-adn vide les métadonnées et retire le paquet XMP", async () => {
    const source = await makePdf(["Texte"], "note.pdf", (doc) => {
      doc.setTitle("Titre secret");
      doc.setAuthor("Jeanne Martin");
      const xmp = doc.context.stream("<x:xmpmeta>Jeanne Martin</x:xmpmeta>", { Type: "Metadata", Subtype: "XML" });
      doc.catalog.set(PDFName.of("Metadata"), doc.context.register(xmp));
    });
    const result = await processors["purge-adn"]([source], noProgress);
    expect(result.files[0].filename).toBe("note_purgé.pdf");
    expect(result.message).toContain("paquet XMP supprimé");
    const bytes = await bytesOf(result);
    const reloaded = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(reloaded.getTitle() ?? "").toBe("");
    expect(reloaded.getAuthor() ?? "").toBe("");
    expect(reloaded.catalog.has(PDFName.of("Metadata"))).toBe(false);
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("Jeanne Martin");
  });

  it("réparer reconstruit un PDF dont la fin est tronquée", async () => {
    const whole = new Uint8Array(await (await makePdf(["Page à sauver"])).arrayBuffer());
    const cut = new File([whole.slice(0, whole.length - 40)], "abîmé.pdf", { type: "application/pdf" });
    const result = await processors.reparer([cut], noProgress);
    expect(result.files[0].filename).toBe("abîmé_réparé.pdf");
    expect((await PDFDocument.load(await bytesOf(result))).getPageCount()).toBe(1);
  });

  it("pieces-jointes extrait les fichiers joints sous un nom sûr", async () => {
    const source = await makePdf(["Avec pièce jointe"], "dossier.pdf");
    const doc = await PDFDocument.load(await source.arrayBuffer());
    // Contenu en base64 ; le premier nom tente de sortir de l'archive.
    await doc.attach(btoa("contenu 1"), "../../evil.txt", { mimeType: "text/plain" });
    await doc.attach(btoa("contenu 2"), "evil.txt", { mimeType: "text/plain" });
    const withAttachments = new File([pdfBlob(await doc.save())], "dossier.pdf", { type: "application/pdf" });

    const result = await processors["pieces-jointes"]([withAttachments], noProgress);
    expect(result.files[0].filename).toBe("dossier_pièces_jointes.zip");
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(await result.files[0].blob.arrayBuffer());
    const names = Object.keys(zip.files).sort();
    expect(names).toEqual(["evil (2).txt", "evil.txt"]);
    expect(names.every((name) => !name.includes("..") && !name.includes("/"))).toBe(true);
  });

  it("extraire-images rend les images du PDF en PNG dans une archive", async () => {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const doc = await PDFDocument.create();
    const image = await doc.embedPng(png);
    doc.addPage([200, 200]).drawImage(image, { x: 20, y: 20, width: 100, height: 100 });
    const source = new File([pdfBlob(await doc.save())], "plaquette.pdf", { type: "application/pdf" });
    const result = await processors["extraire-images"]([source], noProgress);
    expect(result.files[0].filename).toBe("plaquette_images.zip");
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(await result.files[0].blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(["page_1_image_1.png"]);
    const bytes = await zip.files["page_1_image_1.png"].async("uint8array");
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    await expect(processors["extraire-images"]([await makePdf(["sans image"])], noProgress)).rejects.toThrow(/Aucune image/);
  });

  it("pieces-jointes le dit quand le PDF n'en contient aucune", async () => {
    await expect(processors["pieces-jointes"]([await makePdf(["rien"])], noProgress)).rejects.toThrow(/Aucune pièce jointe/);
  });
});
