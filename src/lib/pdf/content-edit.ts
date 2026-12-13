import { loadMuPdf, openPdf, savePdf } from './mupdf-engine';

// Modification du contenu existant d'un PDF (texte et images), façon
// Acrobat : MuPDF lit les lignes et les images d'une page avec leur position,
// leur police et leur couleur ; à l'enregistrement, l'original est réellement
// effacé (rédaction) avant que la nouvelle version soit écrite par l'éditeur.
// Toutes les positions sont en fractions de la page affichée (0 à 1),
// comme l'aperçu et les éléments de l'éditeur.

export interface TextFont {
  family: 'sans' | 'serif' | 'mono';
  bold: boolean;
  italic: boolean;
}

export interface SourceLine {
  index: number;
  text: string;
  /** Boîte de la ligne. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Point de départ de la ligne de base. */
  originX: number;
  originY: number;
  /** Taille en points PDF. */
  size: number;
  color: string;
  font: TextFont;
}

export interface SourceImage {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageContent {
  /** Dimensions de la page affichée, en points. */
  width: number;
  height: number;
  lines: SourceLine[];
  images: SourceImage[];
}

/** Contenu d'origine à effacer à l'enregistrement. */
export interface SourceArea {
  page: number;
  kind: 'text' | 'image';
  x: number;
  y: number;
  w: number;
  h: number;
}

type Rect = [number, number, number, number];

const hex = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, '0');

/** Couleur MuPDF (gris, RVB ou CMJN, de 0 à 1) en #rrggbb. */
export function colorToHex(color: ArrayLike<number> | undefined): string {
  if (!color || color.length === 0) return '#000000';
  if (color.length === 1) return `#${hex(color[0])}${hex(color[0])}${hex(color[0])}`;
  if (color.length === 4) {
    const [c, m, y, k] = Array.from(color);
    return `#${hex((1 - c) * (1 - k))}${hex((1 - m) * (1 - k))}${hex((1 - y) * (1 - k))}`;
  }
  return `#${hex(color[0])}${hex(color[1])}${hex(color[2])}`;
}

interface Walker {
  onImageBlock?(bbox: Rect, transform: unknown, image: MuImage): void;
  beginLine?(bbox: Rect, wmode: number, direction: [number, number]): void;
  onChar?(c: string, origin: [number, number], font: MuFont, size: number, quad: unknown, color: number[]): void;
  endLine?(): void;
}
interface MuFont { isBold(): boolean; isItalic(): boolean; isSerif(): boolean; isMono(): boolean }
interface MuImage { toPixmap(): MuPixmap }
interface MuPixmap { asPNG(): Uint8Array; getColorSpace(): unknown; convertToColorSpace(cs: unknown, keepAlpha?: boolean): MuPixmap; destroy?(): void }

async function withPage<T>(bytes: Uint8Array, pageIndex: number, task: (page: MuPage, bounds: Rect) => T): Promise<T> {
  const doc = await openPdf(bytes);
  try {
    if (pageIndex < 0 || pageIndex >= doc.countPages()) throw new Error(`La page ${pageIndex + 1} n'existe pas.`);
    const page = doc.loadPage(pageIndex) as unknown as MuPage;
    try {
      return task(page, page.getBounds() as Rect);
    } finally {
      page.destroy();
    }
  } finally {
    doc.destroy();
  }
}
interface MuPage {
  getBounds(): number[];
  toStructuredText(options: string): { walk(walker: Walker): void; destroy?(): void };
  destroy(): void;
}

/** Lit les lignes de texte horizontales et les images d'une page. */
export async function readPageContent(bytes: Uint8Array, pageIndex: number): Promise<PageContent> {
  return withPage(bytes, pageIndex, (page, [x0, y0, x1, y1]) => {
    const width = x1 - x0;
    const height = y1 - y0;
    const fx = (x: number) => (x - x0) / width;
    const fy = (y: number) => (y - y0) / height;
    const lines: SourceLine[] = [];
    const images: SourceImage[] = [];
    let current: { bbox: Rect; text: string; horizontal: boolean; first?: { origin: [number, number]; font: MuFont; size: number; color: number[] } } | null = null;
    const text = page.toStructuredText('preserve-whitespace,preserve-images');
    try {
      text.walk({
        onImageBlock(bbox) {
          const [a, b, c, d] = bbox;
          if (c - a < 2 || d - b < 2) return;
          images.push({ index: images.length, x: fx(a), y: fy(b), w: (c - a) / width, h: (d - b) / height });
        },
        beginLine(bbox, _wmode, direction) {
          current = { bbox, text: '', horizontal: direction[0] > 0.99 && Math.abs(direction[1]) < 0.02 };
        },
        onChar(c, origin, font, size, _quad, color) {
          if (!current) return;
          current.text += c;
          if (!current.first && c.trim()) current.first = { origin, font, size, color };
        },
        endLine() {
          const line = current as typeof current;
          current = null;
          if (!line || !line.horizontal || !line.first || !line.text.trim()) return;
          const [a, b, c, d] = line.bbox;
          const { origin, font, size, color } = line.first;
          lines.push({
            index: lines.length,
            text: line.text.replace(/\s+$/, ''),
            x: fx(a), y: fy(b), w: (c - a) / width, h: (d - b) / height,
            originX: fx(origin[0]), originY: fy(origin[1]),
            size: Math.round(size * 10) / 10,
            color: colorToHex(color),
            font: { family: font.isMono() ? 'mono' : font.isSerif() ? 'serif' : 'sans', bold: font.isBold(), italic: font.isItalic() },
          });
        },
      });
    } finally {
      text.destroy?.();
    }
    // Une image n'est proposée que si aucune autre ne la recouvre en son centre :
    // l'effacement retire toute image touchée.
    const centre = (img: SourceImage) => ({ x: img.x + img.w / 2, y: img.y + img.h / 2 });
    const free = images.filter((img) => images.every((other) => {
      if (other === img) return true;
      const c = centre(img);
      return c.x < other.x || c.x > other.x + other.w || c.y < other.y || c.y > other.y + other.h;
    }) && images.every((other) => {
      if (other === img) return true;
      const c = centre(other);
      return c.x < img.x || c.x > img.x + img.w || c.y < img.y || c.y > img.y + img.h;
    }));
    return { width, height, lines, images: free };
  });
}

/** Image d'origine n° `imageIndex` de la page, en PNG (RVB), pour la déplacer ou la redimensionner. */
export async function extractImage(bytes: Uint8Array, pageIndex: number, imageIndex: number): Promise<Uint8Array> {
  const mupdf = await loadMuPdf();
  return withPage(bytes, pageIndex, (page) => {
    let found: Uint8Array | null = null;
    let seen = 0;
    const text = page.toStructuredText('preserve-images');
    try {
      text.walk({
        onImageBlock(bbox, _transform, image) {
          const [a, b, c, d] = bbox;
          if (c - a < 2 || d - b < 2) return;
          if (seen++ !== imageIndex || found) return;
          let pixmap = image.toPixmap();
          const cs = pixmap.getColorSpace() as { isRGB?(): boolean; isGray?(): boolean } | null;
          if (cs && !cs.isRGB?.() && !cs.isGray?.()) {
            const rgb = pixmap.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, true);
            pixmap.destroy?.();
            pixmap = rgb;
          }
          found = pixmap.asPNG();
          pixmap.destroy?.();
        },
      });
    } finally {
      text.destroy?.();
    }
    if (!found) throw new Error('Cette image n\'a pas pu être lue.');
    return found;
  });
}

/**
 * Efface réellement le contenu d'origine remplacé, déplacé ou supprimé.
 * Texte : seule une bande au milieu de la ligne est visée, pour ne pas
 * toucher les lignes voisines ; images et tracés ne sont pas touchés.
 * Images : l'image visée est retirée entière ; le texte au-dessus reste.
 */
export async function eraseSources(bytes: Uint8Array, areas: SourceArea[]): Promise<Uint8Array> {
  if (!areas.length) return bytes;
  const mupdf = await loadMuPdf();
  const { PDFPage } = mupdf;
  const doc = await openPdf(bytes);
  try {
    const pageCount = doc.countPages();
    const pages = [...new Set(areas.map((area) => area.page))].filter((index) => index >= 0 && index < pageCount);
    for (const index of pages) {
      for (const kind of ['text', 'image'] as const) {
        const list = areas.filter((area) => area.page === index && area.kind === kind);
        if (!list.length) continue;
        const page = doc.loadPage(index);
        try {
          const [x0, y0, x1, y1] = page.getBounds();
          const W = x1 - x0;
          const H = y1 - y0;
          for (const area of list) {
            const left = x0 + area.x * W;
            const right = x0 + (area.x + area.w) * W;
            const middle = y0 + (area.y + area.h / 2) * H;
            // Texte : bande centrale ; image : petit carré au centre, assez pour la viser.
            const half = kind === 'text' ? (area.h * H) / 4 : Math.min(2, (area.h * H) / 4);
            const inset = kind === 'text' ? 0.5 : Math.max(0, (right - left) / 2 - 2);
            page.createAnnotation('Redact').setRect([left + inset, middle - half, right - inset, middle + half]);
          }
          if (kind === 'text') {
            page.applyRedactions(false, PDFPage.REDACT_IMAGE_NONE, PDFPage.REDACT_LINE_ART_NONE, PDFPage.REDACT_TEXT_REMOVE);
          } else {
            page.applyRedactions(false, PDFPage.REDACT_IMAGE_REMOVE, PDFPage.REDACT_LINE_ART_NONE, PDFPage.REDACT_TEXT_NONE);
          }
        } finally {
          page.destroy();
        }
      }
    }
    return savePdf(doc);
  } finally {
    doc.destroy();
  }
}

/** Police standard du PDF la plus proche (pdf-lib), pour du texte en alphabet latin. */
export function standardFontName(font: TextFont | undefined): string {
  const f = font ?? { family: 'sans', bold: false, italic: false };
  if (f.family === 'serif') {
    return f.bold && f.italic ? 'Times-BoldItalic' : f.bold ? 'Times-Bold' : f.italic ? 'Times-Italic' : 'Times-Roman';
  }
  const base = f.family === 'mono' ? 'Courier' : 'Helvetica';
  return f.bold && f.italic ? `${base}-BoldOblique` : f.bold ? `${base}-Bold` : f.italic ? `${base}-Oblique` : base;
}

/** Famille CSS de l'aperçu, proche de la police écrite dans le PDF. */
export function cssFontFamily(font: TextFont | undefined): string {
  if (font?.family === 'serif') return '"Times New Roman", Times, serif';
  if (font?.family === 'mono') return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, sans-serif';
}
