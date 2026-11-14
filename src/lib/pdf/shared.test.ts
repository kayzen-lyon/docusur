import { describe, expect, it } from "vitest";
import {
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
