// Écriture du .docx à partir de la mise en page reconstituée (pdf-word-layout).
import type { Block, ImageBlock, PageLayout, ParagraphBlock, Span, TableBlock } from './pdf-word-layout';

type Docx = typeof import('docx');

/** Points → vingtièmes de point (unité de Word). */
const tw = (pt: number): number => Math.round(pt * 20);
/** Points → pixels à 96 ppp (unité des images de la bibliothèque docx). */
const px = (pt: number): number => Math.max(1, Math.round((pt * 96) / 72));

export interface DocxStats {
  pages: number;
  paragraphs: number;
  headings: number;
  tables: number;
  images: number;
  columnRegions: number;
}

function runs(d: Docx, spans: Span[]) {
  return spans.map((s) => {
    const base = {
      bold: s.bold, italics: s.italic, size: Math.max(2, Math.round(s.size * 2)),
      font: s.font, color: s.color ?? '000000',
    };
    if (s.text.includes('\t')) {
      const parts = s.text.split('\t');
      const children: (string | InstanceType<Docx['Tab']>)[] = [];
      parts.forEach((part, i) => { if (i > 0) children.push(new d.Tab()); if (part) children.push(part); });
      return new d.TextRun({ ...base, children });
    }
    return new d.TextRun({ ...base, text: s.text });
  });
}

const ALIGN = (d: Docx) => ({
  left: d.AlignmentType.LEFT, center: d.AlignmentType.CENTER,
  right: d.AlignmentType.RIGHT, justify: d.AlignmentType.JUSTIFIED,
});

type Prefix = (InstanceType<Docx['ColumnBreak']> | InstanceType<Docx['ImageRun']>)[];

function paragraph(d: Docx, b: ParagraphBlock, prefix: Prefix = []) {
  const heading = b.heading === 1 ? d.HeadingLevel.HEADING_1 : b.heading === 2 ? d.HeadingLevel.HEADING_2
    : b.heading === 3 ? d.HeadingLevel.HEADING_3 : undefined;
  // L'espace « au-dessus » mesuré dans le PDF inclut l'interlignage de la première ligne.
  const glyph = b.size * 1.15;
  const before = Math.max(0, b.spaceBefore - Math.max(0, b.lineGap - glyph) * 0.5);
  const lineGap = Math.max(b.size * 1.0, b.lineGap);
  const indent: { left?: number; right?: number; firstLine?: number; hanging?: number } = {};
  if (b.indentLeft > 0.5) indent.left = tw(b.indentLeft);
  if (b.indentRight > 0.5) indent.right = tw(b.indentRight);
  if (b.firstLine > 0.5) indent.firstLine = tw(b.firstLine);
  else if (b.firstLine < -0.5) indent.hanging = tw(-b.firstLine);
  return new d.Paragraph({
    children: [...prefix, ...runs(d, b.runs)],
    alignment: ALIGN(d)[b.align],
    ...(heading ? { heading } : {}),
    indent,
    spacing: { before: tw(Math.min(before, 400)), after: 0, line: tw(lineGap), lineRule: d.LineRuleType.AT_LEAST },
    ...(b.tabs?.length ? { tabStops: b.tabs.map((t) => ({ type: t.align === 'right' ? d.TabStopType.RIGHT : d.TabStopType.LEFT, position: tw(t.position) })) } : {}),
  });
}

function spacer(d: Docx, pt: number, prefix: Prefix = []) {
  return new d.Paragraph({
    children: prefix,
    spacing: { before: 0, after: 0, line: tw(Math.max(1, Math.min(pt, 400))), lineRule: d.LineRuleType.EXACT },
  });
}

function table(d: Docx, b: TableBlock) {
  const border = b.bordered
    ? { style: d.BorderStyle.SINGLE, size: 4, color: '808080' }
    : { style: d.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
  const widths = b.columnWidths.map(tw);
  return new d.Table({
    layout: d.TableLayoutType.FIXED,
    columnWidths: widths,
    width: { size: widths.reduce((a, c) => a + c, 0), type: d.WidthType.DXA },
    indent: { size: tw(b.indentLeft), type: d.WidthType.DXA },
    borders,
    rows: b.rows.map((cells, r) => new d.TableRow({
      tableHeader: b.headerRow && r === 0,
      children: cells.map((spans, c) => new d.TableCell({
        width: { size: widths[c] ?? 1000, type: d.WidthType.DXA },
        margins: { top: 20, bottom: 20, left: 60, right: 60 },
        children: [new d.Paragraph({ children: runs(d, spans), spacing: { before: 0, after: 0 } })],
      })),
    })),
  });
}

/** Points → EMU (unité des positions d'objets flottants). */
const emu = (pt: number): number => Math.round(pt * 12700);

function floatingRun(d: Docx, b: ImageBlock) {
  return new d.ImageRun({
    type: b.image.type,
    data: b.image.data,
    transformation: { width: px(b.width), height: px(b.height) },
    floating: {
      horizontalPosition: { relative: d.HorizontalPositionRelativeFrom.PAGE, offset: emu(b.floating!.x) },
      verticalPosition: { relative: d.VerticalPositionRelativeFrom.PAGE, offset: emu(b.floating!.y) },
      wrap: { type: d.TextWrappingType.SQUARE, side: d.TextWrappingSide.BOTH_SIDES },
      margins: { left: emu(3), right: emu(3) },
      allowOverlap: true,
    },
  });
}

function image(d: Docx, b: ImageBlock, prefix: Prefix = []) {
  const alignment = b.align === 'center' ? d.AlignmentType.CENTER : b.align === 'right' ? d.AlignmentType.RIGHT : d.AlignmentType.LEFT;
  return new d.Paragraph({
    alignment,
    indent: b.indentLeft > 0.5 ? { left: tw(b.indentLeft) } : undefined,
    spacing: { before: tw(Math.min(b.spaceBefore, 400)), after: 0 },
    children: [...prefix, new d.ImageRun({
      type: b.image.type,
      data: b.image.data,
      transformation: { width: px(b.width), height: px(b.height) },
    })],
  });
}

type Child = InstanceType<Docx['Paragraph']> | InstanceType<Docx['Table']>;

function blocksToChildren(d: Docx, blocks: Block[], stats: DocxStats, startWithColumnBreak: boolean): Child[] {
  const out: Child[] = [];
  // Les images flottantes s'ancrent au paragraphe suivant (leur position est absolue).
  let anchors: InstanceType<Docx['ImageRun']>[] = [];
  let first = true;
  blocks.forEach((b) => {
    if (b.kind === 'image' && b.floating) {
      anchors.push(floatingRun(d, b));
      stats.images++;
      return;
    }
    const prefix: Prefix = startWithColumnBreak && first ? [new d.ColumnBreak()] : [];
    first = false;
    if (b.kind === 'paragraph') {
      out.push(paragraph(d, b, [...prefix, ...anchors]));
      anchors = [];
      stats.paragraphs++;
      if (b.heading) stats.headings++;
    } else if (b.kind === 'image') {
      out.push(image(d, b, [...prefix, ...anchors]));
      anchors = [];
      stats.images++;
    } else {
      if (prefix.length || anchors.length || b.spaceBefore > 4) out.push(spacer(d, b.spaceBefore, [...prefix, ...anchors]));
      anchors = [];
      out.push(table(d, b));
      stats.tables++;
    }
  });
  if (anchors.length || (startWithColumnBreak && first)) {
    out.push(new d.Paragraph({
      children: [...(startWithColumnBreak && first ? [new d.ColumnBreak()] : []), ...anchors],
      spacing: { before: 0, after: 0, line: 20, lineRule: d.LineRuleType.EXACT },
    }));
  }
  return out;
}

export async function buildDocx(layouts: PageLayout[]): Promise<{ blob: Blob; stats: DocxStats }> {
  const d: Docx = await import('docx');
  const stats: DocxStats = { pages: layouts.length, paragraphs: 0, headings: 0, tables: 0, images: 0, columnRegions: 0 };
  const sections: import('docx').ISectionOptions[] = [];

  layouts.forEach((page, pageIndex) => {
    const landscape = page.width > page.height;
    const size = landscape
      ? { width: tw(page.height), height: tw(page.width), orientation: d.PageOrientation.LANDSCAPE }
      : { width: tw(page.width), height: tw(page.height), orientation: d.PageOrientation.PORTRAIT };
    const margin = {
      top: tw(page.margins.top), right: tw(page.margins.right), bottom: tw(page.margins.bottom), left: tw(page.margins.left),
      header: tw(page.header?.distance ?? 0), footer: tw(page.footer?.distance ?? 0),
    };
    const running = (block: PageLayout['header']) => (block ? block.paragraphs.map((p) => paragraph(d, { ...p, spaceBefore: 0 })) : []);
    const headers = page.header ? { default: new d.Header({ children: running(page.header) }) } : undefined;
    const footers = page.footer ? { default: new d.Footer({ children: running(page.footer) }) } : undefined;
    const regions = page.regions.length ? page.regions : [{ columns: [[]], columnWidths: [page.width], columnGap: 0 }];
    regions.forEach((region, r) => {
      const type = r === 0 ? (pageIndex === 0 ? undefined : d.SectionType.NEXT_PAGE) : d.SectionType.CONTINUOUS;
      const two = region.columns.length === 2;
      if (two) stats.columnRegions++;
      const children: Child[] = two
        ? [...blocksToChildren(d, region.columns[0]!, stats, false), ...blocksToChildren(d, region.columns[1]!, stats, true)]
        : blocksToChildren(d, region.columns[0] ?? [], stats, false);
      if (!children.length) children.push(new d.Paragraph({ children: [] }));
      sections.push({
        properties: {
          ...(type ? { type } : {}),
          page: { size, margin },
          ...(two ? {
            column: {
              count: 2, space: tw(region.columnGap), equalWidth: false,
              children: [
                new d.Column({ width: tw(region.columnWidths[0]!), space: tw(region.columnGap) }),
                new d.Column({ width: tw(region.columnWidths[1]!) }),
              ],
            },
          } : {}),
        },
        ...(headers ? { headers } : {}),
        ...(footers ? { footers } : {}),
        children,
      });
    });
  });

  const document = new d.Document({
    creator: 'DocuSûr',
    styles: {
      default: {
        document: { run: { font: 'Arial', size: 22 }, paragraph: { spacing: { before: 0, after: 0 } } },
        heading1: { run: { color: '000000' }, paragraph: { spacing: { before: 0, after: 0 } } },
        heading2: { run: { color: '000000' }, paragraph: { spacing: { before: 0, after: 0 } } },
        heading3: { run: { color: '000000' }, paragraph: { spacing: { before: 0, after: 0 } } },
      },
    },
    sections,
  });
  const blob = await d.Packer.toBlob(document);
  return { blob, stats };
}
