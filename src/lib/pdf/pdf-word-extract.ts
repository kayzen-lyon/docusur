// Lecture d'un PDF avec MuPDF (WASM) pour l'export Word : segments de texte
// avec police, graisse, style, corps et couleur ; images incorporées ; filets
// vectoriels. Tout se passe dans le navigateur.
import { openPdf, loadMuPdf } from './mupdf-engine';
import { xmlSafeText } from './shared';
import type { Box, PageImage, PageInput, Span, TextLine } from './pdf-word-layout';

/** Familles courantes : nom PostScript → police installée sur la plupart des postes. */
const FAMILY_MAP: [RegExp, string][] = [
  [/^(helvetica|arial|liberationsans|nimbussans|arimo)/i, 'Arial'],
  [/^(times|liberationserif|nimbusrom|tinos)/i, 'Times New Roman'],
  [/^(courier|liberationmono|nimbusmono|cousine)/i, 'Courier New'],
  [/^calibri/i, 'Calibri'],
  [/^cambria/i, 'Cambria'],
  [/^georgia/i, 'Georgia'],
  [/^verdana/i, 'Verdana'],
  [/^tahoma/i, 'Tahoma'],
  [/^garamond/i, 'Garamond'],
  [/^symbol/i, 'Symbol'],
  [/^(zapfdingbats|dingbats)/i, 'Wingdings'],
];

const STYLE_SUFFIX = /(Bold|Italic|Oblique|Regular|Roman|Medium|Light|Semibold|SemiBold|Demi|Black|Heavy|Book|Condensed|Cond)+$/;

/** Nom de famille lisible à partir d'un nom de police PDF (« ABCDEF+Helvetica-BoldOblique » → « Arial »). */
export function fontFamily(name: string): string {
  let n = name.replace(/^[A-Z]{6}\+/, '').trim();
  n = n.split(/[-,]/)[0] ?? n;
  n = n.replace(/(PS)?MT$/, '').replace(/PS$/, '');
  const known = FAMILY_MAP.find(([re]) => re.test(n));
  if (known) return known[1];
  n = n.replace(STYLE_SUFFIX, '') || n;
  // « OpenSans » → « Open Sans »
  return n.replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'Arial';
}

export const isBoldFont = (name: string, flag: boolean): boolean =>
  flag || /bold|black|heavy|semibold|demi/i.test(name.replace(/^[A-Z]{6}\+/, ''));
export const isItalicFont = (name: string, flag: boolean): boolean =>
  flag || /italic|oblique|kursiv/i.test(name.replace(/^[A-Z]{6}\+/, ''));

function hexColor(color: number[] | undefined): string | undefined {
  if (!color || !color.length) return undefined;
  const rgb = color.length >= 3 ? color.slice(0, 3) : [color[0]!, color[0]!, color[0]!];
  const hex = rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('');
  // Le noir et les gris très sombres restent la couleur par défaut. Les fonds
  // colorés ne sont pas repris : un texte très clair (blanc sur fond sombre)
  // deviendrait invisible, il est donc rendu dans la couleur par défaut.
  const luminance = 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
  return rgb.every((c) => c < 0.12) || luminance > 0.8 ? undefined : hex.toUpperCase();
}

interface RawChar {
  c: string; x0: number; x1: number; y0: number; y1: number; baseline: number;
  font: string; bold: boolean; italic: boolean; size: number; color?: string;
}

/** Un « trou » de plus de deux corps sépare deux cellules ou deux colonnes. */
function splitSegments(chars: RawChar[]): RawChar[][] {
  const segments: RawChar[][] = [];
  let current: RawChar[] = [];
  let lastInk: RawChar | null = null;
  for (const ch of chars) {
    const ink = ch.c.trim() !== '';
    if (ink && lastInk && ch.x0 - lastInk.x1 > Math.max(lastInk.size, ch.size) * 2) {
      segments.push(current);
      current = [];
    }
    current.push(ch);
    if (ink) lastInk = ch;
  }
  if (current.length) segments.push(current);
  return segments;
}

function toLine(chars: RawChar[]): TextLine | null {
  // Blancs de début et de fin retirés.
  let a = 0;
  let b = chars.length - 1;
  while (a <= b && !chars[a]!.c.trim()) a++;
  while (b >= a && !chars[b]!.c.trim()) b--;
  if (a > b) return null;
  const ink = chars.slice(a, b + 1);
  const spans: Span[] = [];
  for (const ch of ink) {
    const last = spans[spans.length - 1];
    // Un blanc prend le style du texte qui le précède : moins de morceaux inutiles.
    const isSpace = !ch.c.trim();
    if (last && (isSpace || (last.font === ch.font && last.bold === ch.bold && last.italic === ch.italic
      && Math.abs(last.size - ch.size) < 0.3 && last.color === ch.color))) {
      last.text += isSpace ? ' ' : ch.c;
    } else {
      spans.push({ text: ch.c, font: ch.font, size: ch.size, bold: ch.bold, italic: ch.italic, ...(ch.color ? { color: ch.color } : {}) });
    }
  }
  for (const s of spans) s.text = s.text.replace(/\s{2,}/g, ' ');
  const sizes = new Map<number, number>();
  for (const ch of ink) sizes.set(Math.round(ch.size * 2) / 2, (sizes.get(Math.round(ch.size * 2) / 2) ?? 0) + 1);
  const size = [...sizes.entries()].sort((p, q) => q[1] - p[1])[0]![0];
  return {
    x0: Math.min(...ink.map((c) => c.x0)),
    x1: Math.max(...ink.map((c) => c.x1)),
    y0: Math.min(...ink.map((c) => c.y0)),
    y1: Math.max(...ink.map((c) => c.y1)),
    baseline: ink[0]!.baseline,
    size,
    spans,
  };
}


export interface ExtractOptions {
  onPage?: (index: number, total: number) => void | Promise<void>;
  /** Plafond de pixels d'une image reprise (au-delà, elle est réduite). */
  maxImagePixels?: number;
}

export async function extractPdfPages(bytes: Uint8Array, options: ExtractOptions = {}): Promise<PageInput[]> {
  const mupdf = await loadMuPdf();
  const doc = await openPdf(bytes);
  const maxPixels = options.maxImagePixels ?? 4_000_000;
  const pages: PageInput[] = [];
  try {
    const total = doc.countPages();
    for (let i = 0; i < total; i++) {
      await options.onPage?.(i, total);
      const page = doc.loadPage(i);
      try {
        const [bx0, by0, bx1, by1] = page.getBounds();
        const lines: TextLine[] = [];
        const images: PageImage[] = [];
        const rules: Box[] = [];
        const fontCache = new Map<unknown, { family: string; bold: boolean; italic: boolean }>();
        let chars: RawChar[] = [];
        const st = page.toStructuredText('preserve-whitespace,preserve-images,vectors');
        try {
          st.walk({
            beginLine() { chars = []; },
            onChar(c, origin, font, size, quad, color) {
              let info = fontCache.get(font.pointer);
              if (!info) {
                const name = font.getName();
                info = { family: fontFamily(name), bold: isBoldFont(name, font.isBold()), italic: isItalicFont(name, font.isItalic()) };
                fontCache.set(font.pointer, info);
              }
              const xs = [quad[0], quad[2], quad[4], quad[6]];
              const ys = [quad[1], quad[3], quad[5], quad[7]];
              // Les caractères interdits en XML (contrôles) ne doivent pas atteindre le .docx.
              const text = xmlSafeText(c);
              if (!text) return;
              chars.push({
                c: text, x0: Math.min(...xs) - bx0, x1: Math.max(...xs) - bx0,
                y0: Math.min(...ys) - by0, y1: Math.max(...ys) - by0, baseline: origin[1] - by0,
                font: info.family, bold: info.bold, italic: info.italic, size,
                color: hexColor(color as number[]),
              });
            },
            endLine() {
              for (const seg of splitSegments(chars)) {
                const line = toLine(seg);
                if (line) lines.push(line);
              }
              chars = [];
            },
            onImageBlock(bbox, _transform, image) {
              try {
                if (image.getImageMask()) return;
                let pix = image.toPixmap();
                const cs = pix.getColorSpace();
                if (cs && !cs.isRGB() && !cs.isGray()) pix = pix.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false);
                if (pix.getWidth() * pix.getHeight() > maxPixels) {
                  const ratio = Math.sqrt(maxPixels / (pix.getWidth() * pix.getHeight()));
                  const scaled = pix.warp(
                    [[0, 0], [pix.getWidth(), 0], [pix.getWidth(), pix.getHeight()], [0, pix.getHeight()]],
                    Math.round(pix.getWidth() * ratio), Math.round(pix.getHeight() * ratio),
                  );
                  pix = scaled;
                }
                const photo = !pix.getAlpha() && pix.getNumberOfComponents() >= 3 && pix.getWidth() * pix.getHeight() > 250_000;
                const data = photo ? pix.asJPEG(85) : pix.asPNG();
                images.push({
                  x0: bbox[0] - bx0, y0: bbox[1] - by0, x1: bbox[2] - bx0, y1: bbox[3] - by0,
                  data: new Uint8Array(data), type: photo ? 'jpg' : 'png',
                });
              } catch {
                // Image illisible : ignorée, le texte reste converti.
              }
            },
            onVector(bbox, flags) {
              // Filets et cadres seulement : un aplat (fond de page, encadré coloré) n'est pas une bordure.
              const thin = bbox[2] - bbox[0] < 3 || bbox[3] - bbox[1] < 3;
              if (!flags?.isStroked && !thin) return;
              rules.push({ x0: bbox[0] - bx0, y0: bbox[1] - by0, x1: bbox[2] - bx0, y1: bbox[3] - by0 });
            },
          });
        } finally {
          st.destroy();
        }
        pages.push({ width: bx1 - bx0, height: by1 - by0, lines, images, rules });
      } finally {
        page.destroy();
      }
    }
  } finally {
    doc.destroy();
  }
  return pages;
}
