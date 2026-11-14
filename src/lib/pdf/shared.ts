// Fonctions communes aux processeurs PDF.
//
// Elles existaient en quatre ou cinq copies privées (pdfBlob, loadPdfLib,
// formatBytes, parsePageRanges…) et n'étaient donc pas testables. Tout ce qui
// est ici est pur, ou n'a besoin que du DOM : voir shared.test.ts.

import type { PDFDocument, PDFFont, PDFPage, PDFPageDrawTextOptions } from 'pdf-lib';

// ───────────────────────── Fichiers ─────────────────────────

export const pdfBlob = (bytes: Uint8Array): Blob =>
  new Blob([bytes as unknown as ArrayBuffer], { type: 'application/pdf' });

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

/**
 * `file.type` est vide pour certains fichiers (glisser-déposer depuis une
 * archive, partage réseau, Windows sans association) : on retombe sur
 * l'extension plutôt que de traiter un PDF comme une image.
 */
export function isPdfFile(file: { name: string; type: string }): boolean {
  return file.type === 'application/pdf' || fileExtension(file.name) === 'pdf';
}

/** Type réel d'une image d'après ses premiers octets, quel que soit son nom. */
export function sniffImageType(bytes: Uint8Array): 'png' | 'jpeg' | 'other' {
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  return 'other';
}

/** Au-delà, le traitement dans l'onglet sature la mémoire du navigateur. */
export const MAX_FILE_BYTES = 300 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 600 * 1024 * 1024;

/** Message d'erreur si les fichiers dépassent les plafonds, sinon `null`. */
export function checkFileSizes(files: { name: string; size: number }[]): string | null {
  const tooBig = files.find((f) => f.size > MAX_FILE_BYTES);
  if (tooBig) {
    return `« ${tooBig.name} » pèse ${formatBytes(tooBig.size)}. La limite est de ${formatBytes(MAX_FILE_BYTES)} par fichier : au-delà, le navigateur manque de mémoire. Divisez le document avant de le traiter.`;
  }
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > MAX_TOTAL_BYTES) {
    return `Les fichiers sélectionnés pèsent ${formatBytes(total)} au total. La limite est de ${formatBytes(MAX_TOTAL_BYTES)} : traitez-les en plusieurs fois.`;
  }
  return null;
}

// ───────────────────────── Pages ─────────────────────────

/** "1,3,5-9,12" → indices commençant à 0, bornés à [0, total). */
export function parsePageRanges(spec: string, total: number): number[] {
  const out: number[] = [];
  for (const part of spec.split(',').map((s) => s.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = parseInt(range[1], 10);
      const b = parseInt(range[2], 10);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
        if (i >= 1 && i <= total) out.push(i - 1);
      }
    } else if (/^\d+$/.test(part)) {
      const n = parseInt(part, 10);
      if (n >= 1 && n <= total) out.push(n - 1);
    }
  }
  return out;
}

// ───────────────────────── Texte ─────────────────────────

// Caractères de Windows-1252 situés hors de Latin-1.
const CP1252_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

const REPLACEMENTS: Record<string, string> = {
  '\u202F': ' ', // espace fine insécable (ponctuation française)
  '\u2009': ' ',
  '\u2002': ' ',
  '\u2003': ' ',
  '\u200B': '',
  '\uFEFF': '',
  '\u2010': '-',
  '\u2011': '-',
  '\u2212': '-',
  '\u2192': '->',
  '\u2190': '<-',
  '\u21D2': '=>',
  '\u2713': 'v',
  '\u2714': 'v',
  '\u2717': 'x',
  '\u2718': 'x',
  '\u2264': '<=',
  '\u2265': '>=',
  '\u2260': '!=',
  '\u2248': '~',
  '\u201A': ',',
};

/** Fins de ligne Windows et tabulations, qu'aucune police ne sait dessiner. */
export function normalizeWhitespace(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ");
}

export function isWinAnsi(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRAS.has(char);
}

/**
 * Rend un texte affichable par les polices standard de PDF (Helvetica,
 * Courier…), qui ne connaissent que Windows-1252.
 *
 * Sans cela, pdf-lib lève une exception au premier caractère inconnu : une
 * flèche, une coche, un mot en cyrillique, ou — cas le plus fréquent — le
 * retour chariot d'un fichier texte enregistré sous Windows. Un seul de ces
 * caractères faisait échouer toute la conversion.
 *
 * Les sauts de ligne `\n` sont conservés : c'est pdf-lib qui les interprète.
 */
export function toWinAnsi(text: string): string {
  let out = '';
  for (const char of normalizeWhitespace(text)) {
    if (char === '\n' || isWinAnsi(char)) {
      out += char;
      continue;
    }
    if (char in REPLACEMENTS) {
      out += REPLACEMENTS[char];
      continue;
    }
    // Lettre accentuée hors Latin-1 (ő, ř, ș…) : on garde la lettre de base.
    const base = char.normalize('NFD').replace(/[\u0300-\u036F]/g, '');
    out += base && [...base].every(isWinAnsi) ? base : '?';
  }
  return out;
}

/** Texte lisible d'un document HTML, sans le contenu des scripts et des styles. */
export function htmlToPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, noscript, template, head').forEach((node) => node.remove());
  // Sans mise en page (DOMParser), `innerText` ignore les blocs : on insère
  // nous-mêmes un saut de ligne après chaque élément de niveau bloc.
  doc.querySelectorAll('p, div, br, li, h1, h2, h3, h4, h5, h6, tr, section, article, header, footer, blockquote, pre')
    .forEach((node) => node.append('\n'));
  return (doc.body?.textContent ?? '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ───────────────────────── Texte extrait d'un PDF ─────────────────────────

/** Fragment de texte renvoyé par pdf.js (seuls les champs utilisés ici). */
export interface TextItemLike {
  str: string;
  /** Matrice de placement : [a, b, c, d, x, y]. */
  transform: number[];
  width?: number;
  height?: number;
  fontName?: string;
  hasEOL?: boolean;
}

/**
 * Regroupe les fragments d'une page en lignes de texte, de haut en bas puis
 * de gauche à droite. pdf.js renvoie des fragments, pas des lignes : sans ce
 * regroupement, une « ligne » comparée était en réalité une page entière.
 */
export function groupTextLines(items: TextItemLike[], tolerance = 3): string[] {
  const rows: { y: number; parts: { x: number; str: string }[] }[] = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const y = item.transform[5];
    let row = rows.find((candidate) => Math.abs(candidate.y - y) <= tolerance);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x: item.transform[4], str: item.str });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) =>
      row.parts
        .sort((a, b) => a.x - b.x)
        .map((part) => part.str)
        .join(" ")
        .replace(/ +/g, " ")
        .trim(),
    )
    .filter(Boolean);
}

export interface DiffOp {
  type: "equal" | "removed" | "added";
  line: string;
}

/**
 * Différences entre deux suites de lignes, par plus longue sous-séquence
 * commune : une ligne insérée en tête ne décale plus toutes les suivantes,
 * comme le faisait la comparaison ligne n contre ligne n.
 * Au-delà de `maxCells` comparaisons, on retombe sur une comparaison directe
 * pour ne pas saturer la mémoire.
 */
export function diffLines(before: string[], after: string[], maxCells = 4_000_000): DiffOp[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let endA = before.length;
  let endB = after.length;
  while (endA > start && endB > start && before[endA - 1] === after[endB - 1]) {
    endA--;
    endB--;
  }

  const a = before.slice(start, endA);
  const b = after.slice(start, endB);
  const head: DiffOp[] = before.slice(0, start).map((line) => ({ type: "equal", line }));
  const tail: DiffOp[] = before.slice(endA).map((line) => ({ type: "equal", line }));
  const middle: DiffOp[] = [];

  if (a.length * b.length > maxCells) {
    a.forEach((line) => middle.push({ type: "removed", line }));
    b.forEach((line) => middle.push({ type: "added", line }));
    return [...head, ...middle, ...tail];
  }

  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] =
        a[i] === b[j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      middle.push({ type: "equal", line: a[i] });
      i++;
      j++;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
      middle.push({ type: "removed", line: a[i] });
      i++;
    } else {
      middle.push({ type: "added", line: b[j] });
      j++;
    }
  }
  while (i < a.length) middle.push({ type: "removed", line: a[i++] });
  while (j < b.length) middle.push({ type: "added", line: b[j++] });
  return [...head, ...middle, ...tail];
}

/** Raccourcit un texte par « … » pour qu'il tienne dans `maxWidth` points. */
export function fitText(
  value: string,
  font: { widthOfTextAtSize(text: string, size: number): number },
  size: number,
  maxWidth: number,
): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && font.widthOfTextAtSize(cut + "…", size) > maxWidth) cut = cut.slice(0, -1);
  return cut + "…";
}

// ───────────────────────── CSV ─────────────────────────

function countOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) count++;
  }
  return count;
}

/** Séparateur le plus fréquent de la première ligne : virgule, point-virgule ou tabulation. */
export function detectCsvDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) ?? '';
  const candidates = [';', ',', '\t'];
  return candidates.reduce((best, d) =>
    countOutsideQuotes(firstLine, d) > countOutsideQuotes(firstLine, best) ? d : best, ',');
}

/**
 * Analyse un CSV en respectant les guillemets (RFC 4180) : un séparateur ou
 * un saut de ligne placé entre guillemets fait partie de la cellule, et `""`
 * représente un guillemet. L'ancien découpage sur `[,;\t]` éclatait
 * « Dupont, Jean » en deux colonnes.
 */
export function parseCsv(text: string, delimiter = detectCsvDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

// ───────────────────────── Données personnelles ─────────────────────────

export const PERSONAL_DATA_PATTERNS: readonly RegExp[] = [
  // Adresse électronique
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  // Téléphone français : 06 12 34 56 78, 06.12.34.56.78, +33 6 12 34 56 78, 0033612345678
  /(?:\+33[ .-]?|0033[ .-]?|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g,
  // IBAN, groupé par quatre ou non
  /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g,
  // Numéro de sécurité sociale, avec ou sans espaces, clé facultative (Corse : 2A, 2B)
  /\b[12][ ]?\d{2}[ ]?(?:0[1-9]|1[0-2]|[2-9]\d)[ ]?(?:\d{2}|2[AB])[ ]?\d{3}[ ]?\d{3}(?:[ ]?\d{2})?\b/g,
];

/** Valeurs distinctes ressemblant à des données personnelles dans un texte. */
export function findPersonalData(text: string): Set<string> {
  const found = new Set<string>();
  for (const pattern of PERSONAL_DATA_PATTERNS) {
    for (const match of text.match(pattern) ?? []) found.add(match.trim());
  }
  return found;
}

// ───────────────────────── pdf-lib ─────────────────────────

let pdfLibPatched = false;

/**
 * Charge pdf-lib et rend ses polices standard tolérantes.
 *
 * `drawText` et `widthOfTextAtSize` passent désormais le texte par
 * `toWinAnsi` quand la police est une police standard. Le correctif est posé
 * ici, une seule fois, plutôt que devant la centaine d'appels à `drawText`
 * répartis dans les processeurs : aucun d'eux ne peut plus oublier.
 * Une police embarquée (Unicode) n'est pas touchée.
 */
export async function loadPdfLib() {
  const lib = await import('pdf-lib');
  if (!pdfLibPatched) {
    pdfLibPatched = true;
    const isStandard = (font: PDFFont | undefined): boolean =>
      !font || (font as unknown as { embedder: unknown }).embedder instanceof lib.StandardFontEmbedder;

    const drawText = lib.PDFPage.prototype.drawText;
    lib.PDFPage.prototype.drawText = function (this: PDFPage, text: string, options?: PDFPageDrawTextOptions) {
      return drawText.call(this, isStandard(options?.font) ? toWinAnsi(text) : normalizeWhitespace(text), options);
    };

    const widthOfTextAtSize = lib.PDFFont.prototype.widthOfTextAtSize;
    lib.PDFFont.prototype.widthOfTextAtSize = function (this: PDFFont, text: string, size: number) {
      // Un saut de ligne n'a pas de largeur : il ferait échouer l'encodage.
      const safe = isStandard(this) ? toWinAnsi(text) : normalizeWhitespace(text);
      return widthOfTextAtSize.call(this, safe.replace(/\n/g, ' '), size);
    };
  }
  return lib;
}

// ───────────────────────── Police Unicode ─────────────────────────

export interface TextFonts {
  regular: PDFFont;
  bold: PDFFont;
  /** Faux si la police Unicode n'a pas pu être chargée (repli sur Helvetica). */
  unicode: boolean;
}

const fontBytes = new Map<string, Promise<ArrayBuffer>>();

function fetchFont(url: string): Promise<ArrayBuffer> {
  let pending = fontBytes.get(url);
  if (!pending) {
    pending = fetch(url).then((response) => {
      if (!response.ok) throw new Error('Police indisponible : ' + url);
      return response.arrayBuffer();
    });
    // Un échec (hors ligne) ne doit pas rester en cache pour toute la session.
    pending.catch(() => fontBytes.delete(url));
    fontBytes.set(url, pending);
  }
  return pending;
}

/**
 * Polices des PDF que DocuSûr crée de toutes pièces (texte, Markdown, CSV,
 * Word, Excel, PowerPoint, HTML vers PDF).
 *
 * DejaVu Sans couvre le latin étendu, le grec, le cyrillique, les flèches et
 * les symboles courants : le texte est restitué tel quel, sans « ? ».
 * Seuls les caractères utilisés sont embarqués dans le PDF.
 * Si la police ne peut pas être chargée, on retombe sur Helvetica, dont les
 * caractères inconnus sont remplacés (voir toWinAnsi) : la conversion aboutit
 * toujours.
 */
export async function embedTextFonts(doc: PDFDocument): Promise<TextFonts> {
  const { StandardFonts } = await loadPdfLib();
  try {
    const [fontkit, regular, bold] = await Promise.all([
      import('@pdf-lib/fontkit').then((module) => module.default),
      fetchFont('/fonts/DejaVuSans.ttf'),
      fetchFont('/fonts/DejaVuSans-Bold.ttf'),
    ]);
    doc.registerFontkit(fontkit);
    return {
      regular: await doc.embedFont(regular, { subset: true }),
      bold: await doc.embedFont(bold, { subset: true }),
      unicode: true,
    };
  } catch {
    return {
      regular: await doc.embedFont(StandardFonts.Helvetica),
      bold: await doc.embedFont(StandardFonts.HelveticaBold),
      unicode: false,
    };
  }
}
