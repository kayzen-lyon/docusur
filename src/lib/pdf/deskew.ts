import type { PDFPage } from 'pdf-lib';
import type { ProcessorFn } from './types';
import { loadPdfDoc, loadPdfLib, outputName, pauseEvery, pdfBlob, releaseCanvas, renderPdfPage, withPdfJsDoc } from './shared';

// Redresser les scans : l'inclinaison est mesurée par profil de projection
// (l'angle qui rend les lignes de pixels sombres les plus nettes), puis le
// contenu de la page est tourné autour de son centre, en vectoriel : pas de
// perte de qualité, et un calque de texte OCR reste aligné sur l'image.

const MAX_ANGLE = 10;
/** En dessous, la page est considérée droite. */
export const MIN_CORRECTION = 0.2;
const MAX_POINTS = 60_000;
const ANALYSIS_SIDE = 1400;

export interface SkewEstimate {
  /** Inclinaison en degrés ; positive quand les lignes descendent vers la droite. */
  angle: number;
  /** Faux si la page ne contient pas assez de lignes pour une mesure fiable. */
  reliable: boolean;
}

/** Mesure l'inclinaison d'une image en niveaux de gris (0 noir, 255 blanc). */
export function estimateSkew(gray: ArrayLike<number>, width: number, height: number): SkewEstimate {
  const xs: number[] = [];
  const ys: number[] = [];
  let dark = 0;
  for (let i = 0; i < width * height; i++) if (gray[i] < 140) dark++;
  // Trop peu d'encre, ou page presque noire : rien de fiable à mesurer.
  if (dark < 200 || dark > width * height * 0.5) return { angle: 0, reliable: false };
  const step = Math.max(1, Math.ceil(dark / MAX_POINTS));
  let seen = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (gray[y * width + x] < 140 && seen++ % step === 0) { xs.push(x); ys.push(y); }
    }
  }
  const diagonal = Math.ceil(Math.hypot(width, height));
  const bins = new Float64Array(diagonal * 2 + 2);
  const score = (degrees: number) => {
    const a = (degrees * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) bins[Math.round(ys[i] * cos - xs[i] * sin) + diagonal]++;
    let sum = 0;
    for (let i = 0; i < bins.length; i++) sum += bins[i] * bins[i];
    return sum;
  };
  const search = (from: number, to: number, stepDeg: number) => {
    let best = from;
    let bestScore = -1;
    let worstScore = Infinity;
    for (let d = from; d <= to + 1e-9; d += stepDeg) {
      const s = score(d);
      if (s > bestScore) { bestScore = s; best = d; }
      if (s < worstScore) worstScore = s;
    }
    return { best, bestScore, worstScore };
  };
  const coarse = search(-MAX_ANGLE, MAX_ANGLE, 0.5);
  const fine = search(coarse.best - 0.5, coarse.best + 0.5, 0.05);
  // Un texte en lignes donne un pic net ; une photo ou un dessin, un profil plat.
  const reliable = coarse.bestScore > coarse.worstScore * 1.15;
  return { angle: Math.round(fine.best * 100) / 100, reliable };
}

/** Matrice PDF qui tourne de `degrees` (sens trigonométrique) autour de (cx, cy). */
export function rotationAbout(degrees: number, cx: number, cy: number): [number, number, number, number, number, number] {
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
}

/** Tourne le contenu de la page autour du centre de sa zone visible. */
export async function rotatePageContent(page: PDFPage, degrees: number): Promise<void> {
  const { concatTransformationMatrix, popGraphicsState, pushGraphicsState } = await loadPdfLib();
  const box = page.getCropBox();
  const matrix = rotationAbout(degrees, box.x + box.width / 2, box.y + box.height / 2);
  const context = page.doc.context;
  const start = context.register(context.contentStream([pushGraphicsState(), concatTransformationMatrix(...matrix)]));
  const end = context.register(context.contentStream([popGraphicsState()]));
  page.node.wrapContentStreams(start, end);
}

const formatAngle = (a: number) => `${Math.abs(a).toFixed(1).replace('.', ',')}°`;

export const deskewPdf: ProcessorFn = async (files, onProgress) => {
  onProgress(5, 'Chargement…');
  const estimates = await withPdfJsDoc(files[0], async (pdf) => {
    const out: SkewEstimate[] = [];
    for (let i = 0; i < pdf.numPages; i++) {
      onProgress(5 + (i / pdf.numPages) * 80, `Mesure de l'inclinaison, page ${i + 1}/${pdf.numPages}…`);
      const page = await pdf.getPage(i + 1);
      const base = page.getViewport({ scale: 1 });
      const rendered = await renderPdfPage(page, ANALYSIS_SIDE / Math.max(base.width, base.height));
      const { canvas, ctx } = rendered;
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      releaseCanvas(canvas);
      const gray = new Uint8Array(width * height);
      for (let p = 0, q = 0; q < gray.length; p += 4, q++) gray[q] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
      out.push(estimateSkew(gray, width, height));
      await pauseEvery(i);
    }
    return out;
  });

  const doc = await loadPdfDoc(files[0]);
  const pages = doc.getPages();
  const fixed: string[] = [];
  let unreadable = 0;
  for (let i = 0; i < pages.length; i++) {
    const { angle, reliable } = estimates[i];
    if (!reliable) { unreadable++; continue; }
    if (Math.abs(angle) < MIN_CORRECTION) continue;
    // Lignes descendant vers la droite (sens horaire à l'écran) : on tourne en sens trigonométrique.
    await rotatePageContent(pages[i], angle);
    fixed.push(`p. ${i + 1} : ${formatAngle(angle)}`);
  }
  if (!fixed.length) {
    throw new Error(unreadable === pages.length
      ? 'Aucune ligne de texte assez nette pour mesurer l\'inclinaison : rien n\'a été redressé.'
      : `Les pages sont déjà droites (inclinaison inférieure à ${String(MIN_CORRECTION).replace('.', ',')}°) : rien à redresser.`);
  }
  onProgress(92, 'Enregistrement…');
  const bytes = await doc.save();
  onProgress(100, 'Terminé !');
  const list = fixed.length > 8 ? `${fixed.slice(0, 8).join(', ')}…` : fixed.join(', ');
  return {
    files: [{ blob: pdfBlob(bytes), filename: outputName(files[0], 'redressé') }],
    message: `${fixed.length} page(s) redressée(s) sur ${pages.length} (${list}).${unreadable ? ` ${unreadable} page(s) sans lignes mesurables laissée(s) telle(s) quelle(s).` : ''} Les coins dégagés par la rotation sont blancs.`,
  };
};
