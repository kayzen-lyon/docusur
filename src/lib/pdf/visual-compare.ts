import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ProcessorFn } from './types';
import { canvasToBlob, loadPdfLib, outputName, pauseEvery, pdfBlob, releaseCanvas, renderPdfPage, textOption, withPdfJsDoc } from './shared';

// Comparaison visuelle : les pages des deux PDF sont rendues à la même taille
// et comparées pixel par pixel. Le résultat montre la page d'origine estompée,
// en rouge ce qui n'existe que dans le premier fichier, en vert ce qui
// n'apparaît que dans le second.

const RENDER_SCALE = 1.5;
/** Sous ce nombre de pixels changés, la page est considérée identique (poussières d'anticrénelage). */
const MIN_CHANGED = 20;
const THRESHOLDS: Record<string, number> = { elevee: 24, normale: 48, faible: 96 };
const REMOVED = [220, 38, 38];
const ADDED = [22, 163, 74];

/** Image des différences entre deux rendus RVBA de même taille. */
export function diffPixels(a: ArrayLike<number>, b: ArrayLike<number>, threshold: number): { out: Uint8ClampedArray<ArrayBuffer>; changed: number } {
  const out = new Uint8ClampedArray(new ArrayBuffer(a.length));
  let changed = 0;
  for (let p = 0; p < a.length; p += 4) {
    const delta = Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2]));
    const la = a[p] * 0.299 + a[p + 1] * 0.587 + a[p + 2] * 0.114;
    if (delta > threshold) {
      changed++;
      const lb = b[p] * 0.299 + b[p + 1] * 0.587 + b[p + 2] * 0.114;
      const color = la < lb ? REMOVED : ADDED;
      out[p] = color[0]; out[p + 1] = color[1]; out[p + 2] = color[2];
    } else {
      // Page d'origine estompée, pour situer les différences.
      const v = 255 - (255 - la) * 0.3;
      out[p] = v; out[p + 1] = v; out[p + 2] = v;
    }
    out[p + 3] = 255;
  }
  return { out, changed };
}

interface Rendered { data: Uint8ClampedArray; width: number; height: number; widthPt: number; heightPt: number }

async function render(doc: PDFDocumentProxy, index: number, size?: { width: number; height: number }): Promise<Rendered | null> {
  if (index >= doc.numPages) return null;
  const page = await doc.getPage(index + 1);
  const rendered = await renderPdfPage(page, RENDER_SCALE);
  let canvas = rendered.canvas;
  if (size && (canvas.width !== size.width || canvas.height !== size.height)) {
    // Page de taille différente : ramenée aux dimensions de l'autre pour la superposer.
    const resized = document.createElement('canvas');
    resized.width = size.width;
    resized.height = size.height;
    const ctx = resized.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(canvas, 0, 0, size.width, size.height);
    releaseCanvas(canvas);
    canvas = resized;
  }
  const { width, height } = canvas;
  const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  releaseCanvas(canvas);
  return { data, width, height, widthPt: rendered.widthPt, heightPt: rendered.heightPt };
}

const percent = (n: number) => `${(n * 100).toFixed(n < 0.01 ? 2 : 1).replace('.', ',')} %`;

export const compareVisually: ProcessorFn = async (files, onProgress, options) => {
  if (files.length < 2) throw new Error('Déposez les deux PDF à comparer.');
  const threshold = THRESHOLDS[textOption(options, 'sensitivity', 'normale')] ?? THRESHOLDS.normale;
  const keepAll = textOption(options, 'pages', 'differences') === 'toutes';
  const { PDFDocument } = await loadPdfLib();
  const out = await PDFDocument.create();
  const findings: string[] = [];
  let total = 0;

  await withPdfJsDoc(files[0], (first) => withPdfJsDoc(files[1], async (second) => {
    total = Math.max(first.numPages, second.numPages);
    for (let i = 0; i < total; i++) {
      onProgress(5 + (i / total) * 85, `Page ${i + 1}/${total}…`);
      const a = await render(first, i);
      const b = await render(second, i, a ? { width: a.width, height: a.height } : undefined);
      const base = (a ?? b)!;
      const blank = new Uint8ClampedArray(base.data.length).fill(255);
      const { out: image, changed } = diffPixels(a?.data ?? blank, b?.data ?? blank, threshold);
      const different = changed >= MIN_CHANGED;
      if (!a) findings.push(`p. ${i + 1} (seulement dans le 2ᵉ fichier)`);
      else if (!b) findings.push(`p. ${i + 1} (seulement dans le 1ᵉʳ fichier)`);
      else if (different) findings.push(`p. ${i + 1} (${percent(changed / (base.width * base.height))})`);
      if (different || keepAll) {
        const canvas = document.createElement('canvas');
        canvas.width = base.width;
        canvas.height = base.height;
        canvas.getContext('2d')!.putImageData(new ImageData(image, base.width, base.height), 0, 0);
        const jpg = await (await canvasToBlob(canvas, 'image/jpeg', 0.85)).arrayBuffer();
        releaseCanvas(canvas);
        const embedded = await out.embedJpg(jpg);
        out.addPage([base.widthPt, base.heightPt]).drawImage(embedded, { x: 0, y: 0, width: base.widthPt, height: base.heightPt });
      }
      await pauseEvery(i);
    }
  }));

  if (!findings.length) {
    throw new Error(`Aucune différence visible : les ${total} page(s) des deux documents s'affichent à l'identique.`);
  }
  onProgress(95, 'Enregistrement…');
  const list = findings.length > 10 ? `${findings.slice(0, 10).join(', ')}…` : findings.join(', ');
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: pdfBlob(await out.save()), filename: outputName(files[0], 'comparaison-visuelle') }],
    message: `${findings.length} page(s) différente(s) sur ${total} : ${list}. En rouge, ce qui n'apparaît que dans « ${files[0].name} » ; en vert, ce qui n'apparaît que dans « ${files[1].name} ».`,
  };
};
