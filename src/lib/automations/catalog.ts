// Catalogue des outils utilisables dans une recette : lesquels, ce qu'ils
// acceptent, ce qu'ils produisent, et quels réglages ne doivent jamais être
// enregistrés.

import { tools, type Tool } from '@/constants/tools';
import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ToolOption } from '@/lib/pdf/types';
import { acceptedExtensions, isAcceptedName } from '@/lib/ux/file-intake';
import type { OptionValues } from '@/lib/ux/option-persistence';

/** Outils exclus d'office : fichier supplémentaire d'un autre type (une seule entrée par étape). */
const EXCLUDED = new Set(['filigrane-image', 'signer-certificat', 'publipostage', 'comparer-visuel']);

/** Jamais écrit dans une recette ni dans un export : toujours demandé au lancement. */
export function isSensitiveOption(option: ToolOption): boolean {
  return option.type === 'password' || option.type === 'signature' || option.sensitive === true;
}

/**
 * Vrai si l'outil peut être une étape : il reçoit des fichiers, n'a pas de flux
 * interactif (éditeur, scanner), pas de signature dessinée, et un seul type d'entrée.
 */
export function isAutomatable(toolId: string): boolean {
  const config = toolConfigs[toolId];
  if (!config || !config.available || config.noInput || EXCLUDED.has(toolId)) return false;
  return !(config.options ?? []).some((option) => option.type === 'signature');
}

/**
 * Extension (avec le point) des fichiers produits par chaque outil, ex. `'.pdf'`.
 * Une fonction quand elle dépend des réglages. Absent : sortie non réutilisable
 * (archive, rapport) ou variable, l'outil ne peut être que la dernière étape.
 * Gardée ici plutôt que dans tool-config pour ne pas alourdir le premier chargement.
 */
export const PRODUCES: Record<string, string | ((options: OptionValues) => string)> = {
  fusionner: '.pdf',
  diviser: '.pdf',
  compresser: '.pdf',
  pivoter: '.pdf',
  organiser: '.pdf',
  reparer: '.pdf',
  numeros: '.pdf',
  filigrane: '.pdf',
  modifier: '.pdf',
  signer: '.pdf',
  rogner: '.pdf',
  censurer: '.pdf',
  proteger: '.pdf',
  deverrouiller: '.pdf',
  'purge-adn': '.pdf',
  'pdf-jpg': (o) => (o.format === 'png' ? '.png' : '.jpg'),
  'jpg-pdf': '.pdf',
  'pdf-word': '.docx',
  'pdf-ppt': '.pptx',
  'pdf-excel': '.xlsx',
  'word-pdf': '.pdf',
  'ppt-pdf': '.pdf',
  'excel-pdf': '.pdf',
  'html-pdf': '.pdf',
  numeriser: '.pdf',
  'extraire-pages': '.pdf',
  'supprimer-pages': '.pdf',
  'inverser-pages': '.pdf',
  entrelacer: '.pdf',
  'n-up': '.pdf',
  redimensionner: '.pdf',
  'pdf-texte': '.txt',
  'texte-pdf': '.pdf',
  'markdown-pdf': '.pdf',
  'csv-pdf': '.pdf',
  'aplatir-formulaire': '.pdf',
  'niveaux-gris': '.pdf',
  'entete-pied': '.pdf',
  tampon: '.pdf',
  'anonymiser-rgpd': '.pdf',
  'image-convertir': (o) => (o.format === 'png' ? '.png' : o.format === 'jpg' ? '.jpg' : '.webp'),
  'heic-jpg': '.jpg',
  'pdf-markdown': '.md',
  'pdf-html': (o) => (o.format === 'epub' ? '.epub' : o.format === 'json' ? '.json' : '.html'),
  'epub-pdf': '.pdf',
  redresser: '.pdf',
  'extraire-tableaux': '.csv',
  livret: '.pdf',
  bates: '.pdf',
  'inverser-couleurs': '.pdf',
  'json-pdf': '.pdf',
  'page-blanche': '.pdf',
  'dupliquer-pages': '.pdf',
  'pages-paires-impaires': '.pdf',
  'pages-blanches': '.pdf',
  metadonnees: '.pdf',
  'supprimer-annotations': '.pdf',
  'couper-pages': '.pdf',
  'ajouter-marges': '.pdf',
};

/** Extension (avec le point) des fichiers produits, ou null si l'outil ne la déclare pas. */
export function outputExtension(toolId: string, options: OptionValues): string | null {
  const produces = PRODUCES[toolId];
  if (!produces) return null;
  return typeof produces === 'function' ? produces(options) : produces;
}

const automatableTools = (): Tool[] => tools.filter((tool) => isAutomatable(tool.id));

/** Extensions de départ possibles, `.pdf` d'abord puis ordre alphabétique. */
export function startingExtensions(): string[] {
  const all = new Set<string>();
  for (const tool of automatableTools()) {
    for (const extension of acceptedExtensions(toolConfigs[tool.id].accept)) all.add(extension);
  }
  return [...all].sort((a, b) => (a === '.pdf' ? -1 : b === '.pdf' ? 1 : a.localeCompare(b)));
}

/** Outils automatisables qui acceptent cette extension (l'empreinte accepte tout), dans l'ordre du catalogue. */
export function toolsAccepting(extension: string): Tool[] {
  return automatableTools().filter((tool) =>
    isAcceptedName(`fichier${extension}`, acceptedExtensions(toolConfigs[tool.id].accept)),
  );
}
