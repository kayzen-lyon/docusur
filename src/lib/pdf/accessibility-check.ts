import type { PDFDict, PDFDocument, PDFObject } from 'pdf-lib';
import type { ProcessorFn } from './types';
import { loadPdfLib, outputName } from './shared';
import { openPdf } from './mupdf-engine';

// Contrôle d'accessibilité inspiré des exigences PDF/UA (ISO 14289) et du
// RGAA : ce qui se vérifie dans la structure du fichier. Ce n'est pas une
// certification : l'ordre de lecture, la pertinence des textes alternatifs et
// les contrastes demandent une vérification humaine.

export type Status = 'conforme' | 'à corriger' | 'à vérifier' | 'info';

export interface Check {
  label: string;
  status: Status;
  detail: string;
}

const MAX_NODES = 200_000;
const LONG_DOCUMENT = 20;

interface StructStats { tags: Map<string, number>; figures: number; figuresWithoutAlt: number; headings: number }

async function structureOf(doc: PDFDocument, root: PDFDict): Promise<StructStats> {
  const { PDFArray, PDFDict, PDFName, PDFRef } = await loadPdfLib();
  const roleMap = root.lookupMaybe(PDFName.of('RoleMap'), PDFDict);
  const standard = (name: string, depth = 0): string => {
    const mapped = roleMap?.lookupMaybe(PDFName.of(name), PDFName)?.decodeText();
    return mapped && mapped !== name && depth < 8 ? standard(mapped, depth + 1) : name;
  };
  const stats: StructStats = { tags: new Map(), figures: 0, figuresWithoutAlt: 0, headings: 0 };
  const seen = new Set<string>();
  let visited = 0;
  const walk = (obj: PDFObject | undefined) => {
    if (!obj || visited++ > MAX_NODES) return;
    if (obj instanceof PDFRef) {
      const key = obj.toString();
      if (seen.has(key)) return;
      seen.add(key);
      walk(doc.context.lookup(obj));
      return;
    }
    if (obj instanceof PDFArray) {
      for (let i = 0; i < obj.size(); i++) walk(obj.get(i));
      return;
    }
    if (!(obj instanceof PDFDict)) return;
    const s = obj.lookupMaybe(PDFName.of('S'), PDFName);
    if (s) {
      const tag = standard(s.decodeText());
      stats.tags.set(tag, (stats.tags.get(tag) ?? 0) + 1);
      if (tag === 'Figure') {
        stats.figures++;
        const alt = obj.lookup(PDFName.of('Alt')) ?? obj.lookup(PDFName.of('ActualText'));
        const text = alt && 'decodeText' in alt ? String((alt as { decodeText(): string }).decodeText()).trim() : '';
        if (!text) stats.figuresWithoutAlt++;
      }
      if (/^H[1-6]?$/.test(tag)) stats.headings++;
    }
    walk(obj.get(PDFName.of('K')));
  };
  walk(root.get(PDFName.of('K')));
  return stats;
}

/** Critères vérifiables automatiquement, dans l'ordre du rapport. */
export async function checkAccessibility(bytes: Uint8Array): Promise<{ checks: Check[]; pageCount: number }> {
  const lib = await loadPdfLib();
  const { PDFArray, PDFBool, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFString, PDFHexString, decodePDFRawStream } = lib;
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch (error) {
    throw new Error('Ce fichier n\'est pas un PDF lisible.', { cause: error });
  }
  const catalog = doc.catalog;
  const checks: Check[] = [];
  const add = (label: string, status: Status, detail: string) => checks.push({ label, status, detail });
  const str = (obj: PDFObject | undefined) => (obj instanceof PDFString || obj instanceof PDFHexString ? obj.decodeText().trim() : '');
  const pageCount = doc.getPageCount();

  // 1. Balisage
  const markInfo = catalog.lookupMaybe(PDFName.of('MarkInfo'), PDFDict);
  const marked = markInfo?.lookup(PDFName.of('Marked')) === PDFBool.True;
  const structRoot = catalog.lookupMaybe(PDFName.of('StructTreeRoot'), PDFDict);
  const stats = structRoot ? await structureOf(doc, structRoot) : null;
  const tagCount = stats ? [...stats.tags.values()].reduce((a, b) => a + b, 0) : 0;
  if (marked && stats && tagCount > 0) {
    add('PDF balisé', 'conforme', `Arbre de structure présent (${tagCount} élément(s)).`);
  } else if (stats && tagCount > 0) {
    add('PDF balisé', 'à corriger', 'Arbre de structure présent, mais le document ne se déclare pas balisé (/MarkInfo /Marked absent).');
  } else {
    add('PDF balisé', 'à corriger', 'Aucune structure : les lecteurs d\'écran lisent le texte sans titres, listes ni ordre de lecture fiable. Réexportez le document source avec l\'option « PDF balisé / accessible ».');
  }

  // 2. Langue
  const lang = str(catalog.lookup(PDFName.of('Lang')));
  add('Langue du document', lang ? 'conforme' : 'à corriger',
    lang ? `Langue déclarée : ${lang}.` : 'Aucune langue déclarée : la synthèse vocale risque de mal prononcer le texte.');

  // 3. Titre
  const title = (doc.getTitle() ?? '').trim();
  const prefs = catalog.lookupMaybe(PDFName.of('ViewerPreferences'), PDFDict);
  const displayTitle = prefs?.lookup(PDFName.of('DisplayDocTitle')) === PDFBool.True;
  if (!title) add('Titre du document', 'à corriger', 'Aucun titre dans les métadonnées : le nom du fichier est annoncé à la place.');
  else if (!displayTitle) add('Titre du document', 'à corriger', `Titre « ${title} » présent, mais la visionneuse affichera le nom du fichier (DisplayDocTitle absent).`);
  else add('Titre du document', 'conforme', `« ${title} », affiché dans la barre de titre.`);

  // 4. Texte réel (pas d'images de texte)
  const textless: number[] = [];
  const mu = await openPdf(bytes).catch(() => null);
  if (mu) {
    try {
      for (let i = 0; i < mu.countPages(); i++) {
        const page = mu.loadPage(i);
        const structured = page.toStructuredText('');
        if (!structured.asText().trim()) textless.push(i + 1);
        structured.destroy();
        page.destroy();
      }
    } finally {
      mu.destroy();
    }
    if (!textless.length) add('Texte réel', 'conforme', 'Chaque page contient du texte sélectionnable.');
    else if (textless.length === pageCount) add('Texte réel', 'à corriger', 'Aucune page ne contient de texte : document numérisé ou texte vectorisé. Passez-le par l\'outil OCR.');
    else add('Texte réel', 'à vérifier', `Page(s) sans texte : ${summarize(textless)}. Si elles contiennent du texte en image, passez-les par l'OCR.`);
  } else {
    add('Texte réel', 'à vérifier', 'Le texte n\'a pas pu être analysé (document chiffré ?).');
  }

  // 5. Polices incorporées
  const missing = new Set<string>();
  const seenFonts = new Set<string>();
  for (const page of doc.getPages()) {
    const fonts = page.node.Resources()?.lookupMaybe(PDFName.of('Font'), PDFDict);
    for (const [, ref] of fonts?.entries() ?? []) {
      const key = ref instanceof PDFRef ? ref.toString() : '';
      if (key && seenFonts.has(key)) continue;
      if (key) seenFonts.add(key);
      const font = doc.context.lookup(ref);
      if (!(font instanceof PDFDict)) continue;
      const subtype = font.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText();
      if (subtype === 'Type3') continue;
      const descendant = subtype === 'Type0' ? font.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray)?.lookup(0, PDFDict) : font;
      const descriptor = descendant?.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
      const embedded = ['FontFile', 'FontFile2', 'FontFile3'].some((k) => descriptor?.has(PDFName.of(k)));
      if (!embedded) missing.add(font.lookupMaybe(PDFName.of('BaseFont'), PDFName)?.decodeText().replace(/^[A-Z]{6}\+/, '') ?? 'sans nom');
    }
  }
  add('Polices incorporées', missing.size ? 'à corriger' : 'conforme',
    missing.size ? `Non incorporée(s) : ${[...missing].slice(0, 10).join(', ')}${missing.size > 10 ? '…' : ''}. L'affichage et l'extraction du texte peuvent varier.` : `${seenFonts.size} police(s), toutes incorporées.`);

  // 6. Textes alternatifs et titres (seulement si le document est balisé)
  if (stats && tagCount > 0) {
    if (!stats.figures) add('Textes alternatifs des images', 'info', 'Aucune figure balisée. Si le document contient des images porteuses de sens, elles doivent être balisées « Figure » avec un texte alternatif.');
    else add('Textes alternatifs des images', stats.figuresWithoutAlt ? 'à corriger' : 'conforme',
      stats.figuresWithoutAlt ? `${stats.figuresWithoutAlt} figure(s) sur ${stats.figures} sans texte alternatif.` : `${stats.figures} figure(s), toutes avec un texte alternatif (pertinence à relire).`);
    add('Titres de section', stats.headings ? 'conforme' : (pageCount > 2 ? 'à vérifier' : 'info'),
      stats.headings ? `${stats.headings} titre(s) balisé(s) : la navigation par titres est possible.` : 'Aucun titre balisé (H1 à H6) : la navigation au lecteur d\'écran sera difficile dans un long document.');
  }

  // 7. Signets
  const outlines = catalog.lookupMaybe(PDFName.of('Outlines'), PDFDict);
  const hasOutline = !!outlines?.get(PDFName.of('First'));
  if (hasOutline) add('Signets', 'conforme', 'Le document a des signets.');
  else add('Signets', pageCount > LONG_DOCUMENT ? 'à corriger' : 'info',
    pageCount > LONG_DOCUMENT ? `${pageCount} pages sans signets : ajoutez-en avec l'outil « Signets ».` : 'Pas de signets (facultatif pour un document court).');

  // 8. Annotations : ordre de tabulation, liens décrits, champs nommés
  let pagesWithAnnots = 0;
  let pagesWithoutTabs = 0;
  let links = 0;
  let linksWithoutText = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots?.size()) continue;
    pagesWithAnnots++;
    if (page.node.lookupMaybe(PDFName.of('Tabs'), PDFName)?.decodeText() !== 'S') pagesWithoutTabs++;
    for (let i = 0; i < annots.size(); i++) {
      const annot = annots.lookup(i);
      if (!(annot instanceof PDFDict) || annot.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText() !== 'Link') continue;
      links++;
      if (!str(annot.lookup(PDFName.of('Contents')))) linksWithoutText++;
    }
  }
  if (pagesWithAnnots) {
    add('Ordre de tabulation', pagesWithoutTabs ? 'à corriger' : 'conforme',
      pagesWithoutTabs ? `${pagesWithoutTabs} page(s) avec liens ou champs n'imposent pas l'ordre de la structure (/Tabs /S).` : 'L\'ordre de tabulation suit la structure.');
  }
  if (links) {
    add('Liens décrits', linksWithoutText ? 'à vérifier' : 'conforme',
      linksWithoutText ? `${linksWithoutText} lien(s) sur ${links} sans description (/Contents).` : `${links} lien(s), tous décrits.`);
  }
  try {
    const fields = doc.getForm().getFields();
    if (fields.length) {
      const unnamed = fields.filter((f) => !str(f.acroField.dict.lookup(PDFName.of('TU'))));
      add('Champs de formulaire nommés', unnamed.length ? 'à corriger' : 'conforme',
        unnamed.length ? `${unnamed.length} champ(s) sur ${fields.length} sans info-bulle (/TU) : le lecteur d'écran n'annonce que leur nom technique.` : `${fields.length} champ(s), tous avec une info-bulle.`);
    }
  } catch {
    // Formulaire mal formé : ignoré, les autres critères restent valables.
  }

  // 9. Chiffrement
  const encrypt = doc.context.trailerInfo.Encrypt;
  if (encrypt) {
    const dict = encrypt instanceof PDFRef ? doc.context.lookup(encrypt) : encrypt;
    const p = dict instanceof PDFDict ? dict.lookupMaybe(PDFName.of('P'), PDFNumber)?.asNumber() : undefined;
    // Bit 10 (valeur 512) : extraction pour l'accessibilité autorisée.
    const allowed = p === undefined || (p & 512) !== 0;
    add('Chiffrement', allowed ? 'conforme' : 'à corriger',
      allowed ? 'Document chiffré, mais les technologies d\'assistance peuvent lire le contenu.' : 'Le chiffrement interdit l\'accès au contenu pour les technologies d\'assistance.');
  }

  // 10. Déclaration PDF/UA
  const metadata = catalog.lookup(PDFName.of('Metadata'));
  let xmp = '';
  try {
    if (metadata instanceof PDFRawStream) xmp = new TextDecoder().decode(decodePDFRawStream(metadata).decode());
  } catch {
    // Flux de métadonnées illisible : la déclaration est simplement absente.
  }
  add('Déclaration PDF/UA', 'info',
    /pdfuaid:part/.test(xmp) ? 'Le fichier se déclare conforme PDF/UA (déclaration non vérifiée ici).' : 'Le fichier ne se déclare pas PDF/UA (facultatif).');

  return { checks, pageCount };
}

function summarize(pages: number[]): string {
  return pages.length > 12 ? `${pages.slice(0, 12).join(', ')}… (${pages.length} au total)` : pages.join(', ');
}

const SYMBOL: Record<Status, string> = { conforme: '[OK]', 'à corriger': '[À CORRIGER]', 'à vérifier': '[À VÉRIFIER]', info: '[INFO]' };

export const accessibilityReport: ProcessorFn = async (files, onProgress) => {
  onProgress(10, 'Analyse de la structure…');
  const { checks, pageCount } = await checkAccessibility(new Uint8Array(await files[0].arrayBuffer()));
  const toFix = checks.filter((c) => c.status === 'à corriger');
  const toReview = checks.filter((c) => c.status === 'à vérifier');
  const ok = checks.filter((c) => c.status === 'conforme');
  const lines = [
    'CONTRÔLE D\'ACCESSIBILITÉ — DocuSûr',
    `Fichier : ${files[0].name} (${pageCount} page(s))`,
    `Résultat : ${ok.length} conforme(s), ${toFix.length} à corriger, ${toReview.length} à vérifier.`,
    '',
    ...checks.flatMap((c) => [`${SYMBOL[c.status]} ${c.label}`, `    ${c.detail}`, '']),
    'Ce contrôle automatique suit les exigences de PDF/UA (ISO 14289) vérifiables dans le fichier.',
    'Il ne remplace pas une vérification humaine : ordre de lecture, pertinence des textes alternatifs,',
    'contrastes, tableaux et listes se contrôlent avec un lecteur d\'écran ou un outil comme PAC.',
    '',
  ];
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), filename: outputName(files[0], 'accessibilite', 'txt') }],
    message: toFix.length
      ? `${toFix.length} point(s) à corriger : ${toFix.map((c) => c.label.toLowerCase()).join(', ')}.${toReview.length ? ` ${toReview.length} à vérifier.` : ''}`
      : `Aucun défaut détecté automatiquement (${ok.length} critère(s) conforme(s)${toReview.length ? `, ${toReview.length} à vérifier` : ''}). Une vérification humaine reste nécessaire.`,
  };
};
