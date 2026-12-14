import { isNativeApp } from '../native';

/** Déclenche l'enregistrement d'un fichier produit dans l'onglet. */
export function downloadBlob(blob: Blob, filename: string) {
  if (isNativeApp()) {
    void import('./native-save').then(({ saveNative }) => saveNative(blob, filename)).catch((error: unknown) => {
      window.alert(`Enregistrement impossible : ${error instanceof Error ? error.message : String(error)}`);
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Safari lit l'adresse de façon asynchrone : la révoquer trop tôt annule
  // le téléchargement des gros fichiers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Taille lisible, à la française : « 512 o », « 1,5 Ko », « 2 Mo », « 1,2 Go ». */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${Math.round(bytes)} o`;
  const units = ['Ko', 'Mo', 'Go'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '').replace('.', ',');
  return `${text} ${units[unit]}`;
}
