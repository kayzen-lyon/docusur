// Outils confiés au moteur Rust dans l'application Windows. Chacun rend les
// mêmes fichiers et messages que sa version du site (processors.ts,
// engine-processors.ts, new-tools.ts), dont il reprend les contrôles.
import type { OutilNatif } from './registre';
import type { ProcessedResult, ProgressCallback } from '@/lib/pdf/types';
import {
  ENCRYPTED_PDF_MESSAGE, formatBytes, isPdfFile, numberOption, outputName, pdfErrorMessage,
  resolvePageSelection, splitGroups, textOption, uniqueFileName,
} from '@/lib/pdf/shared';
import { avecDocuments, ErreurMoteur, executer, type Requete } from './client';

type Options = Parameters<typeof textOption>[0];

/** Lance un traitement en traduisant l'avancement et les refus. */
async function traiter(
  files: File[], requete: Requete, onProgress: ProgressCallback, signal: AbortSignal | undefined, etape: (fait: number, total: number) => string,
) {
  try {
    return await executer(requete, {
      signal,
      avancer: (fait, total) => onProgress(10 + (fait / total) * 85, etape(fait, total)),
    });
  } catch (erreur) {
    if (!(erreur instanceof ErreurMoteur)) throw erreur;
    const nom = files[erreur.fichier]?.name;
    if (erreur.code === 'protege') throw new Error(`« ${nom} » : ${ENCRYPTED_PDF_MESSAGE}`, { cause: erreur });
    if (erreur.code === 'illisible') throw new Error(pdfErrorMessage(erreur, nom, true), { cause: erreur });
    if (erreur.code === 'sans-page') throw new Error(`« ${nom} » ne contient aucune page.`, { cause: erreur });
    throw erreur;
  }
}

const compter = async (files: File[], fichier: number, signal?: AbortSignal) =>
  (await traiter(files, { action: 'compter', fichier }, () => undefined, signal, () => '')).infos.pages;

const typer = (blob: Blob, type: string) => blob.slice(0, blob.size, type);
const enPdf = (blob: Blob) => typer(blob, 'application/pdf');

const pagesChoisies = (options: Options, total: number) =>
  [...new Set(resolvePageSelection(textOption(options, 'pages'), total, true))].sort((a, b) => a - b);

const diviser: OutilNatif = (files, onProgress, options, signal) => avecDocuments(files, async ([fichier]) => {
  onProgress(5, 'Chargement du PDF…');
  const total = await compter(files, fichier, signal);
  const groupes = splitGroups(total, textOption(options, 'mode', 'pages') as 'pages' | 'every' | 'ranges', {
    every: numberOption(options, 'every', 2, 1, 9999),
    ranges: textOption(options, 'ranges'),
  });
  const { sorties } = await traiter(files, { action: 'decouper', fichier, groupes }, onProgress, signal,
    (fait, nombre) => `Fichier ${fait}/${nombre}…`);
  const pris = new Set<string>();
  const resultats = groupes.map((groupe, g) => {
    const [premiere, derniere] = [groupe[0] + 1, groupe[groupe.length - 1] + 1];
    const contigu = groupe.every((index, i) => i === 0 || index === groupe[i - 1] + 1);
    const suffixe = groupe.length === 1 ? `page_${premiere}` : contigu ? `pages_${premiere}-${derniere}` : `partie_${g + 1}`;
    return { blob: enPdf(sorties[g].fichier), filename: uniqueFileName(outputName(files[0], suffixe), pris) };
  });
  return { files: resultats, message: `${resultats.length} fichier(s) créé(s) à partir de ${total} page(s).` };
});

const extraire: OutilNatif = (files, onProgress, options, signal) => avecDocuments(files, async ([fichier]) => {
  onProgress(10, 'Chargement…');
  const total = await compter(files, fichier, signal);
  const pages = resolvePageSelection(textOption(options, 'pages'), total);
  if (!pages.length) throw new Error('Indiquez les pages à extraire (ex. « 1, 3, 5-9 »).');
  const { sorties } = await traiter(files, { action: 'decouper', fichier, groupes: [pages] }, onProgress, signal, () => 'Extraction…');
  return {
    files: [{ blob: enPdf(sorties[0].fichier), filename: outputName(files[0], 'extrait') }],
    message: `${pages.length} page(s) extraite(s) sur ${total}.`,
  };
});

const compresser: OutilNatif = async (files, onProgress, options, signal) => {
  const niveau = textOption(options, 'level', 'sans-perte');
  // Sans perte, le trajet vers le moteur coûte plus qu'il ne fait gagner.
  if (niveau === 'sans-perte') return null;
  const avant = files[0].size;
  onProgress(10, 'Rendu des pages…');
  const { sorties } = await avecDocuments(files, ([fichier]) => traiter(files, {
    // Un niveau inconnu vaut « équilibré », comme sur le site.
    action: 'compresser', fichier, niveau: ['leger', 'extreme'].includes(niveau) ? niveau : 'recommande',
  }, onProgress, signal, (fait, total) => `Compression page ${fait}/${total}…`));
  const apres = sorties[0].fichier.size;
  if (apres >= avant) {
    return {
      files: [{ blob: files[0], filename: files[0].name }],
      message: `Ce PDF est déjà optimisé (${formatBytes(avant)}) : votre fichier d'origine est rendu tel quel. Le mode image n'apporte aucun gain sur ce document.`,
    };
  }
  return {
    files: [{ blob: enPdf(sorties[0].fichier), filename: outputName(files[0], 'compressé') }],
    message: `Taille réduite de ${((1 - apres / avant) * 100).toFixed(1)}% (${formatBytes(avant)} → ${formatBytes(apres)}). Attention : les pages sont désormais des images, le texte n'est plus sélectionnable ni recherchable, les liens et les formulaires sont perdus.`,
  };
};

const enDonnees = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const lecteur = new FileReader();
  lecteur.onload = () => resolve(String(lecteur.result));
  lecteur.onerror = () => reject(lecteur.error ?? new Error('Vignette illisible.'));
  lecteur.readAsDataURL(typer(blob, 'image/jpeg'));
});

const enImages: OutilNatif = (files, onProgress, options, signal) => avecDocuments(files, async ([fichier]) => {
  onProgress(5, 'Chargement du PDF…');
  const ppp = numberOption(options, 'dpi', 150, 36, 600);
  const format = textOption(options, 'format', 'jpg') === 'png' ? 'png' : 'jpg';
  // Sans choix de pages, inutile d'en demander le nombre.
  const choix = textOption(options, 'pages').trim();
  const pages = choix ? pagesChoisies(options, await compter(files, fichier, signal)) : [];
  const { sorties, infos } = await traiter(files, {
    action: 'rendre', fichier, pages, ppp, format, qualite: numberOption(options, 'quality', 90, 30, 100),
  }, onProgress, signal, (fait, total) => `Rendu de la page ${fait}/${total}…`);
  const resultats: ProcessedResult['files'] = await Promise.all(sorties.map(async ({ fichier: image, vignette }, i) => ({
    blob: typer(image, format === 'png' ? 'image/png' : 'image/jpeg'),
    filename: outputName(files[0], `page_${infos.traitees[i] + 1}`, format),
    preview: vignette ? await enDonnees(vignette) : undefined,
  })));
  return {
    files: resultats,
    message: `${resultats.length} page(s) convertie(s) en ${format.toUpperCase()} à ${ppp} ppp.`
      + (infos.reduites ? ` ${infos.reduites} page(s) très grande(s) ont été rendues à une résolution inférieure pour ne pas saturer la mémoire.` : ''),
  };
});

const censurer: OutilNatif = async (files, onProgress, options, signal) => {
  const termes = [...new Set(textOption(options, 'searchText').split(',').map((t) => t.trim()).filter(Boolean))];
  if (termes.length === 0) throw new Error('Veuillez saisir le texte à censurer.');
  onProgress(5, 'Recherche du texte…');
  try {
    const { sorties, infos } = await avecDocuments(files, ([fichier]) => traiter(files, { action: 'censurer', fichier, termes },
      onProgress, signal, (fait, total) => `Caviardage page ${fait}/${total}…`));
    return {
      files: [{ blob: enPdf(sorties[0].fichier), filename: outputName(files[0], 'censuré') }],
      message: infos.incomplet
        ? "Des occurrences ont été supprimées, mais certaines ont pu subsister après plusieurs passes : relancez l'outil sur le résultat et vérifiez-le."
        : `${infos.occurrences} occurrence(s) supprimée(s) du texte des pages et recouverte(s) d'un bloc noir. Les métadonnées, les signets et le texte présent dans les images ne sont pas traités.`,
    };
  } catch (erreur) {
    if (erreur instanceof ErreurMoteur && erreur.code === 'aucune-occurrence') {
      throw new Error("Aucune occurrence trouvée : rien n'a été censuré. Vérifiez l'orthographe et séparez plusieurs termes par des virgules. Le texte d'un PDF numérisé (image) ne peut pas être recherché.", { cause: erreur });
    }
    throw erreur;
  }
};

const ocr: OutilNatif = async (files, onProgress, options, signal) => {
  // Une image seule reste traitée par la version du site.
  if (!isPdfFile(files[0])) return null;
  return avecDocuments(files.slice(0, 1), async ([fichier]) => {
    onProgress(5, 'Chargement du moteur de reconnaissance…');
    const pages = pagesChoisies(options, await compter(files, fichier, signal));
    const { sorties, infos } = await traiter(files, { action: 'ocr', fichier, pages }, onProgress, signal,
      (fait, total) => `Reconnaissance : ${fait} page(s) sur ${total}…`);
    const texte = infos.textes.map((t) => `${t.trimEnd()}\n\n`).join('');
    const caracteres = texte.replace(/\s/g, '').length;
    return {
      files: [
        { blob: enPdf(sorties[0].fichier), filename: outputName(files[0], 'cherchable') },
        { blob: new Blob([texte], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], 'ocr', 'txt') },
      ],
      message: `${pages.length} page(s) analysée(s), ${caracteres.toLocaleString('fr-FR')} caractères reconnus (français et anglais). `
        + (caracteres === 0 ? "Aucun texte n'a été reconnu : vérifiez la netteté du document. " : 'La reconnaissance peut comporter des erreurs : relisez le texte. ')
        + (infos.lisibles ? `${infos.lisibles} page(s) contenaient déjà du texte : elles sont conservées telles quelles.` : ''),
    };
  });
};

export const outilsNatifs: Record<string, OutilNatif> = {
  diviser, 'extraire-pages': extraire, compresser, 'pdf-jpg': enImages, censurer, ocr,
};
