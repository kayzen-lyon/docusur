// Résumé « avant → après » affiché quand un outil rend un seul fichier du
// même type que ceux fournis (compression, fusion, rognage…).

import { formatFileSize } from '@/lib/pdf/download';

interface Sized {
  name: string;
  size: number;
}

export interface SizeSummary {
  before: number;
  after: number;
  /** Variation en pourcentage, arrondie : −54 = 54 % plus léger. */
  percent: number;
  direction: 'smaller' | 'larger' | 'same';
  /** « 2,4 Mo → 1,1 Mo (−54 %) » */
  label: string;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
  return ext === 'jpeg' ? 'jpg' : ext;
}

export function totalSize(files: readonly { size: number }[]): number {
  return files.reduce((sum, file) => sum + file.size, 0);
}

/** « −54 % », « +12 % » ou « taille identique ». Le signe moins est le vrai caractère typographique. */
export function formatPercentChange(before: number, after: number): string {
  if (before <= 0) return '';
  const percent = Math.round(((after - before) / before) * 100);
  if (percent === 0) return 'taille identique';
  return `${percent < 0 ? '−' : '+'}${Math.abs(percent)} %`;
}

/**
 * Renvoie `null` quand la comparaison n'aurait pas de sens : plusieurs
 * fichiers produits, type différent (PDF → JPG) ou outil sans fichier d'entrée.
 */
export function summarizeSizeChange(inputs: readonly Sized[], outputs: readonly Sized[]): SizeSummary | null {
  if (outputs.length !== 1 || inputs.length === 0) return null;
  const outputExt = extensionOf(outputs[0].name);
  if (!outputExt || inputs.some((file) => extensionOf(file.name) !== outputExt)) return null;
  const before = totalSize(inputs);
  const after = outputs[0].size;
  if (before <= 0) return null;
  const percent = Math.round(((after - before) / before) * 100);
  const direction = percent < 0 ? 'smaller' : percent > 0 ? 'larger' : 'same';
  return {
    before,
    after,
    percent,
    direction,
    label: `${formatFileSize(before)} → ${formatFileSize(after)} (${formatPercentChange(before, after)})`,
  };
}
