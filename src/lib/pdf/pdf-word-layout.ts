// Reconstitution de la mise en page d'un PDF pour l'export Word.
//
// Module pur : il ne connaît ni MuPDF ni la bibliothèque docx. Il reçoit, pour
// chaque page, des segments de texte positionnés (coordonnées en points,
// origine en haut à gauche), des images et des filets vectoriels, et rend des
// blocs : paragraphes, tableaux, images, regroupés en régions d'une ou deux
// colonnes. Tout est déduit des positions ; rien n'est deviné ailleurs.

export interface Span {
  text: string;
  /** Famille de police, déjà normalisée (« Arial », « Times New Roman »…). */
  font: string;
  /** Corps en points. */
  size: number;
  bold: boolean;
  italic: boolean;
  /** Couleur RVB hexadécimale sans « # », absente pour le noir. */
  color?: string;
}

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Segment de texte d'une seule ligne : un morceau continu, sans grand blanc. */
export interface TextLine extends Box {
  baseline: number;
  size: number;
  spans: Span[];
}

export interface PageImage extends Box {
  data: Uint8Array;
  type: 'png' | 'jpg';
}

export interface PageInput {
  width: number;
  height: number;
  lines: TextLine[];
  images: PageImage[];
  /** Rectangles et traits vectoriels (bordures de tableau, filets). */
  rules: Box[];
}

export type Align = 'left' | 'center' | 'right' | 'justify';

export interface ParagraphBlock {
  kind: 'paragraph';
  runs: Span[];
  align: Align;
  /** Retrait gauche par rapport au bord de la colonne, en points. */
  indentLeft: number;
  /** Retrait de première ligne (négatif : retrait suspendu). */
  firstLine: number;
  indentRight: number;
  /** Espace au-dessus du bloc, en points. */
  spaceBefore: number;
  /** Interligne (distance entre lignes de base), en points. */
  lineGap: number;
  size: number;
  lineCount: number;
  heading?: 1 | 2 | 3;
  /** Taquets de tabulation (positions depuis le bord de la colonne) ; présents si le texte contient « \t ». */
  tabs?: { position: number; align: 'left' | 'right' }[];
}

export interface TableBlock {
  kind: 'table';
  /** Lignes → cellules → textes de la cellule. */
  rows: Span[][][];
  columnWidths: number[];
  indentLeft: number;
  spaceBefore: number;
  bordered: boolean;
  headerRow: boolean;
}

export interface ImageBlock {
  kind: 'image';
  image: PageImage;
  width: number;
  height: number;
  indentLeft: number;
  align: 'left' | 'center' | 'right';
  spaceBefore: number;
  /**
   * Image flottante, à sa position exacte sur la page (en points depuis le coin
   * haut gauche) : utilisée quand du texte se trouve à côté d'elle (logo à côté
   * d'un nom, photo dans un encadré). Le texte l'habille au lieu de passer dessous.
   */
  floating?: { x: number; y: number };
}

export type Block = ParagraphBlock | TableBlock | ImageBlock;

export interface Region {
  /** Une colonne, ou deux lues de gauche à droite. */
  columns: Block[][];
  /** Largeur de chaque colonne, en points (une seule : toute la largeur utile). */
  columnWidths: number[];
  columnGap: number;
}

export interface RunningBlock {
  /** Distance au bord de la page (haut pour l'en-tête, bas pour le pied), en points. */
  distance: number;
  paragraphs: ParagraphBlock[];
}

export interface PageLayout {
  width: number;
  height: number;
  margins: { top: number; right: number; bottom: number; left: number };
  regions: Region[];
  /** Texte courant en haut de page (titre courant…), repris en en-tête Word. */
  header?: RunningBlock;
  /** Texte courant en bas de page (numéro, mention…), repris en pied de page Word. */
  footer?: RunningBlock;
}

export interface DocumentStats {
  /** Corps du texte courant (le plus fréquent, pondéré par le nombre de caractères). */
  bodySize: number;
  /** Textes de haut ou de bas de page répétés sur plusieurs pages (chiffres neutralisés). */
  runningTexts?: Set<string>;
  /** Corps des titres, du plus grand au plus petit (trois niveaux au plus). */
  headingSizes: number[];
}

const BULLET = /^([•●▪■◦○‣∙·\-–—*]|\d{1,3}[.)]|[a-z][.)])\s/u;

const spanText = (line: TextLine): string => line.spans.map((s) => s.text).join('');
const charCount = (line: TextLine): number => spanText(line).replace(/\s/g, '').length;
const isBoldLine = (line: TextLine): boolean => line.spans.every((s) => s.bold || !s.text.trim());
const roundHalf = (n: number): number => Math.round(n * 2) / 2;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** Statistiques communes à tout le document : corps courant et corps des titres. */
/** Clé d'un texte courant : chiffres neutralisés, casse et blancs ignorés. */
export const runningKey = (text: string): string => text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
/** Numéro de page seul : « 3 », « - 3 - », « Page 3 », « 3 / 12 », « Page 3 sur 12 ». */
const PAGE_NUMBER = /^[-–—\s]*(page\s*)?#(\s*(\/|sur|of)\s*#)?[-–—\s]*$/i;
const inTopZone = (l: TextLine, h: number) => l.y1 < h * 0.09;
const inBottomZone = (l: TextLine, h: number) => l.y0 > h * 0.91;

export function documentStats(pages: PageInput[]): DocumentStats {
  // Textes des zones de haut et de bas de page, comptés une fois par page.
  const zoneCounts = new Map<string, number>();
  for (const page of pages) {
    const seen = new Set<string>();
    for (const line of page.lines) {
      if (inTopZone(line, page.height) || inBottomZone(line, page.height)) seen.add(runningKey(spanText(line)));
    }
    for (const key of seen) zoneCounts.set(key, (zoneCounts.get(key) ?? 0) + 1);
  }
  const runningTexts = new Set([...zoneCounts.entries()].filter(([key, n]) => n >= 2 || PAGE_NUMBER.test(key)).map(([key]) => key));
  const weights = new Map<number, number>();
  for (const page of pages) {
    for (const line of page.lines) {
      const size = roundHalf(line.size);
      weights.set(size, (weights.get(size) ?? 0) + charCount(line));
    }
  }
  let bodySize = 11;
  let best = -1;
  for (const [size, weight] of weights) {
    if (weight > best) { best = weight; bodySize = size; }
  }
  const headingSizes = [...weights.keys()]
    .filter((s) => s >= bodySize * 1.25)
    .sort((a, b) => b - a)
    .slice(0, 3);
  return { bodySize, headingSizes, runningTexts };
}

/** Fusionne les morceaux voisins de même style. */
export function mergeSpans(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const last = out[out.length - 1];
    if (last && last.font === span.font && Math.abs(last.size - span.size) < 0.3 && last.bold === span.bold
      && last.italic === span.italic && last.color === span.color) {
      last.text += span.text;
    } else {
      out.push({ ...span });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Colonnes
// ---------------------------------------------------------------------------

interface Item extends Box { line?: TextLine; image?: PageImage }

interface Gutter { start: number; end: number }

/** Cherche un couloir vertical vide vers le milieu de la page (colonnes de texte). */
function findGutter(items: Item[], left: number, right: number): Gutter | null {
  const width = right - left;
  if (width <= 0) return null;
  const narrow = items.filter((it) => it.line && it.x1 - it.x0 < width * 0.55);
  if (narrow.length < 4) return null;
  const covered = new Uint8Array(Math.ceil(width) + 1);
  for (const it of narrow) {
    for (let x = Math.max(0, Math.floor(it.x0 - left)); x <= Math.min(covered.length - 1, Math.ceil(it.x1 - left)); x++) covered[x] = 1;
  }
  let best: Gutter | null = null;
  let start = -1;
  for (let x = 0; x <= covered.length; x++) {
    const empty = x < covered.length && covered[x] === 0;
    if (empty && start < 0) start = x;
    if (!empty && start >= 0) {
      const g = { start: left + start, end: left + x };
      const center = (g.start + g.end) / 2;
      if (g.end - g.start >= 8 && center > left + width * 0.3 && center < left + width * 0.7
        && (!best || g.end - g.start > best.end - best.start)) best = g;
      start = -1;
    }
  }
  return best;
}

interface RawRegion { columns: Item[][]; gap: number }

/** Découpe la page en régions : pleine largeur, ou deux colonnes lues l'une après l'autre. */
function splitRegions(items: Item[], left: number, right: number): RawRegion[] {
  const sorted = [...items].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const gutter = findGutter(sorted, left, right);
  if (!gutter) return sorted.length ? [{ columns: [sorted], gap: 0 }] : [];

  const side = (it: Item): 'L' | 'R' | 'S' =>
    it.x1 <= gutter.start + 1 ? 'L' : it.x0 >= gutter.end - 1 ? 'R' : 'S';

  // Suites d'éléments non « traversants », séparées par ceux qui enjambent le couloir.
  const runs: { items: Item[]; spanning: boolean }[] = [];
  for (const it of sorted) {
    const spanning = side(it) === 'S';
    const last = runs[runs.length - 1];
    if (last && last.spanning === spanning) last.items.push(it);
    else runs.push({ items: [it], spanning });
  }

  const regions: RawRegion[] = [];
  const pushSingle = (list: Item[]) => {
    const last = regions[regions.length - 1];
    if (last && last.columns.length === 1) last.columns[0]!.push(...list);
    else regions.push({ columns: [[...list]], gap: 0 });
  };
  for (const run of runs) {
    if (run.spanning) { pushSingle(run.items); continue; }
    const l = run.items.filter((it) => side(it) === 'L');
    const r = run.items.filter((it) => side(it) === 'R');
    const lText = l.filter((it) => it.line);
    const rText = r.filter((it) => it.line);
    const lWidth = gutter.start - left;
    const rWidth = right - gutter.end;
    // De vraies colonnes de texte : plusieurs lignes de chaque côté, qui
    // remplissent leur colonne (sinon il s'agit d'un tableau ou d'étiquettes).
    const isColumns = lText.length >= 3 && rText.length >= 3
      && median(lText.map((it) => it.x1 - it.x0)) >= lWidth * 0.6
      && median(rText.map((it) => it.x1 - it.x0)) >= rWidth * 0.6;
    if (isColumns) regions.push({ columns: [l, r], gap: gutter.end - gutter.start });
    else pushSingle(run.items);
  }
  for (const region of regions) {
    for (const col of region.columns) col.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  }
  return regions;
}

// ---------------------------------------------------------------------------
// Lignes visuelles, tableaux, paragraphes
// ---------------------------------------------------------------------------

interface Row { items: Item[]; y0: number; y1: number; baseline: number; image?: PageImage }

function buildRows(items: Item[]): Row[] {
  const rows: Row[] = [];
  for (const it of items) {
    if (it.image) { rows.push({ items: [it], y0: it.y0, y1: it.y1, baseline: it.y1, image: it.image }); continue; }
    const line = it.line!;
    const tol = Math.max(2, line.size * 0.4);
    const row = rows.find((r) => !r.image && Math.abs(r.baseline - line.baseline) <= tol);
    if (row) {
      row.items.push(it);
      row.y0 = Math.min(row.y0, it.y0);
      row.y1 = Math.max(row.y1, it.y1);
    } else {
      rows.push({ items: [it], y0: it.y0, y1: it.y1, baseline: line.baseline });
    }
  }
  for (const r of rows) r.items.sort((a, b) => a.x0 - b.x0);
  return rows.sort((a, b) => a.y0 - b.y0);
}

interface Interval { x0: number; x1: number }

/** Colonnes d'un tableau : projection des cellules, intervalles fusionnés. */
function tableColumns(rows: Row[]): Interval[] {
  const intervals = rows.flatMap((r) => r.items.map((it) => ({ x0: it.x0, x1: it.x1 })))
    .sort((a, b) => a.x0 - b.x0);
  const merged: Interval[] = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (last && iv.x0 <= last.x1 + 3) last.x1 = Math.max(last.x1, iv.x1);
    else merged.push({ ...iv });
  }
  return merged;
}

function rowFitsColumns(row: Row, cols: Interval[]): boolean {
  const used = new Set<number>();
  for (const it of row.items) {
    const idx = cols.findIndex((c) => it.x0 >= c.x0 - 1 && it.x1 <= c.x1 + 1);
    if (idx < 0) return false;
    used.add(idx);
  }
  return used.size >= 1;
}

const spansOfItems = (items: Item[]): Span[] => {
  const spans: Span[] = [];
  items.forEach((it, i) => {
    if (i > 0) spans.push({ ...it.line!.spans[0]!, text: ' ' });
    spans.push(...it.line!.spans);
  });
  return mergeSpans(spans);
};

/** Ordonnées des filets horizontaux (traits fins, bords haut et bas des rectangles). */
function horizontalEdges(rules: Box[]): number[] {
  const ys: number[] = [];
  for (const r of rules) {
    if (r.x1 - r.x0 < 20) continue;
    if (r.y1 - r.y0 < 3) ys.push((r.y0 + r.y1) / 2);
    else ys.push(r.y0, r.y1);
  }
  return ys;
}

/**
 * Regroupe les lignes visuelles d'un tableau en lignes logiques : le texte d'une
 * cellule replié sur plusieurs lignes reste dans la même cellule.
 *  - tableau à filets : une nouvelle ligne commence seulement après un filet ;
 *  - tableau sans filet : une ligne dont la première colonne est vide, collée à
 *    la précédente, la prolonge.
 */
function logicalRows(rows: Row[], cols: Interval[], rules: Box[]): Row[][] {
  const edges = horizontalEdges(rules);
  const box = { x0: cols[0]!.x0 - 6, x1: cols[cols.length - 1]!.x1 + 6 };
  const inside = rules.filter((r) => r.x1 >= box.x0 && r.x0 <= box.x1);
  const ruled = inside.length > 0 && edges.some((y) => y > rows[0]!.y1 - 1 && y < rows[rows.length - 1]!.y0 + 1);
  const groups: Row[][] = [];
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    let continuation = false;
    if (prev) {
      if (ruled) {
        continuation = !horizontalEdges(inside).some((y) => y >= prev.y1 - 1.5 && y <= row.y0 + 1.5);
      } else {
        const size = row.items[0]!.line!.size;
        const firstColEmpty = !row.items.some((it) => it.x0 <= cols[0]!.x1 + 1);
        continuation = firstColEmpty && row.baseline - prev.baseline <= size * 1.35 && i > 1;
      }
    }
    if (continuation) groups[groups.length - 1]!.push(row);
    else groups.push([row]);
  });
  return groups;
}

function makeTable(rows: Row[], cols: Interval[], colLeft: number, rules: Box[], spaceBefore: number): TableBlock {
  const groups = logicalRows(rows, cols, rules);
  const cells = groups.map((group) => cols.map((c) =>
    spansOfItems(group.flatMap((row) => row.items.filter((it) => it.x0 >= c.x0 - 1 && it.x1 <= c.x1 + 1)))));
  // Bornes des colonnes : à mi-chemin entre deux colonnes voisines.
  const edges = [cols[0]!.x0 - 3];
  for (let i = 1; i < cols.length; i++) edges.push((cols[i - 1]!.x1 + cols[i]!.x0) / 2);
  edges.push(cols[cols.length - 1]!.x1 + 6);
  const columnWidths = edges.slice(1).map((e, i) => Math.max(12, e - edges[i]!));
  const box = { x0: edges[0]!, x1: edges[edges.length - 1]!, y0: rows[0]!.y0, y1: rows[rows.length - 1]!.y1 };
  const bordered = rules.some((r) => r.x1 >= box.x0 - 4 && r.x0 <= box.x1 + 4 && r.y1 >= box.y0 - 6 && r.y0 <= box.y1 + 6);
  const headerRow = groups.length > 1 && groups[0]!.every((r) => r.items.every((it) => isBoldLine(it.line!)))
    && rows.slice(groups[0]!.length).some((r) => r.items.some((it) => !isBoldLine(it.line!)));
  return {
    kind: 'table', rows: cells, columnWidths, indentLeft: Math.max(0, edges[0]! - colLeft),
    spaceBefore, bordered, headerRow,
  };
}

interface ColumnBounds { left: number; right: number; top: number }

function headingLevel(size: number, stats: DocumentStats): 1 | 2 | 3 | undefined {
  if (size < stats.bodySize * 1.25) return undefined;
  const idx = stats.headingSizes.findIndex((s) => Math.abs(s - roundHalf(size)) < 0.3);
  return (idx < 0 ? 3 : Math.min(3, idx + 1)) as 1 | 2 | 3;
}

function paragraphFromLines(lines: TextLine[], bounds: ColumnBounds, textRight: number, spaceBefore: number, stats: DocumentStats): ParagraphBlock {
  const first = lines[0]!;
  const width = bounds.right - bounds.left;
  const tol = Math.max(3, width * 0.015);
  const size = median(lines.map((l) => l.size));
  const gaps = lines.slice(1).map((l, i) => l.baseline - lines[i]!.baseline);
  const lineGap = gaps.length ? median(gaps) : size * 1.2;
  const bodyLeft = lines.length > 1 ? Math.min(...lines.slice(1).map((l) => l.x0)) : first.x0;
  const center = (bounds.left + bounds.right) / 2;
  const isCentered = (l: TextLine) => Math.abs((l.x0 + l.x1) / 2 - center) <= Math.max(4, width * 0.03) && l.x0 - bounds.left > width * 0.08;
  // Le bord droit de référence est celui du texte de la colonne (la marge droite de Word peut être plus large).
  const isRight = (l: TextLine) => Math.abs(l.x1 - textRight) <= tol && l.x0 - bounds.left > width * 0.3;
  const isFull = (l: TextLine) => Math.abs(l.x1 - textRight) <= tol;

  let align: Align = 'left';
  if (lines.every(isCentered)) align = 'center';
  else if (lines.every(isRight)) align = 'right';
  else if (lines.length >= 2 && lines.slice(0, -1).every(isFull)
    && lines.slice(0, -1).some((l) => spanText(l).trim().includes(' '))) align = 'justify';

  const runs: Span[] = [];
  lines.forEach((line, i) => {
    if (i > 0) {
      const prev = runs[runs.length - 1];
      // Mot coupé en fin de ligne : on recolle sans espace, trait d'union conservé.
      if (!(prev && /[\p{L}]-$/u.test(prev.text))) runs.push({ ...line.spans[0]!, text: ' ' });
    }
    runs.push(...line.spans);
  });

  const indentLeft = align === 'center' || align === 'right' ? 0 : Math.max(0, bodyLeft - bounds.left);
  return {
    kind: 'paragraph',
    runs: mergeSpans(runs),
    align,
    indentLeft,
    firstLine: align === 'center' || align === 'right' ? 0 : first.x0 - bodyLeft,
    indentRight: align === 'justify' || align === 'right' ? Math.max(0, bounds.right - textRight) : 0,
    spaceBefore,
    lineGap,
    size,
    lineCount: lines.length,
    heading: lines.length <= 3 ? headingLevel(size, stats) : undefined,
  };
}

function tabParagraph(row: Row, bounds: ColumnBounds, textRight: number, spaceBefore: number, stats: DocumentStats): ParagraphBlock {
  const spans: Span[] = [];
  const tabs: { position: number; align: 'left' | 'right' }[] = [];
  const width = bounds.right - bounds.left;
  row.items.forEach((it, i) => {
    if (i > 0) {
      spans.push({ ...it.line!.spans[0]!, text: '\t' });
      // Dernier morceau calé sur le bord droit du texte : taquet aligné à droite.
      const flushRight = i === row.items.length - 1 && Math.abs(it.x1 - textRight) <= Math.max(3, width * 0.015);
      tabs.push(flushRight
        ? { position: Math.max(0, it.x1 - bounds.left), align: 'right' }
        : { position: Math.max(0, it.x0 - bounds.left), align: 'left' });
    }
    spans.push(...it.line!.spans);
  });
  const firstX = row.items[0]!.x0;
  const size = median(row.items.map((it) => it.line!.size));
  return {
    kind: 'paragraph', runs: mergeSpans(spans), align: 'left',
    indentLeft: 0, firstLine: Math.max(0, firstX - bounds.left), indentRight: 0,
    spaceBefore, lineGap: size * 1.2, size, lineCount: 1, tabs,
    heading: headingLevel(size, stats),
  };
}

/** Une ligne s'ajoute-t-elle au paragraphe en cours ? */
function continuesParagraph(current: TextLine[], next: TextLine, textRight: number, width: number): boolean {
  const last = current[current.length - 1]!;
  if (Math.abs(next.size - last.size) > 0.6) return false;
  const gap = next.baseline - last.baseline;
  if (gap <= 0 || gap > last.size * 1.75) return false;
  if (current.length >= 2) {
    const prevGap = last.baseline - current[current.length - 2]!.baseline;
    if (Math.abs(gap - prevGap) > last.size * 0.25) return false;
  }
  if (isBoldLine(last) !== isBoldLine(next)) return false;
  if (BULLET.test(spanText(next).trimStart())) return false;
  const tol = Math.max(3, width * 0.015);
  const lastFull = Math.abs(last.x1 - textRight) <= Math.max(tol, width * 0.12);
  const center = (l: TextLine) => (l.x0 + l.x1) / 2;
  const bothCentered = Math.abs(center(last) - center(next)) <= 4 && !lastFull;
  if (!lastFull && !bothCentered) return false;
  if (bothCentered) return true;
  if (current.length === 1) return next.x0 <= current[0]!.x0 + 2;
  return Math.abs(next.x0 - current[1]!.x0) <= 2;
}

function layoutColumn(items: Item[], bounds: ColumnBounds, rules: Box[], stats: DocumentStats): Block[] {
  const blocks: Block[] = [];
  const rows = buildRows(items);
  const textItems = items.filter((it) => it.line);
  const textRight = textItems.length ? Math.max(...textItems.map((it) => it.x1)) : bounds.right;
  const width = bounds.right - bounds.left;
  let bottom = bounds.top;
  const before = (y0: number) => Math.max(0, y0 - bottom);

  let i = 0;
  let pending: TextLine[] = [];
  let pendingTop = 0;
  const flush = () => {
    if (!pending.length) return;
    blocks.push(paragraphFromLines(pending, bounds, textRight, pendingTop, stats));
    pending = [];
  };

  while (i < rows.length) {
    const row = rows[i]!;

    // Tableau : au moins deux lignes de plusieurs cellules alignées sur les mêmes colonnes.
    if (!row.image && row.items.length >= 2) {
      let j = i + 1;
      let cols = tableColumns([row]);
      while (j < rows.length) {
        const next = rows[j]!;
        if (next.image) break;
        const prev = rows[j - 1]!;
        if (next.y0 - prev.y1 > Math.max(prev.items[0]!.line!.size, 8) * 2.2) break;
        const candidate = tableColumns(rows.slice(i, j + 1));
        if (candidate.length < 2) break;
        const fits = rows.slice(i, j + 1).every((r) => rowFitsColumns(r, candidate));
        // Une ligne d'une seule cellule n'entre que si elle tombe dans une colonne existante.
        if (!fits || (next.items.length === 1 && !cols.some((c) => next.items[0]!.x0 >= c.x0 - 3 && next.items[0]!.x0 <= c.x1))) break;
        cols = candidate;
        j++;
      }
      const tableRows = rows.slice(i, j);
      // La dernière ligne d'une seule cellule n'est pas gardée dans le tableau.
      // (sauf si elle prolonge une cellule de la ligne précédente).
      while (tableRows.length > 1 && tableRows[tableRows.length - 1]!.items.length === 1) {
        const groups = logicalRows(tableRows, tableColumns(tableRows), rules);
        if (groups[groups.length - 1]!.length > 1) break;
        tableRows.pop();
        j--;
      }
      const multi = tableRows.filter((r) => r.items.length >= 2).length;
      if (tableRows.length >= 2 && multi >= 2 && cols.length >= 2) {
        flush();
        const finalCols = tableColumns(tableRows);
        blocks.push(makeTable(tableRows, finalCols, bounds.left, rules, before(tableRows[0]!.y0)));
        bottom = tableRows[tableRows.length - 1]!.y1;
        i = j;
        continue;
      }
      flush();
      blocks.push(tabParagraph(row, bounds, textRight, before(row.y0), stats));
      bottom = row.y1;
      i++;
      continue;
    }

    if (row.image) {
      const img = row.image;
      // Du texte à côté de l'image (même hauteur) : image flottante, hors du fil.
      const beside = textItems.some((it) => it.y0 < img.y1 - 2 && it.y1 > img.y0 + 2 && (it.x0 >= img.x1 - 2 || it.x1 <= img.x0 + 2));
      if (beside) {
        blocks.push({
          kind: 'image', image: img, width: img.x1 - img.x0, height: img.y1 - img.y0,
          indentLeft: 0, align: 'left', spaceBefore: 0, floating: { x: img.x0, y: img.y0 },
        });
        i++;
        continue;
      }
      flush();
      const w = img.x1 - img.x0;
      const center = (img.x0 + img.x1) / 2;
      const align = Math.abs(center - (bounds.left + bounds.right) / 2) <= Math.max(6, width * 0.04) && img.x0 - bounds.left > 8
        ? 'center' : 'left';
      blocks.push({
        kind: 'image', image: img, width: w, height: img.y1 - img.y0,
        indentLeft: align === 'left' ? Math.max(0, img.x0 - bounds.left) : 0, align,
        spaceBefore: before(img.y0),
      });
      bottom = img.y1;
      i++;
      continue;
    }

    const line = row.items[0]!.line!;
    if (pending.length && continuesParagraph(pending, line, textRight, width)) {
      pending.push(line);
    } else {
      flush();
      pending = [line];
      pendingTop = before(row.y0);
    }
    bottom = row.y1;
    i++;
  }
  flush();
  return blocks;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Sépare le texte courant du haut et du bas de page (dans les 9 % extrêmes,
 * détaché du corps par un blanc net) : il devient en-tête ou pied de page Word
 * et ne pousse plus le contenu sur la page suivante.
 */
function splitRunning(lines: TextLine[], others: Box[], height: number, running: Set<string>): { body: TextLine[]; head: TextLine[]; foot: TextLine[] } {
  const all = [...lines, ...others];
  const pick = (zone: (l: TextLine) => boolean, gapOk: (zoneLines: TextLine[], rest: Box[]) => boolean) => {
    const zoneLines = lines.filter(zone);
    // Seul un texte répété d'une page à l'autre, ou un numéro de page, est un texte courant.
    if (!zoneLines.some((l) => running.has(runningKey(spanText(l))))) return [];
    if (!zoneLines.length || zoneLines.length > 4) return [];
    const rest = all.filter((b) => !zoneLines.includes(b as TextLine));
    if (!rest.length) return [];
    return gapOk(zoneLines, rest) ? zoneLines : [];
  };
  const head = pick((l) => inTopZone(l, height),
    (z, rest) => Math.min(...rest.map((b) => b.y0)) - Math.max(...z.map((l) => l.y1)) >= 12);
  const foot = pick((l) => inBottomZone(l, height),
    (z, rest) => Math.min(...z.map((l) => l.y0)) - Math.max(...rest.map((b) => b.y1)) >= 12);
  return { body: lines.filter((l) => !head.includes(l) && !foot.includes(l)), head, foot };
}

function runningBlock(lines: TextLine[], fromTop: boolean, page: PageInput, left: number, right: number, stats: DocumentStats): RunningBlock | undefined {
  if (!lines.length) return undefined;
  const items: Item[] = lines.map((line) => ({ x0: line.x0, y0: line.y0, x1: line.x1, y1: line.y1, line }));
  const y0 = Math.min(...lines.map((l) => l.y0));
  const y1 = Math.max(...lines.map((l) => l.y1));
  // Tableaux et titres éventuels y sont aplatis en paragraphes simples.
  const paragraphs: ParagraphBlock[] = [];
  for (const b of layoutColumn(items, { left, right, top: y0 }, [], stats)) {
    if (b.kind === 'paragraph') paragraphs.push({ ...b, heading: undefined });
    else if (b.kind === 'table') {
      for (const row of b.rows) {
        const runs: Span[] = [];
        row.filter((cell) => cell.length).forEach((cell, i) => {
          if (i > 0) runs.push({ ...cell[0]!, text: '\t' });
          runs.push(...cell);
        });
        if (runs.length) {
          paragraphs.push({ kind: 'paragraph', runs: mergeSpans(runs), align: 'left', indentLeft: 0, firstLine: 0, indentRight: 0,
            spaceBefore: 0, lineGap: runs[0]!.size * 1.2, size: runs[0]!.size, lineCount: 1 });
        }
      }
    }
  }
  return { distance: Math.max(6, fromTop ? y0 : page.height - y1), paragraphs };
}

export function layoutPage(page: PageInput, stats: DocumentStats): PageLayout {
  const textLines = page.lines.filter((l) => spanText(l).trim());
  const { body, head, foot } = splitRunning(textLines, page.images, page.height, stats.runningTexts ?? new Set());
  const items: Item[] = [
    ...body.map((line) => ({ x0: line.x0, y0: line.y0, x1: line.x1, y1: line.y1, line })),
    ...page.images.filter((img) => img.x1 - img.x0 >= 4 && img.y1 - img.y0 >= 4)
      .map((image) => ({
        x0: clamp(image.x0, 0, page.width), y0: clamp(image.y0, 0, page.height),
        x1: clamp(image.x1, 0, page.width), y1: clamp(image.y1, 0, page.height), image,
      })),
  ];
  const horizontal: Box[] = [...items, ...head, ...foot];
  const minX = horizontal.length ? Math.min(...horizontal.map((i) => i.x0)) : 72;
  const maxX = horizontal.length ? Math.max(...horizontal.map((i) => i.x1)) : page.width - 72;
  const minY = items.length ? Math.min(...items.map((i) => i.y0)) : 72;
  const maxY = items.length ? Math.max(...items.map((i) => i.y1)) : page.height - 72;
  const margins = {
    left: clamp(Math.floor(minX) - 2, 14, page.width * 0.3),
    // Marges supposées symétriques : un texte en drapeau ne rétrécit pas la page,
    // et un élément centré sur la page reste centré dans Word.
    right: clamp(Math.min(Math.floor(page.width - maxX) - 4, Math.floor(minX) - 2), 14, page.width * 0.3),
    top: clamp(Math.floor(minY) - 2, 14, page.height * 0.3),
    // Marge basse réduite : les polices de remplacement peuvent être un peu plus hautes.
    bottom: clamp(Math.floor(page.height - maxY) - 2, 14, 36),
  };
  // Le pied de page doit tenir dans la marge basse, sinon Word la remonte et rogne le corps.
  if (foot.length) {
    const footTop = Math.min(...foot.map((l) => l.y0));
    margins.bottom = Math.max(margins.bottom, Math.min(page.height - footTop + 2, page.height - maxY - 1));
  }
  if (head.length) {
    const headBottom = Math.max(...head.map((l) => l.y1));
    margins.top = Math.max(margins.top, Math.min(headBottom + 2, minY - 1));
  }
  const left = margins.left;
  const right = page.width - margins.right;

  const regions: Region[] = [];
  let top = margins.top;
  for (const raw of splitRegions(items, left, right)) {
    if (raw.columns.length === 2) {
      const [l, r] = raw.columns as [Item[], Item[]];
      const leftRight = Math.max(...l.map((it) => it.x1));
      const rightLeft = Math.min(...r.map((it) => it.x0));
      const regionTop = Math.min(...raw.columns.flat().map((it) => it.y0));
      const startTop = Math.min(top, regionTop);
      regions.push({
        columns: [
          layoutColumn(l, { left, right: leftRight, top: startTop }, page.rules, stats),
          layoutColumn(r, { left: rightLeft, right, top: startTop }, page.rules, stats),
        ],
        columnWidths: [Math.max(36, leftRight - left), Math.max(36, right - rightLeft)],
        columnGap: Math.max(6, rightLeft - leftRight),
      });
      top = Math.max(...raw.columns.flat().map((it) => it.y1));
    } else {
      regions.push({ columns: [layoutColumn(raw.columns[0]!, { left, right, top }, page.rules, stats)], columnWidths: [right - left], columnGap: 0 });
      top = Math.max(...raw.columns[0]!.map((it) => it.y1));
    }
  }
  const header = runningBlock(head, true, page, left, right, stats);
  const footer = runningBlock(foot, false, page, left, right, stats);
  return { width: page.width, height: page.height, margins, regions, ...(header ? { header } : {}), ...(footer ? { footer } : {}) };
}

export function layoutDocument(pages: PageInput[]): PageLayout[] {
  const stats = documentStats(pages);
  return pages.map((p) => layoutPage(p, stats));
}
