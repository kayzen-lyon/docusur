// Fonctions communes aux processeurs PDF.
//
// Elles existaient en quatre ou cinq copies privées (pdfBlob, loadPdfLib,
// formatBytes, parsePageRanges…) et n'étaient donc pas testables. Tout ce qui
// est ici est pur, ou n'a besoin que du DOM : voir shared.test.ts.

import type { PDFDocument, PDFFont, PDFPage, PDFPageDrawTextOptions } from 'pdf-lib';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { TECHNICAL_LIMITS, type PlanLimits } from '@/lib/premium/plans';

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

/**
 * Au-delà, le traitement dans l'onglet sature la mémoire du navigateur.
 * Ces limites techniques ont une source unique : `TECHNICAL_LIMITS`
 * (lib/premium/plans.ts). Les plafonds de l'offre gratuite, plus bas, sont
 * contrôlés à part (lib/premium/limits.ts).
 */
export const MAX_FILE_BYTES = TECHNICAL_LIMITS.maxFileBytes;
export const MAX_TOTAL_BYTES = TECHNICAL_LIMITS.maxTotalBytes;

/** Message d'erreur si les fichiers dépassent les limites techniques, sinon `null`. */
export function checkFileSizes(
  files: { name: string; size: number }[],
  limits: Pick<PlanLimits, 'maxFileBytes' | 'maxTotalBytes'> = TECHNICAL_LIMITS,
): string | null {
  const tooBig = files.find((f) => f.size > limits.maxFileBytes);
  if (tooBig) {
    return `« ${tooBig.name} » pèse ${formatBytes(tooBig.size)}. La limite est de ${formatBytes(limits.maxFileBytes)} par fichier : au-delà, le navigateur manque de mémoire. Divisez le document avant de le traiter.`;
  }
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > limits.maxTotalBytes) {
    return `Les fichiers sélectionnés pèsent ${formatBytes(total)} au total. La limite est de ${formatBytes(limits.maxTotalBytes)} : traitez-les en plusieurs fois.`;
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
  // Quantificateurs bornés : sans borne, un long texte sans « @ » coûtait un
  // temps quadratique et figeait l'onglet (PDF piégé).
  /[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,253}\.[a-zA-Z]{2,24}/g,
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

// ───────────────────────── Noms de fichiers produits ─────────────────────────

/**
 * Nom de fichier sûr à partir d'un nom non maîtrisé (pièce jointe d'un PDF,
 * fichier déposé) : dernier segment du chemin seulement — « ../../x.lnk »
 * devient « x.lnk » —, caractères de contrôle et caractères interdits par
 * Windows remplacés, « . » et « .. » refusés, longueur bornée.
 */
export function safeFileName(name: string, fallback = 'piece-jointe'): string {
  const segment = String(name ?? '').split(/[\\/]/).pop() ?? '';
  let clean = '';
  for (const char of segment) {
    const code = char.codePointAt(0) ?? 0;
    clean += code < 0x20 || code === 0x7f || '<>:"|?*'.includes(char) ? '_' : char;
  }
  clean = clean.trim().replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (!clean) return fallback;
  if (clean.length > 120) {
    const dot = clean.lastIndexOf('.');
    const extension = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : '';
    clean = clean.slice(0, 120 - extension.length) + extension;
  }
  return clean;
}

/** Rend un nom unique dans une archive : « a.txt », « a (2).txt », « a (3).txt »… */
export function uniqueFileName(name: string, used: Set<string>): string {
  let candidate = name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${extension}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/** Nom sans sa dernière extension ; « document » si le nom est vide. */
export function baseName(name: string): string {
  const safe = safeFileName(name, 'document');
  const dot = safe.lastIndexOf('.');
  const base = (dot > 0 ? safe.slice(0, dot) : safe).trim();
  return base || 'document';
}

/**
 * Nom du fichier produit, toujours dérivé du fichier d'entrée :
 * `outputName('Bail 2024.pdf', 'pivoté')` → « Bail 2024_pivoté.pdf ».
 */
export function outputName(source: string | { name: string }, suffix = '', extension = 'pdf'): string {
  const base = baseName(typeof source === 'string' ? source : source.name);
  return `${base}${suffix ? '_' + suffix : ''}.${extension}`;
}

// ───────────────────────── Texte inséré dans du HTML ou du XML ─────────────────────────

/** Échappe & < > " ' : un texte extrait d'un PDF ne peut plus injecter de balise. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Retire les caractères interdits en XML 1.0 (caractères de contrôle,
 * demi-codets isolés). Un seul d'entre eux, venu du texte d'un PDF, rendait
 * le .docx produit « endommagé » aux yeux de Word.
 */
export function xmlSafeText(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const allowed = code === 0x9 || code === 0xa || code === 0xd
      || (code >= 0x20 && code <= 0xd7ff)
      || (code >= 0xe000 && code <= 0xfffd)
      || code >= 0x10000;
    if (allowed) out += char;
  }
  return out;
}

// ───────────────────────── Lecture des options ─────────────────────────

export type OptionValues = Record<string, string | number> | undefined;

/**
 * Valeur numérique d'une option, bornée. Un champ vidé (`''`), absent ou non
 * numérique rend `fallback` — alors que `Number(x || défaut)` transformait
 * aussi un 0 légitime en valeur par défaut.
 */
export function numberOption(options: OptionValues, key: string, fallback: number, min = -Infinity, max = Infinity): number {
  const raw = options?.[key];
  const value = raw === undefined || raw === '' ? NaN : Number(raw);
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : fallback));
}

export function textOption(options: OptionValues, key: string, fallback = ''): string {
  const raw = options?.[key];
  const value = raw === undefined ? '' : String(raw).trim();
  return value || fallback;
}

/** Case à cocher : la valeur est stockée sous la forme « oui » / « non ». */
export function flagOption(options: OptionValues, key: string, fallback = false): boolean {
  const raw = options?.[key];
  if (raw === undefined || raw === '') return fallback;
  return raw === 'oui' || raw === 'true' || raw === 1 || raw === '1';
}

// ───────────────────────── Sélection de pages (stricte) ─────────────────────────

function parseRangePart(part: string, total: number): number[] | null {
  if (/^\d{1,9}$/.test(part)) {
    const n = parseInt(part, 10);
    return n >= 1 && n <= total ? [n - 1] : null;
  }
  const range = part.match(/^(\d{1,9}) ?- ?(\d{1,9})?$/);
  if (!range) return null;
  const a = parseInt(range[1], 10);
  const b = range[2] ? parseInt(range[2], 10) : total; // « 5- » : jusqu'à la fin
  if (a < 1 || b < 1 || a > total || b > total) return null;
  const out: number[] = [];
  const step = a <= b ? 1 : -1; // « 5-2 » : ordre décroissant conservé
  for (let i = a; step > 0 ? i <= b : i >= b; i += step) out.push(i - 1);
  return out;
}

export interface PageRangeAnalysis {
  /** Un groupe d'indices (à partir de 0) par élément saisi, dans l'ordre. */
  groups: number[][];
  /** Éléments saisis qui ne désignent aucune page du document. */
  invalid: string[];
}

/** Analyse « 1, 3, 5-9, 12- » sans rien ignorer en silence. */
export function analysePageRanges(spec: string, total: number): PageRangeAnalysis {
  const groups: number[][] = [];
  const invalid: string[] = [];
  for (const raw of spec.split(/[,;]/)) {
    const part = raw.trim().replace(/\s+/g, ' ');
    if (!part) continue;
    const indices = parseRangePart(part, total);
    if (indices) groups.push(indices);
    else invalid.push(part);
  }
  return { groups, invalid };
}

export function pageRangeError(invalid: string[], total: number): string {
  const list = invalid.map((part) => `« ${part} »`).join(', ');
  return `Pages non reconnues : ${list}. Le document compte ${total} page${total > 1 ? 's' : ''} : écrivez des numéros de 1 à ${total} séparés par des virgules, ou des plages comme « 2-5 ».`;
}

/**
 * Indices des pages désignées, dans l'ordre saisi. Lève une erreur qui nomme
 * les éléments invalides. Une saisie vide rend toutes les pages si
 * `emptyMeansAll`, sinon une liste vide (l'appelant formule sa propre demande).
 */
export function resolvePageSelection(spec: string, total: number, emptyMeansAll = false): number[] {
  if (!spec.trim()) return emptyMeansAll ? Array.from({ length: total }, (_, i) => i) : [];
  const { groups, invalid } = analysePageRanges(spec, total);
  if (invalid.length) throw new Error(pageRangeError(invalid, total));
  return groups.flat();
}

/** Découpe d'un document : une page par fichier, toutes les N pages, ou par plages. */
export function splitGroups(
  total: number,
  mode: 'pages' | 'every' | 'ranges',
  settings: { every?: number; ranges?: string } = {},
): number[][] {
  if (mode === 'ranges') {
    const spec = settings.ranges ?? '';
    if (!spec.trim()) throw new Error('Indiquez les plages à découper (ex. « 1-3, 4-10 ») : chaque élément devient un fichier.');
    const { groups, invalid } = analysePageRanges(spec, total);
    if (invalid.length) throw new Error(pageRangeError(invalid, total));
    return groups;
  }
  const size = mode === 'every' ? Math.max(1, Math.floor(settings.every ?? 1)) : 1;
  const groups: number[][] = [];
  for (let start = 0; start < total; start += size) {
    groups.push(Array.from({ length: Math.min(size, total - start) }, (_, i) => start + i));
  }
  return groups;
}

// ───────────────────────── Erreurs de lecture d'un PDF ─────────────────────────

export const ENCRYPTED_PDF_MESSAGE =
  "Ce PDF est protégé par mot de passe : déverrouillez-le d'abord avec l'outil « Déverrouiller PDF ».";

/**
 * Message français pour une erreur levée par pdf-lib ou pdf.js à l'ouverture.
 * `assumeUnreadable` : toute erreur non reconnue est attribuée au fichier
 * (vrai pour pdf-lib, qui n'échoue qu'à l'analyse du document).
 */
export function pdfErrorMessage(error: unknown, fileName?: string, assumeUnreadable = false): string {
  const name = (error as { name?: string } | null)?.name ?? '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  const prefix = fileName ? `« ${fileName} » : ` : '';
  if (name === 'PasswordException' || name === 'EncryptedPDFError' || /is encrypted|password/i.test(message)) {
    return prefix + ENCRYPTED_PDF_MESSAGE;
  }
  const unreadable = name === 'InvalidPDFException' || name === 'MissingPDFException' || name === 'FormatError'
    || /no pdf header|failed to parse|invalid pdf|invalid object ref|invalid root|trailer/i.test(message);
  if (unreadable || assumeUnreadable) {
    return `${prefix}${fileName ? 'ce' : 'Ce'} fichier n'est pas un PDF lisible, ou il est endommagé. Essayez l'outil « Réparer PDF ».`;
  }
  // Panne du lecteur lui-même (moteur non chargé, hors ligne…) : on n'accuse pas le fichier.
  return `${prefix}${fileName ? 'le' : 'Le'} lecteur PDF n'a pas pu ouvrir ce fichier. Rechargez la page puis réessayez.`;
}

/** Vrai si le fichier semble chiffré (entrée /Encrypt près du début ou de la fin). */
export function looksEncrypted(bytes: Uint8Array): boolean {
  const needle = [0x2f, 0x45, 0x6e, 0x63, 0x72, 0x79, 0x70, 0x74]; // « /Encrypt »
  const scan = (from: number, to: number): boolean => {
    for (let i = Math.max(0, from); i <= to - needle.length; i++) {
      let j = 0;
      while (j < needle.length && bytes[i + j] === needle[j]) j++;
      if (j === needle.length) return true;
    }
    return false;
  };
  const span = 1024 * 1024;
  if (bytes.length <= 2 * span) return scan(0, bytes.length);
  return scan(0, span) || scan(bytes.length - span, bytes.length);
}

/**
 * Ouvre un PDF avec pdf-lib en traduisant les échecs : fichier chiffré,
 * fichier illisible, document sans page. À utiliser à la place de
 * `PDFDocument.load` dans les processeurs.
 */
export async function loadPdfDoc(file: File, options: { ignoreEncryption?: boolean } = {}): Promise<PDFDocument> {
  const { PDFDocument } = await loadPdfLib();
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(await file.arrayBuffer(), options);
  } catch (error) {
    throw new Error(pdfErrorMessage(error, file.name, true), { cause: error });
  }
  if (doc.getPageCount() === 0) throw new Error(`« ${file.name} » ne contient aucune page.`);
  return doc;
}

// ───────────────────────── pdf.js ─────────────────────────

/** Chargement unique de pdf.js (cinq copies de cette fonction existaient). */
export async function loadPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  // Worker servi par le site : même version que l'API, aucun CDN tiers.
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjsLib;
}

/**
 * Ouvre un PDF avec pdf.js, exécute `task`, puis libère toujours le document
 * (`destroy`), même en cas d'erreur : sans cela, le worker gardait chaque
 * fichier ouvert en mémoire jusqu'à la fermeture de l'onglet.
 */
export async function withPdfJsDoc<T>(file: File, task: (doc: PDFDocumentProxy) => Promise<T>): Promise<T> {
  const pdfjsLib = await loadPdfJs();
  let doc: PDFDocumentProxy;
  try {
    doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (error) {
    throw new Error(pdfErrorMessage(error, file.name), { cause: error });
  }
  try {
    if (doc.numPages === 0) throw new Error(`« ${file.name} » ne contient aucune page.`);
    return await task(doc);
  } finally {
    await doc.destroy();
  }
}

// ───────────────────────── Rendu et canvas ─────────────────────────

/** Les navigateurs refusent un canvas au-delà d'environ 16 384 px de côté. */
export const MAX_CANVAS_SIDE = 16000;
/** 50 millions de pixels, soit 200 Mo en RVBA : au-delà, l'onglet sature. */
export const MAX_CANVAS_PIXELS = 50_000_000;

/**
 * Dimensions de canvas bornées : une image ou une page démesurée (« bombe de
 * pixels ») est réduite en gardant ses proportions, au lieu d'allouer
 * plusieurs gigaoctets.
 */
export function fitCanvasSize(
  width: number,
  height: number,
  maxPixels = MAX_CANVAS_PIXELS,
  maxSide = MAX_CANVAS_SIDE,
): { width: number; height: number; scale: number } {
  if (!(width > 0) || !(height > 0)) return { width: 1, height: 1, scale: 1 };
  const scale = Math.min(1, maxSide / Math.max(width, height), Math.sqrt(maxPixels / (width * height)));
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
    scale,
  };
}

/** Échelle de rendu réduite si la page (en points) dépasserait les plafonds du canvas. */
export function capRenderScale(widthPt: number, heightPt: number, wanted: number): number {
  if (!(widthPt > 0) || !(heightPt > 0) || !(wanted > 0)) return 1;
  return wanted * fitCanvasSize(widthPt * wanted, heightPt * wanted).scale;
}

/** Échelle pdf.js correspondant à une résolution : 72 ppp = échelle 1. */
export const scaleForDpi = (dpi: number): number => dpi / 72;

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Échelle réellement appliquée (peut être inférieure à celle demandée). */
  scale: number;
  widthPt: number;
  heightPt: number;
}

function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Le navigateur n'a pas pu allouer la mémoire nécessaire au traitement de cette image.");
  return { canvas, ctx };
}

/** Rend une page pdf.js sur un canvas à fond blanc, à une échelle plafonnée. */
export async function renderPdfPage(page: PDFPageProxy, wantedScale: number): Promise<RenderedPage> {
  const base = page.getViewport({ scale: 1 });
  const scale = capRenderScale(base.width, base.height, wantedScale);
  const viewport = page.getViewport({ scale });
  const { canvas, ctx } = createCanvas(Math.max(1, Math.floor(viewport.width)), Math.max(1, Math.floor(viewport.height)));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;
  page.cleanup();
  return { canvas, ctx, scale, widthPt: base.width, heightPt: base.height };
}

/**
 * Dessine une image sur un canvas borné (voir fitCanvasSize), éventuellement
 * réduit à `maxWidth`, sur fond uni si demandé (le JPEG n'a pas de transparence).
 */
export function drawImageToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  settings: { background?: string; maxWidth?: number } = {},
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; scale: number } {
  const wanted = settings.maxWidth && settings.maxWidth > 0 && settings.maxWidth < width ? settings.maxWidth / width : 1;
  const fitted = fitCanvasSize(width * wanted, height * wanted);
  const { canvas, ctx } = createCanvas(fitted.width, fitted.height);
  if (settings.background) {
    ctx.fillStyle = settings.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx, scale: wanted * fitted.scale };
}

/** `canvas.toBlob` en promesse — sans l'aller-retour `fetch(canvas.toDataURL())`. */
export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Le navigateur n'a pas pu encoder l'image (mémoire insuffisante ou format non pris en charge)."))),
      type,
      quality,
    );
  });
}

/** Rend immédiatement la mémoire d'un canvas, sans attendre le ramasse-miettes. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/** Rend la main au navigateur pour que l'interface reste réactive. */
export const yieldToEventLoop = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** À appeler dans une longue boucle : cède la main toutes les `every` itérations. */
export async function pauseEvery(index: number, every = 4): Promise<void> {
  if (index % every === every - 1) await yieldToEventLoop();
}

/** Charge une image dans un élément <img> ; l'URL d'objet est toujours révoquée. */
export async function loadImageElement(file: Blob, label = 'Cette image'): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`${label} n'est pas lisible par ce navigateur.`));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Octets d'une URL de données en base64 (signature dessinée, QR code…). */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma === -1) throw new Error('Image intégrée illisible.');
  const payload = dataUrl.slice(comma + 1);
  const binary = /;base64/i.test(dataUrl.slice(0, comma)) ? atob(payload) : decodeURIComponent(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Dimensions réduites pour tenir dans un cadre, sans agrandir par défaut. */
export function fitInside(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
  allowUpscale = false,
): { width: number; height: number; scale: number } {
  const ratio = Math.min(maxWidth / width, maxHeight / height);
  const scale = allowUpscale ? ratio : Math.min(1, ratio);
  return { width: width * scale, height: height * scale, scale };
}

// ───────────────────────── Archives Office (docx, xlsx, pptx) ─────────────────────────

export const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024;
export const MAX_ARCHIVE_ENTRIES = 10_000;

/**
 * Refuse une archive dont le contenu décompressé serait démesuré (« bombe de
 * décompression ») : `checkFileSizes` ne voit que la taille compressée.
 * Rend un message d'erreur, ou `null` si l'archive est raisonnable.
 */
export function checkArchiveBudget(entries: { uncompressedSize: number }[], fileName = 'Ce fichier'): string | null {
  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    return `« ${fileName} » contient ${entries.length.toLocaleString('fr-FR')} éléments internes : c'est anormal pour un document, il n'est pas ouvert.`;
  }
  const total = entries.reduce((sum, entry) => sum + (Number.isFinite(entry.uncompressedSize) ? Math.max(0, entry.uncompressedSize) : 0), 0);
  if (total > MAX_ARCHIVE_BYTES) {
    return `« ${fileName} » occuperait ${formatBytes(total)} une fois décompressé (limite : ${formatBytes(MAX_ARCHIVE_BYTES)}) : il n'est pas ouvert, pour ne pas saturer la mémoire du navigateur.`;
  }
  return null;
}

/** Vérifie un fichier Office (archive ZIP) avant de le confier à un analyseur. */
export async function assertOfficeArchive(file: File): Promise<void> {
  const JSZip = (await import('jszip')).default;
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error(`« ${file.name} » n'est pas un document Office lisible (archive invalide). Les anciens formats .doc, .xls et .ppt ne sont pas pris en charge.`);
  }
  const entries = Object.values(zip.files).map((entry) => ({
    uncompressedSize: (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0,
  }));
  const problem = checkArchiveBudget(entries, file.name);
  if (problem) throw new Error(problem);
}

/** Diapositives d'un .pptx dans l'ordre numérique (slide2 avant slide10). */
export function sortSlideNames(names: string[]): string[] {
  const numberOf = (name: string) => parseInt(name.slice(name.lastIndexOf('slide') + 5), 10);
  return names
    .filter((name) => /^ppt\/slides\/slide\d{1,6}\.xml$/.test(name))
    .sort((a, b) => numberOf(a) - numberOf(b));
}

// ───────────────────────── Images vers PDF ─────────────────────────

/** Dimensions déclarées dans l'en-tête d'un PNG, sans le décoder. */
export function pngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || sniffImageType(bytes) !== 'png') return null;
  const read = (offset: number) =>
    ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
  return { width: read(16), height: read(20) };
}

/** Décode une image par le navigateur et la réencode en JPEG, sur un canvas borné. */
async function rasterToJpeg(file: File): Promise<ArrayBuffer> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`« ${file.name} » n'est pas une image lisible par ce navigateur.`);
  }
  try {
    // Fond blanc : le JPEG n'a pas de transparence.
    const { canvas } = drawImageToCanvas(bitmap, bitmap.width, bitmap.height, { background: '#ffffff' });
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    releaseCanvas(canvas);
    return await blob.arrayBuffer();
  } finally {
    bitmap.close();
  }
}

/**
 * Incorpore une image dans un PDF. Le type est lu dans les octets, pas dans
 * le nom ni dans `file.type` (parfois vide) : PNG et JPEG sont incorporés tels
 * quels ; WebP, BMP et les autres formats passent par un canvas. Un PNG aux
 * dimensions démesurées passe aussi par le canvas borné, au lieu d'être
 * décodé en entier par pdf-lib.
 */
export async function embedImageFile(doc: PDFDocument, file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImageType(bytes);
  try {
    if (kind === 'png') {
      const size = pngDimensions(bytes);
      if (size && size.width * size.height <= MAX_CANVAS_PIXELS) return await doc.embedPng(bytes);
    } else if (kind === 'jpeg') {
      return await doc.embedJpg(bytes);
    }
  } catch {
    throw new Error(`« ${file.name} » est une image endommagée : elle n'a pas pu être ajoutée.`);
  }
  return doc.embedJpg(await rasterToJpeg(file));
}

// ───────────────────────── Mise en page ─────────────────────────

type MeasuringFont = { widthOfTextAtSize(text: string, size: number): number };

/**
 * Coupe un texte en lignes qui tiennent dans `maxWidth`, aux espaces. Un mot
 * plus large que la ligne est coupé caractère par caractère : plus rien ne
 * déborde de la page, et plus aucun mot n'est tranché à 80 caractères fixes.
 */
export function wrapText(text: string, font: MeasuringFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const raw of normalizeWhitespace(text).split('\n')) {
    let line = '';
    for (let word of raw.split(' ')) {
      while (word.length > 1 && font.widthOfTextAtSize(word, size) > maxWidth) {
        if (line) {
          lines.push(line);
          line = '';
        }
        // Recherche dichotomique de la plus longue tête qui tient.
        let low = 1;
        let high = word.length - 1;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (font.widthOfTextAtSize(word.slice(0, middle), size) <= maxWidth) low = middle;
          else high = middle - 1;
        }
        lines.push(word.slice(0, low));
        word = word.slice(low);
      }
      const candidate = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function formatPageNumber(format: string, n: number, total: number): string {
  switch (format) {
    case 'page-n-sur-total': return `Page ${n} sur ${total}`;
    case 'page-n': return `Page ${n}`;
    case 'n': return String(n);
    case 'tirets': return `- ${n} -`;
    default: return `${n} / ${total}`;
  }
}

/** Remplace {page}, {total}, {date} et {fichier} dans un en-tête ou un pied de page. */
export function expandTemplate(template: string, values: { page: number; total: number; date: string; fichier: string }): string {
  return template.replace(/\{(page|total|date|fichier)\}/g, (_, key: 'page' | 'total' | 'date' | 'fichier') => String(values[key]));
}

export interface Rgb { r: number; g: number; b: number }

/** « #1F3B61 » ou « #abc » → composantes entre 0 et 1 ; `fallback` si invalide. */
export function parseHexColor(hex: string | number | undefined, fallback: Rgb): Rgb {
  const value = String(hex ?? '').trim().replace(/^#/, '');
  const full = /^[0-9a-f]{3}$/i.test(value) ? value.split('').map((c) => c + c).join('') : value;
  if (!/^[0-9a-f]{6}$/i.test(full)) return fallback;
  const channel = (start: number) => parseInt(full.slice(start, start + 2), 16) / 255;
  return { r: channel(0), g: channel(2), b: channel(4) };
}

/** Formats de papier, en points (portrait). */
export const PAGE_FORMATS: Record<string, { label: string; size: [number, number] }> = {
  a3: { label: 'A3', size: [842, 1191] },
  a4: { label: 'A4', size: [595, 842] },
  a5: { label: 'A5', size: [420, 595] },
  a6: { label: 'A6', size: [298, 420] },
  b5: { label: 'B5', size: [499, 709] },
  letter: { label: 'Letter (US)', size: [612, 792] },
  legal: { label: 'Legal (US)', size: [612, 1008] },
  tabloid: { label: 'Tabloid (US)', size: [792, 1224] },
};

/** Nom du format de papier d'une page, à 2 points près, ou `null`. */
export function pageFormatName(width: number, height: number): string | null {
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  for (const { label, size } of Object.values(PAGE_FORMATS)) {
    if (Math.abs(short - size[0]) <= 2 && Math.abs(long - size[1]) <= 2) return label;
  }
  return null;
}

/**
 * Coin bas-gauche d'un bloc de `boxW × boxH` placé sur la page. Positions :
 * top-left, top-center, top-right, bottom-left, bottom-center, bottom-right, center.
 */
export function placeBox(
  position: string,
  pageW: number,
  pageH: number,
  boxW: number,
  boxH: number,
  margin: number,
): { x: number; y: number } {
  const x = position.endsWith('left') ? margin
    : position.endsWith('right') ? pageW - boxW - margin
    : (pageW - boxW) / 2;
  const y = position.startsWith('top') ? pageH - boxH - margin
    : position.startsWith('bottom') ? margin
    : (pageH - boxH) / 2;
  return { x, y };
}

export interface Box { x: number; y: number; width: number; height: number }

/**
 * Les deux moitiés d'une page, dans l'ordre de lecture tel qu'elle est
 * AFFICHÉE (gauche puis droite, ou haut puis bas), en tenant compte de sa
 * rotation : sur une page pivotée de 90°, « gauche » correspond au bas de la
 * page dans ses coordonnées propres.
 */
export function halfBoxes(box: Box, rotation: number, direction: 'vertical' | 'horizontal'): [Box, Box] {
  const angle = (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;
  const { x, y, width, height } = box;
  const left: Box = { x, y, width: width / 2, height };
  const right: Box = { x: x + width / 2, y, width: width / 2, height };
  const bottom: Box = { x, y, width, height: height / 2 };
  const top: Box = { x, y: y + height / 2, width, height: height / 2 };
  const vertical = direction === 'vertical';
  switch (angle) {
    case 90: return vertical ? [bottom, top] : [left, right];
    case 180: return vertical ? [right, left] : [bottom, top];
    case 270: return vertical ? [top, bottom] : [right, left];
    default: return vertical ? [left, right] : [top, bottom];
  }
}

/** Grille et feuille A4 pour N pages par feuille. */
export function gridFor(per: number): { cols: number; rows: number; sheet: [number, number] } {
  const layouts: Record<number, [number, number, boolean]> = {
    2: [2, 1, true], 4: [2, 2, false], 6: [3, 2, true], 8: [4, 2, true], 9: [3, 3, false], 16: [4, 4, false],
  };
  const [cols, rows, landscape] = layouts[per] ?? layouts[2];
  return { cols, rows, sheet: landscape ? [842, 595] : [595, 842] };
}

// ───────────────────────── CSV (écriture) ─────────────────────────

/**
 * Cellule CSV sûre. Un tableur interprète comme une formule une cellule qui
 * commence par = + - @ (ou tabulation, retour chariot) : on la préfixe d'une
 * apostrophe, sauf s'il s'agit d'un simple nombre signé. Les cellules contenant
 * le séparateur, un guillemet ou un saut de ligne sont mises entre guillemets.
 */
export function csvSafeCell(cell: string, separator = ';'): string {
  let value = cell.trim();
  const first = cell.charAt(0);
  const leading = value.charAt(0);
  const plainNumber = /^[+-]?\d[\d .,]{0,30}%?$/.test(value);
  if (first === '\t' || first === '\r' || ((leading === '=' || leading === '+' || leading === '-' || leading === '@') && !plainNumber)) {
    value = "'" + value;
  }
  return value.includes(separator) || /["\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function csvLine(cells: string[], separator = ';'): string {
  return cells.map((cell) => csvSafeCell(cell, separator)).join(separator);
}

// ───────────────────────── Pages vides ─────────────────────────

/**
 * Vrai si un flux de contenu de page ne dessine rien : ni texte (Tj, TJ, ', "),
 * ni image (Do, image en ligne), ni tracé peint. Une page numérisée blanche
 * contient une image : elle n'est pas considérée comme vide.
 */
export function isBlankContent(content: string): boolean {
  return !/(?:^|[\s\])>])(?:Tj|TJ|'|"|Do|S|s|f\*?|F|B\*?|b\*?|sh|EI)(?=\s|$)/.test(content);
}

// ───────────────────────── Mot de passe et chiffrement ─────────────────────────

export interface PasswordStrength {
  level: 'vide' | 'faible' | 'moyen' | 'fort';
  label: string;
}

/** Indication grossière de robustesse : longueur et variété des caractères. */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { level: 'vide', label: '' };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (password.length < 8 || classes < 2) {
    return { level: 'faible', label: 'Mot de passe faible : visez au moins 12 caractères mêlant lettres, chiffres et symboles.' };
  }
  if (password.length >= 12 && classes >= 3) return { level: 'fort', label: 'Mot de passe robuste.' };
  return { level: 'moyen', label: 'Mot de passe moyen : allongez-le pour mieux résister aux essais automatiques.' };
}

export interface EncryptionRequest {
  userPassword: string;
  ownerPassword?: string;
  allowPrint?: boolean;
  allowCopy?: boolean;
  allowModify?: boolean;
}

/**
 * Arguments qpdf pour un chiffrement AES-256. Les restrictions (impression,
 * copie, modification) n'ont de sens que si le mot de passe propriétaire
 * diffère du mot de passe d'ouverture : sinon, quiconque ouvre le fichier a
 * tous les droits. On le refuse donc explicitement.
 */
export function buildEncryptArgs(request: EncryptionRequest): string[] {
  const user = request.userPassword;
  if (!user) throw new Error('Veuillez saisir un mot de passe.');
  const owner = request.ownerPassword || user;
  // Vérifié sur le build WebAssembly : qpdf lit un mot de passe commençant par
  // « - » comme une option et échoue. On le dit clairement plutôt que de
  // laisser remonter « unknown argument ».
  if (user.startsWith('-') || owner.startsWith('-')) {
    throw new Error('Le moteur de chiffrement n\'accepte pas un mot de passe commençant par un tiret « - » : placez ce caractère ailleurs dans le mot de passe.');
  }
  const restrictions: string[] = [];
  if (request.allowPrint === false) restrictions.push('--print=none');
  if (request.allowCopy === false) restrictions.push('--extract=n');
  if (request.allowModify === false) restrictions.push('--modify=none');
  if (restrictions.length && owner === user) {
    throw new Error("Pour restreindre l'impression, la copie ou la modification, saisissez un mot de passe propriétaire différent du mot de passe d'ouverture.");
  }
  return ['--encrypt', user, owner, '256', ...restrictions, '--', 'in.pdf', 'out.pdf'];
}

// ───────────────────────── Signets ─────────────────────────

/** Ajoute un plan (signets de premier niveau) pointant chacun vers une page. */
export async function addOutline(doc: PDFDocument, entries: { title: string; pageIndex: number }[]): Promise<void> {
  if (!entries.length) return;
  const { PDFName, PDFHexString } = await loadPdfLib();
  const context = doc.context;
  const outlineRef = context.nextRef();
  const refs = entries.map(() => context.nextRef());
  entries.forEach((entry, i) => {
    const item = context.obj({
      Title: PDFHexString.fromText(entry.title),
      Parent: outlineRef,
      Dest: [doc.getPage(entry.pageIndex).ref, PDFName.of('Fit')],
    });
    if (i > 0) item.set(PDFName.of('Prev'), refs[i - 1]);
    if (i < entries.length - 1) item.set(PDFName.of('Next'), refs[i + 1]);
    context.assign(refs[i], item);
  });
  context.assign(outlineRef, context.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: entries.length }));
  doc.catalog.set(PDFName.of('Outlines'), outlineRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}
