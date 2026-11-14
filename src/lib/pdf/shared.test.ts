import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  ENCRYPTED_PDF_MESSAGE,
  MAX_ARCHIVE_BYTES,
  MAX_CANVAS_PIXELS,
  MAX_CANVAS_SIDE,
  PAGE_FORMATS,
  analysePageRanges,
  baseName,
  buildEncryptArgs,
  capRenderScale,
  checkArchiveBudget,
  csvLine,
  csvSafeCell,
  dataUrlToBytes,
  escapeHtml,
  expandTemplate,
  fitCanvasSize,
  fitInside,
  flagOption,
  formatPageNumber,
  gridFor,
  halfBoxes,
  isBlankContent,
  loadPdfDoc,
  looksEncrypted,
  numberOption,
  outputName,
  pageFormatName,
  parseHexColor,
  passwordStrength,
  pdfBlob,
  pdfErrorMessage,
  placeBox,
  pngDimensions,
  resolvePageSelection,
  safeFileName,
  scaleForDpi,
  sortSlideNames,
  splitGroups,
  textOption,
  uniqueFileName,
  wrapText,
  xmlSafeText,
  MAX_FILE_BYTES,
  checkFileSizes,
  detectCsvDelimiter,
  diffLines,
  fitText,
  groupTextLines,
  fileExtension,
  findPersonalData,
  formatBytes,
  htmlToPlainText,
  isPdfFile,
  parseCsv,
  parsePageRanges,
  sniffImageType,
  toWinAnsi,
} from "./shared";

describe("parsePageRanges", () => {
  it("lit des pages isolées et des plages, en indices à partir de 0", () => {
    expect(parsePageRanges("1, 3, 5-7", 10)).toEqual([0, 2, 4, 5, 6]);
  });

  it("accepte une plage écrite à l'envers", () => {
    expect(parsePageRanges("4-2", 10)).toEqual([1, 2, 3]);
  });

  it("ignore les pages hors du document", () => {
    expect(parsePageRanges("0, 2, 99, 8-12", 9)).toEqual([1, 7, 8]);
  });

  it("ignore les saisies qui ne sont pas des nombres", () => {
    expect(parsePageRanges("abc, 2x, , 3", 5)).toEqual([2]);
    expect(parsePageRanges("", 5)).toEqual([]);
  });
});

describe("toWinAnsi", () => {
  it("laisse intact le français courant", () => {
    const text = "Éléphant, œuvre, « guillemets », 12 € — fin…";
    expect(toWinAnsi(text)).toBe(text);
  });

  it("normalise les fins de ligne Windows et les tabulations", () => {
    expect(toWinAnsi("a\r\nb\rc\td")).toBe("a\nb\nc    d");
  });

  it("remplace les symboles courants par un équivalent lisible", () => {
    expect(toWinAnsi("A → B ✓ ≤ 3")).toBe("A -> B v <= 3");
  });

  it("remplace l'espace fine insécable de la ponctuation française", () => {
    expect(toWinAnsi("Attention !")).toBe("Attention !");
  });

  it("garde la lettre de base des accents hors Latin-1", () => {
    expect(toWinAnsi("Dvořák, Erdős")).toBe("Dvorák, Erdos");
  });

  it("remplace par « ? » ce qui n'a pas d'équivalent, sans rien perdre autour", () => {
    expect(toWinAnsi("Привет 你好 ok")).toBe("?????? ?? ok");
  });
});

describe("parseCsv", () => {
  it("détecte le séparateur", () => {
    expect(detectCsvDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectCsvDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectCsvDelimiter("a\tb\tc")).toBe("\t");
  });

  it("ne coupe pas une cellule entre guillemets qui contient le séparateur", () => {
    expect(parseCsv('nom,ville\n"Dupont, Jean",Lyon')).toEqual([
      ["nom", "ville"],
      ["Dupont, Jean", "Lyon"],
    ]);
  });

  it("gère les guillemets doublés et les sauts de ligne dans une cellule", () => {
    expect(parseCsv('a;b\n"dit ""oui""";"ligne 1\nligne 2"')).toEqual([
      ["a", "b"],
      ['dit "oui"', "ligne 1\nligne 2"],
    ]);
  });

  it("accepte les fins de ligne Windows, le BOM et ignore les lignes vides", () => {
    expect(parseCsv("﻿a,b\r\n\r\n1,2\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("ne confond pas la virgule décimale avec le séparateur point-virgule", () => {
    expect(parseCsv("prix;quantité\n12,50;3")).toEqual([
      ["prix", "quantité"],
      ["12,50", "3"],
    ]);
  });
});

describe("findPersonalData", () => {
  const find = (text: string) => [...findPersonalData(text)];

  it("repère une adresse électronique", () => {
    expect(find("Écrire à jean.dupont@exemple.fr dès demain")).toContain("jean.dupont@exemple.fr");
  });

  it.each([
    "06 12 34 56 78",
    "06.12.34.56.78",
    "0612345678",
    "+33 6 12 34 56 78",
    "+33612345678",
    "0033 6 12 34 56 78",
  ])("repère le téléphone %s", (phone) => {
    expect(find(`Tél : ${phone}.`)).toContain(phone);
  });

  it("repère un IBAN groupé par quatre", () => {
    expect(find("IBAN FR76 3000 6000 0112 3456 7890 189 merci")).toContain("FR76 3000 6000 0112 3456 7890 189");
  });

  it("repère un numéro de sécurité sociale avec ou sans espaces", () => {
    expect(find("NIR 1 85 05 78 006 084 36")).toContain("1 85 05 78 006 084 36");
    expect(find("NIR 185057800608436")).toContain("185057800608436");
  });

  it("ne signale rien dans un texte anodin", () => {
    expect(find("Réunion le 12 mars à 14 h, salle 3.")).toEqual([]);
  });
});

describe("fichiers", () => {
  it("formate les tailles", () => {
    expect(formatBytes(512)).toBe("512 o");
    expect(formatBytes(2048)).toBe("2.0 Ko");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 Mo");
  });

  it("lit l'extension en minuscules", () => {
    expect(fileExtension("Rapport.FINAL.PDF")).toBe("pdf");
    expect(fileExtension("sans-extension")).toBe("");
  });

  it("reconnaît un PDF dont le type est vide grâce à son extension", () => {
    expect(isPdfFile({ name: "scan.pdf", type: "" })).toBe(true);
    expect(isPdfFile({ name: "scan", type: "application/pdf" })).toBe(true);
    expect(isPdfFile({ name: "photo.png", type: "" })).toBe(false);
  });

  it("identifie une image par ses octets et non par son nom", () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBe("other"); // WebP (RIFF)
    expect(sniffImageType(new Uint8Array([]))).toBe("other");
  });

  it("accepte des fichiers sous les plafonds", () => {
    expect(checkFileSizes([{ name: "a.pdf", size: 1024 }])).toBeNull();
    expect(checkFileSizes([])).toBeNull();
  });

  it("refuse un fichier trop lourd en le nommant", () => {
    const message = checkFileSizes([{ name: "enorme.pdf", size: MAX_FILE_BYTES + 1 }]);
    expect(message).toContain("enorme.pdf");
    expect(message).toContain("par fichier");
  });

  it("refuse un total trop lourd même si chaque fichier passe", () => {
    const files = [1, 2, 3].map((n) => ({ name: `${n}.pdf`, size: MAX_FILE_BYTES - 1 }));
    expect(checkFileSizes(files)).toContain("au total");
  });
});

describe("groupTextLines", () => {
  const item = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y] });

  it("reconstitue les lignes de haut en bas et de gauche à droite", () => {
    const items = [item("monde", 60, 700), item("Bonjour", 10, 700), item("Seconde ligne", 10, 680)];
    expect(groupTextLines(items)).toEqual(["Bonjour monde", "Seconde ligne"]);
  });

  it("réunit des fragments légèrement décalés en hauteur", () => {
    expect(groupTextLines([item("a", 10, 500), item("b", 30, 501.5)])).toEqual(["a b"]);
  });

  it("ignore les fragments vides", () => {
    expect(groupTextLines([item("  ", 10, 500), item("", 20, 480)])).toEqual([]);
  });
});

describe("diffLines", () => {
  const summary = (before: string[], after: string[]) =>
    diffLines(before, after)
      .filter((op) => op.type !== "equal")
      .map((op) => (op.type === "added" ? "+" : "-") + op.line);

  it("ne signale rien pour deux textes identiques", () => {
    expect(summary(["a", "b"], ["a", "b"])).toEqual([]);
  });

  it("signale une seule ligne quand une ligne est insérée en tête", () => {
    // L'ancienne comparaison ligne à ligne déclarait ici trois différences.
    expect(summary(["a", "b", "c"], ["nouveau", "a", "b", "c"])).toEqual(["+nouveau"]);
  });

  it("signale une ligne modifiée comme une suppression et un ajout", () => {
    expect(summary(["a", "prix : 10", "c"], ["a", "prix : 12", "c"])).toEqual(["-prix : 10", "+prix : 12"]);
  });

  it("gère un document vide d'un côté", () => {
    expect(summary([], ["a"])).toEqual(["+a"]);
    expect(summary(["a"], [])).toEqual(["-a"]);
  });

  it("reste correct au-delà du plafond de mémoire", () => {
    const ops = diffLines(["a", "b"], ["c", "d"], 1);
    expect(ops.map((op) => op.type)).toEqual(["removed", "removed", "added", "added"]);
  });
});

describe("fitText", () => {
  // Police factice : chaque caractère fait 5 points de large.
  const font = { widthOfTextAtSize: (text: string) => text.length * 5 };

  it("laisse intact un texte qui tient", () => {
    expect(fitText("court", font, 9, 100)).toBe("court");
  });

  it("raccourcit par des points de suspension sans dépasser la largeur", () => {
    const result = fitText("un texte beaucoup trop long", font, 9, 50);
    expect(result.endsWith("…")).toBe(true);
    expect(font.widthOfTextAtSize(result)).toBeLessThanOrEqual(50);
  });

  it("réduit les espaces multiples et les sauts de ligne", () => {
    expect(fitText("a   b\nc", font, 9, 100)).toBe("a b c");
  });
});

describe("htmlToPlainText", () => {
  it("écarte le contenu des scripts et des styles", () => {
    const html = "<html><head><style>p{color:red}</style></head><body><p>Bonjour</p><script>alert(1)</script></body></html>";
    const text = htmlToPlainText(html);
    expect(text).toBe("Bonjour");
  });

  it("sépare les blocs par des sauts de ligne", () => {
    expect(htmlToPlainText("<h1>Titre</h1><p>Un</p><ul><li>a</li><li>b</li></ul>")).toBe("Titre\nUn\na\nb");
  });

  it("renvoie une chaîne vide pour un document sans texte", () => {
    expect(htmlToPlainText("<div></div>")).toBe("");
  });
});

describe("sélection de pages stricte", () => {
  it("garde l'ordre saisi, y compris une plage décroissante et une plage ouverte", () => {
    expect(resolvePageSelection("3, 1, 5-4, 8-", 10)).toEqual([2, 0, 4, 3, 7, 8, 9]);
  });

  it("accepte le point-virgule et les espaces autour du tiret", () => {
    expect(resolvePageSelection("1 ; 3 - 4", 5)).toEqual([0, 2, 3]);
  });

  it("rend toutes les pages, ou aucune, pour une saisie vide", () => {
    expect(resolvePageSelection("  ", 3, true)).toEqual([0, 1, 2]);
    expect(resolvePageSelection("", 3)).toEqual([]);
  });

  it("nomme chaque élément invalide au lieu de l'ignorer", () => {
    expect(analysePageRanges("1, abc, 0, 99, 2-12, 3", 9)).toEqual({
      groups: [[0], [2]],
      invalid: ["abc", "0", "99", "2-12"],
    });
    expect(() => resolvePageSelection("2, 99, x", 9)).toThrow("Pages non reconnues : « 99 », « x ». Le document compte 9 pages");
  });

  it("découpe un document par page, toutes les N pages ou par plages", () => {
    expect(splitGroups(3, "pages")).toEqual([[0], [1], [2]]);
    expect(splitGroups(5, "every", { every: 2 })).toEqual([[0, 1], [2, 3], [4]]);
    expect(splitGroups(6, "ranges", { ranges: "1-2, 5, 3-" })).toEqual([[0, 1], [4], [2, 3, 4, 5]]);
    expect(() => splitGroups(6, "ranges", { ranges: "1-2, 9" })).toThrow(/« 9 »/);
    expect(() => splitGroups(6, "ranges", { ranges: " " })).toThrow(/Indiquez les plages/);
  });
});

describe("lecture des options", () => {
  it("garde un 0 légitime et retombe sur la valeur par défaut pour un champ vidé", () => {
    expect(numberOption({ marge: 0 }, "marge", 50)).toBe(0);
    expect(numberOption({ marge: "" }, "marge", 50)).toBe(50);
    expect(numberOption(undefined, "marge", 50)).toBe(50);
    expect(numberOption({ marge: "abc" }, "marge", 50)).toBe(50);
    expect(numberOption({ marge: "12" }, "marge", 50)).toBe(12);
  });

  it("borne la valeur", () => {
    expect(numberOption({ q: 500 }, "q", 70, 10, 95)).toBe(95);
    expect(numberOption({ q: -3 }, "q", 70, 10, 95)).toBe(10);
  });

  it("lit les textes et les cases à cocher", () => {
    expect(textOption({ t: "  Bonjour " }, "t")).toBe("Bonjour");
    expect(textOption({ t: "   " }, "t", "défaut")).toBe("défaut");
    expect(flagOption({ f: "oui" }, "f")).toBe(true);
    expect(flagOption({ f: "non" }, "f", true)).toBe(false);
    expect(flagOption({}, "f", true)).toBe(true);
  });
});

describe("noms de fichiers", () => {
  it("dérive le nom du résultat du fichier d'entrée", () => {
    expect(outputName("Bail 2024.pdf", "pivoté")).toBe("Bail 2024_pivoté.pdf");
    expect(outputName({ name: "notes.v2.TXT" }, "", "pdf")).toBe("notes.v2.pdf");
    expect(outputName("", "x")).toBe("document_x.pdf");
    expect(baseName("archive.tar.gz")).toBe("archive.tar");
    expect(baseName(".pdf")).toBe("pdf");
  });

  it("ne garde que le dernier segment d'un chemin et neutralise les caractères interdits", () => {
    expect(safeFileName("../../Démarrage/x.lnk")).toBe("x.lnk");
    expect(safeFileName("C:\\Windows\\system32\\cmd.exe")).toBe("cmd.exe");
    expect(safeFileName('rapport <final>: "v2"?.pdf')).toBe("rapport _final__ _v2__.pdf");
    expect(safeFileName("a\u0000b\u001fc.txt")).toBe("a_b_c.txt");
  });

  it("refuse les noms vides, « . » et « .. », et borne la longueur en gardant l'extension", () => {
    expect(safeFileName("")).toBe("piece-jointe");
    expect(safeFileName("..")).toBe("piece-jointe");
    expect(safeFileName("dossier/")).toBe("piece-jointe");
    expect(safeFileName("...caché")).toBe("caché");
    const long = safeFileName("x".repeat(300) + ".pdf");
    expect(long).toHaveLength(120);
    expect(long.endsWith(".pdf")).toBe(true);
    expect(outputName("../../evil.pdf", "ok")).toBe("evil_ok.pdf");
  });

  it("rend les noms uniques dans une archive, sans tenir compte de la casse", () => {
    const used = new Set<string>();
    expect(uniqueFileName("a.txt", used)).toBe("a.txt");
    expect(uniqueFileName("A.txt", used)).toBe("A (2).txt");
    expect(uniqueFileName("a.txt", used)).toBe("a (3).txt");
    expect(uniqueFileName("sans-extension", used)).toBe("sans-extension");
  });
});

describe("texte inséré dans un document produit", () => {
  it("échappe les balises et les guillemets", () => {
    expect(escapeHtml(`<img src="http://x" onerror='a()'> & co`)).toBe(
      "&lt;img src=&quot;http://x&quot; onerror=&#39;a()&#39;&gt; &amp; co",
    );
  });

  it("retire les caractères interdits en XML sans toucher au reste", () => {
    expect(xmlSafeText("a\u0000b\u0008c\u000bd")).toBe("abcd");
    expect(xmlSafeText("ligne 1\n\tÉté 😀 東京")).toBe("ligne 1\n\tÉté 😀 東京");
    expect(xmlSafeText("x\ud800y\uffffz")).toBe("xyz");
  });
});

describe("CSV produit", () => {
  it("neutralise les cellules qu'un tableur lirait comme des formules", () => {
    expect(csvSafeCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(csvSafeCell("+33 6 12 34 56 78 appel")).toBe("'+33 6 12 34 56 78 appel");
    expect(csvSafeCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvSafeCell("-2+3")).toBe("'-2+3");
    expect(csvSafeCell("\tcaché")).toBe("'caché");
  });

  it("laisse intacts les nombres signés et le texte ordinaire", () => {
    expect(csvSafeCell("-12,50")).toBe("-12,50");
    expect(csvSafeCell("+3 %")).toBe("+3 %");
    expect(csvSafeCell("Total - remise")).toBe("Total - remise");
  });

  it("protège séparateur, guillemets et sauts de ligne", () => {
    expect(csvLine(["Dupont; Jean", 'dit "oui"', "simple"], ";")).toBe('"Dupont; Jean";"dit ""oui""";simple');
    expect(csvLine(["a,b", "c;d"], ",")).toBe('"a,b",c;d');
    expect(csvLine(["=1+1;2"], ";")).toBe('"\'=1+1;2"');
  });
});

describe("garde-fous mémoire", () => {
  it("laisse intacte une image raisonnable", () => {
    expect(fitCanvasSize(4000, 3000)).toEqual({ width: 4000, height: 3000, scale: 1 });
  });

  it("réduit une image démesurée sous le plafond de pixels et de côté, en gardant les proportions", () => {
    const bomb = fitCanvasSize(60000, 60000);
    expect(bomb.width * bomb.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    expect(bomb.width).toBe(bomb.height);
    const strip = fitCanvasSize(100000, 100);
    expect(strip.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(strip.width / strip.height).toBeCloseTo(1000, -1);
    expect(fitCanvasSize(0, 10)).toEqual({ width: 1, height: 1, scale: 1 });
    expect(fitCanvasSize(1000, 1000, 250_000).width).toBe(500);
  });

  it("plafonne l'échelle de rendu d'une très grande page", () => {
    expect(capRenderScale(595, 842, 2)).toBe(2);
    const scale = capRenderScale(14400, 14400, 4);
    expect(scale).toBeLessThan(4);
    expect(14400 * scale).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect((14400 * scale) ** 2).toBeLessThanOrEqual(MAX_CANVAS_PIXELS * 1.001);
    expect(scaleForDpi(72)).toBe(1);
    expect(scaleForDpi(300)).toBeCloseTo(4.1667, 3);
  });

  it("refuse une archive dont le contenu décompressé est démesuré", () => {
    expect(checkArchiveBudget([{ uncompressedSize: 1024 }, { uncompressedSize: 2048 }], "ok.docx")).toBeNull();
    const bomb = checkArchiveBudget([{ uncompressedSize: MAX_ARCHIVE_BYTES }, { uncompressedSize: 1 }], "bombe.xlsx");
    expect(bomb).toContain("bombe.xlsx");
    expect(bomb).toContain("une fois décompressé");
    const many = checkArchiveBudget(Array.from({ length: 10_001 }, () => ({ uncompressedSize: 1 })), "trop.pptx");
    expect(many).toContain("éléments internes");
  });

  it("lit les dimensions d'un PNG dans son en-tête", () => {
    const header = new Uint8Array(24);
    header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0xea, 0x60, 0, 0, 0xea, 0x60]);
    expect(pngDimensions(header)).toEqual({ width: 60000, height: 60000 });
    expect(pngDimensions(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });

  it("findPersonalData reste rapide sur un long texte sans arobase", () => {
    const text = "a".repeat(200_000) + " " + "0".repeat(50_000) + " " + "A1 ".repeat(20_000);
    const start = performance.now();
    expect([...findPersonalData(text)]).toEqual([]);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("findPersonalData trouve toujours une adresse au milieu d'un long texte", () => {
    const text = "x ".repeat(50_000) + "contact : zoe.martin@exemple.fr " + "y ".repeat(50_000);
    expect([...findPersonalData(text)]).toEqual(["zoe.martin@exemple.fr"]);
  });
});

describe("erreurs de lecture d'un PDF", () => {
  it("traduit une erreur de chiffrement de pdf-lib ou de pdf.js", () => {
    const pdfLib = new Error("Input document to `PDFDocument.load` is encrypted. You can use ...");
    expect(pdfErrorMessage(pdfLib, "bail.pdf")).toBe("« bail.pdf » : " + ENCRYPTED_PDF_MESSAGE);
    expect(pdfErrorMessage({ name: "PasswordException", message: "No password given" })).toBe(ENCRYPTED_PDF_MESSAGE);
  });

  it("traduit un fichier illisible sans laisser passer l'anglais", () => {
    const message = pdfErrorMessage(new Error("Failed to parse PDF document (line:0 col:0): No PDF header found"), "x.pdf");
    expect(message).toBe("« x.pdf » : ce fichier n'est pas un PDF lisible, ou il est endommagé. Essayez l'outil « Réparer PDF ».");
    expect(pdfErrorMessage({ name: "InvalidPDFException" })).toMatch(/^Ce fichier n'est pas un PDF lisible/);
  });

  it("n'accuse pas le fichier quand c'est le lecteur qui n'a pas démarré", () => {
    const engine = pdfErrorMessage(new Error("Setting up fake worker failed"), "bail.pdf");
    expect(engine).toBe("« bail.pdf » : le lecteur PDF n'a pas pu ouvrir ce fichier. Rechargez la page puis réessayez.");
    // pdf-lib n'échoue qu'à l'analyse : l'erreur inconnue est alors attribuée au fichier.
    expect(pdfErrorMessage(new Error("Expected instance of PDFDict"), "bail.pdf", true)).toContain("n'est pas un PDF lisible");
  });

  it("repère l'entrée /Encrypt d'un fichier chiffré", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const plain = await doc.save();
    expect(looksEncrypted(plain)).toBe(false);
    doc.context.trailerInfo.Encrypt = doc.context.register(doc.context.obj({ Filter: "Standard" }));
    expect(looksEncrypted(await doc.save())).toBe(true);
    expect(looksEncrypted(new Uint8Array(0))).toBe(false);
  });

  it("loadPdfDoc refuse un document sans page", async () => {
    const empty = await PDFDocument.create();
    const file = new File([pdfBlob(await empty.save({ addDefaultPage: false }))], "vide.pdf", { type: "application/pdf" });
    await expect(loadPdfDoc(file)).rejects.toThrow("« vide.pdf » ne contient aucune page.");
  });
});

describe("mise en page", () => {
  // Police factice : chaque caractère fait 5 points de large.
  const font = { widthOfTextAtSize: (text: string) => text.length * 5 };

  it("coupe aux espaces sans dépasser la largeur", () => {
    const lines = wrapText("un deux trois quatre cinq", font, 10, 50);
    expect(lines).toEqual(["un deux", "trois", "quatre", "cinq"]);
    expect(lines.every((line) => font.widthOfTextAtSize(line) <= 50)).toBe(true);
  });

  it("coupe un mot plus large que la ligne, sans rien perdre", () => {
    const lines = wrapText("a " + "x".repeat(25) + " b", font, 10, 50);
    expect(lines).toEqual(["a", "xxxxxxxxxx", "xxxxxxxxxx", "xxxxx b"]);
    expect(lines.join("").replace(/ /g, "")).toBe("a" + "x".repeat(25) + "b");
  });

  it("conserve les lignes vides et normalise les fins de ligne Windows", () => {
    expect(wrapText("a\r\n\r\nb", font, 10, 50)).toEqual(["a", "", "b"]);
  });

  it("formate les numéros de page", () => {
    expect(formatPageNumber("n-total", 3, 12)).toBe("3 / 12");
    expect(formatPageNumber("page-n-sur-total", 3, 12)).toBe("Page 3 sur 12");
    expect(formatPageNumber("page-n", 3, 12)).toBe("Page 3");
    expect(formatPageNumber("n", 3, 12)).toBe("3");
    expect(formatPageNumber("tirets", 3, 12)).toBe("- 3 -");
    expect(formatPageNumber("inconnu", 3, 12)).toBe("3 / 12");
  });

  it("remplace les variables d'un en-tête", () => {
    const values = { page: 2, total: 9, date: "14/11/2026", fichier: "bail.pdf" };
    expect(expandTemplate("{fichier} — {page}/{total} — {date} {autre}", values)).toBe("bail.pdf — 2/9 — 14/11/2026 {autre}");
  });

  it("lit une couleur hexadécimale et retombe sur la valeur par défaut", () => {
    const black = { r: 0, g: 0, b: 0 };
    expect(parseHexColor("#ff0000", black)).toEqual({ r: 1, g: 0, b: 0 });
    expect(parseHexColor("0f0", black)).toEqual({ r: 0, g: 1, b: 0 });
    expect(parseHexColor("rouge", black)).toBe(black);
    expect(parseHexColor(undefined, black)).toBe(black);
  });

  it("place un bloc aux sept positions", () => {
    expect(placeBox("bottom-left", 600, 800, 100, 20, 30)).toEqual({ x: 30, y: 30 });
    expect(placeBox("bottom-center", 600, 800, 100, 20, 30)).toEqual({ x: 250, y: 30 });
    expect(placeBox("top-right", 600, 800, 100, 20, 30)).toEqual({ x: 470, y: 750 });
    expect(placeBox("center", 600, 800, 100, 20, 30)).toEqual({ x: 250, y: 390 });
  });

  it("reconnaît les formats de papier dans les deux orientations", () => {
    expect(pageFormatName(595.28, 841.89)).toBe("A4");
    expect(pageFormatName(842, 595)).toBe("A4");
    expect(pageFormatName(612, 792)).toBe("Letter (US)");
    expect(pageFormatName(500, 500)).toBeNull();
    expect(Object.keys(PAGE_FORMATS)).toEqual(["a3", "a4", "a5", "a6", "b5", "letter", "legal", "tabloid"]);
  });

  it("choisit la grille et l'orientation de la feuille pour N pages", () => {
    expect(gridFor(2)).toEqual({ cols: 2, rows: 1, sheet: [842, 595] });
    expect(gridFor(4)).toEqual({ cols: 2, rows: 2, sheet: [595, 842] });
    expect(gridFor(16)).toEqual({ cols: 4, rows: 4, sheet: [595, 842] });
    expect(gridFor(7)).toEqual(gridFor(2));
  });

  it("ajuste des dimensions dans un cadre, sans agrandir par défaut", () => {
    expect(fitInside(200, 100, 100, 100)).toEqual({ width: 100, height: 50, scale: 0.5 });
    expect(fitInside(10, 10, 100, 100)).toEqual({ width: 10, height: 10, scale: 1 });
    expect(fitInside(10, 10, 100, 50, true)).toEqual({ width: 50, height: 50, scale: 5 });
  });

  it("coupe une page en deux selon ce qui est affiché, rotation comprise", () => {
    const box = { x: 0, y: 0, width: 400, height: 300 };
    const left = { x: 0, y: 0, width: 200, height: 300 };
    const right = { x: 200, y: 0, width: 200, height: 300 };
    const top = { x: 0, y: 150, width: 400, height: 150 };
    const bottom = { x: 0, y: 0, width: 400, height: 150 };
    expect(halfBoxes(box, 0, "vertical")).toEqual([left, right]);
    expect(halfBoxes(box, 0, "horizontal")).toEqual([top, bottom]);
    // Page affichée pivotée de 90° : sa gauche à l'écran est le bas de la page.
    expect(halfBoxes(box, 90, "vertical")).toEqual([bottom, top]);
    expect(halfBoxes(box, 180, "vertical")).toEqual([right, left]);
    expect(halfBoxes(box, 270, "horizontal")).toEqual([right, left]);
    expect(halfBoxes(box, -90, "vertical")).toEqual(halfBoxes(box, 270, "vertical"));
  });

  it("trie les diapositives dans l'ordre numérique", () => {
    const names = ["ppt/slides/slide10.xml", "ppt/slides/slide2.xml", "ppt/slides/_rels/slide1.xml.rels", "ppt/slides/slide1.xml", "docProps/app.xml"];
    expect(sortSlideNames(names)).toEqual(["ppt/slides/slide1.xml", "ppt/slides/slide2.xml", "ppt/slides/slide10.xml"]);
  });

  it("décode une URL de données", () => {
    expect([...dataUrlToBytes("data:image/png;base64,AQID")]).toEqual([1, 2, 3]);
    expect(() => dataUrlToBytes("pas une url")).toThrow(/illisible/);
  });
});

describe("pages vides", () => {
  it("reconnaît un flux qui ne dessine rien", () => {
    expect(isBlankContent("")).toBe(true);
    expect(isBlankContent("q 1 0 0 1 0 0 cm Q")).toBe(true);
    expect(isBlankContent("BT /F1 12 Tf ET")).toBe(true);
    expect(isBlankContent("0 0 100 100 re W n")).toBe(true);
  });

  it("reconnaît le texte, les images et les tracés", () => {
    expect(isBlankContent("BT /F1 12 Tf (Bonjour) Tj ET")).toBe(false);
    expect(isBlankContent("BT [(Bon) -20 (jour)] TJ ET")).toBe(false);
    expect(isBlankContent("q 100 0 0 100 0 0 cm /Im1 Do Q")).toBe(false);
    expect(isBlankContent("0 0 100 100 re f")).toBe(false);
    expect(isBlankContent("10 10 m 50 50 l S")).toBe(false);
  });
});

describe("mot de passe et chiffrement", () => {
  it("évalue la robustesse d'un mot de passe", () => {
    expect(passwordStrength("").level).toBe("vide");
    expect(passwordStrength("abc").level).toBe("faible");
    expect(passwordStrength("aaaaaaaaaaaaaaaa").level).toBe("faible");
    expect(passwordStrength("motdepasse1").level).toBe("moyen");
    expect(passwordStrength("Tr0ub4dour&3xyz").level).toBe("fort");
  });

  it("construit les arguments de chiffrement AES-256", () => {
    expect(buildEncryptArgs({ userPassword: "u" })).toEqual(["--encrypt", "u", "u", "256", "--", "in.pdf", "out.pdf"]);
    expect(buildEncryptArgs({ userPassword: "u", ownerPassword: "o", allowPrint: false, allowCopy: false, allowModify: true })).toEqual([
      "--encrypt", "u", "o", "256", "--print=none", "--extract=n", "--", "in.pdf", "out.pdf",
    ]);
    expect(buildEncryptArgs({ userPassword: "u", ownerPassword: "o", allowModify: false })).toContain("--modify=none");
  });

  it("refuse les demandes qui ne protégeraient rien ou que le moteur lirait de travers", () => {
    expect(() => buildEncryptArgs({ userPassword: "" })).toThrow(/saisir un mot de passe/);
    expect(() => buildEncryptArgs({ userPassword: "u", allowCopy: false })).toThrow(/propriétaire différent/);
    expect(() => buildEncryptArgs({ userPassword: "u", ownerPassword: "u", allowPrint: false })).toThrow(/propriétaire différent/);
    expect(() => buildEncryptArgs({ userPassword: "--decrypt" })).toThrow(/tiret/);
    expect(() => buildEncryptArgs({ userPassword: "u", ownerPassword: "-o" })).toThrow(/tiret/);
  });
});
