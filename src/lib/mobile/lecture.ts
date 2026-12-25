// Du scan au document : PDF, et texte reconnu sur l'appareil.
import { creerMoteurOcr } from '@/lib/pdf/ocr-worker';
import { loadPdfLib, pdfBlob } from '@/lib/pdf/shared';
import type { ProgressCallback } from '@/lib/pdf/types';

/** Petit côté d'une feuille A4, en points PDF. */
const A4 = { petit: 595.28, grand: 841.89 };

const largeurDePage = (l: number, h: number) => (l > h ? A4.grand : A4.petit);

export async function creerPdf(images: readonly Blob[]): Promise<Blob> {
  const { PDFDocument } = await loadPdfLib();
  const pdf = await PDFDocument.create();
  for (const image of images) {
    const jpg = await pdf.embedJpg(await image.arrayBuffer());
    const largeur = largeurDePage(jpg.width, jpg.height);
    const hauteur = (largeur * jpg.height) / jpg.width;
    pdf.addPage([largeur, hauteur]).drawImage(jpg, { x: 0, y: 0, width: largeur, height: hauteur });
  }
  return pdfBlob(await pdf.save());
}

export interface Lecture {
  texte: string;
  /** PDF où le texte peut être cherché et copié. */
  pdf: Blob;
}

/** « mot cou-\npé » → « mot coupé » ; garde les paragraphes, retire les lignes vides en trop. */
export function mettreAuPropre(texte: string): string {
  return texte.replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** Sans ses données, le moteur attendrait sans fin et ne pourrait plus être arrêté : on vérifie avant. */
async function verifierLangues(): Promise<void> {
  for (const langue of ['fra', 'eng']) {
    const reponse = await fetch(`/tessdata/${langue}.traineddata`);
    void reponse.body?.cancel();
    if (!reponse.ok) throw new Error("La lecture de texte n'est pas disponible. Réinstallez l'application.");
  }
}

export async function lireTexte(images: readonly Blob[], suivre: ProgressCallback, signal: AbortSignal): Promise<Lecture> {
  let encours = 0;
  suivre(4, 'Préparation');
  await verifierLangues();
  signal.throwIfAborted();
  const moteur = await creerMoteurOcr(({ status, progress }) => {
    if (status !== 'recognizing text' || signal.aborted) return;
    suivre(12 + ((encours + progress) / images.length) * 80, images.length > 1 ? `Page ${encours + 1} sur ${images.length}` : 'Lecture du texte');
  });
  const arreter = () => { void moteur.terminate(); };
  signal.addEventListener('abort', arreter);
  try {
    signal.throwIfAborted();
    const { PDFDocument } = await loadPdfLib();
    const pdf = await PDFDocument.create();
    const textes: string[] = [];
    for (const image of images) {
      const lecture = moteur.recognize(image, {}, { text: true, pdf: true });
      // Un moteur arrêté ne répond plus : l'abandon doit rendre la main tout de suite.
      const abandon = new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      const { data } = await Promise.race([lecture, abandon]);
      textes.push(mettreAuPropre(data.text ?? ''));
      if (!data.pdf) throw new Error("Le PDF de cette page n'a pas pu être créé.");
      const lu = await PDFDocument.load(new Uint8Array(data.pdf));
      const [page] = await pdf.copyPages(lu, [0]);
      const { width, height } = page.getSize();
      const echelle = largeurDePage(width, height) / width;
      page.scale(echelle, echelle);
      pdf.addPage(page);
      encours++;
    }
    suivre(96, 'Création du PDF');
    return { texte: textes.filter(Boolean).join('\n\n'), pdf: pdfBlob(await pdf.save()) };
  } finally {
    signal.removeEventListener('abort', arreter);
    await moteur.terminate();
  }
}

/** « Scan 25-12-2026 14h05 » */
export function nomDuScan(date = new Date()): string {
  const deux = (n: number) => String(n).padStart(2, '0');
  return `Scan ${deux(date.getDate())}-${deux(date.getMonth() + 1)}-${date.getFullYear()} ${deux(date.getHours())}h${deux(date.getMinutes())}`;
}

/** Retire ce qu'un nom de fichier Android ou Windows refuse. */
export function nomDeFichier(nom: string, extension: string): string {
  // eslint-disable-next-line no-control-regex
  const propre = nom.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^\.+/, '').trim().slice(0, 100);
  return `${propre || nomDuScan()}.${extension}`;
}
