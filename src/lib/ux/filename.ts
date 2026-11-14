// Renommage d'un fichier produit avant son téléchargement.

const MAX_BASE_LENGTH = 120;

export interface FilenameParts {
  base: string;
  /** Extension avec son point (« .pdf »), ou chaîne vide. */
  ext: string;
}

export function splitFilename(name: string): FilenameParts {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return { base: name, ext: '' };
  return { base: name.slice(0, dot), ext: name.slice(dot) };
}

/**
 * Nettoie un nom saisi : retire les caractères interdits par Windows, macOS
 * ou Linux, les caractères de contrôle, les points et espaces en bout de nom.
 */
export function sanitizeBaseName(input: string): string {
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, MAX_BASE_LENGTH)
    .trim();
}

/**
 * Rend les noms uniques pour une archive ZIP, où deux entrées de même nom
 * s'écraseraient : « page.jpg », « page.jpg » → « page.jpg », « page (2).jpg ».
 */
export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const { base, ext } = splitFilename(name);
    let candidate = name;
    let counter = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base} (${counter})${ext}`;
      counter += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

/**
 * Applique un nouveau nom en conservant l'extension d'origine : on ne peut
 * pas transformer un PDF en « .jpg » par simple renommage. Si l'utilisateur
 * a retapé l'extension, elle n'est pas doublée. Nom vide → nom d'origine.
 */
export function renameKeepingExtension(original: string, requested: string): string {
  const { ext } = splitFilename(original);
  let base = requested.trim();
  if (ext && base.toLowerCase().endsWith(ext.toLowerCase())) base = base.slice(0, -ext.length);
  const clean = sanitizeBaseName(base);
  return clean ? clean + ext : original;
}
