import type { ProcessorFn } from './types';
import { NO_FORM_MESSAGE, fillForm, readFormFields, type FormField, type FormValues } from './form-fill';
import { loadPdfLib, outputName, parseCsv, safeFileName } from './shared';

// Publipostage : un formulaire PDF et un tableau CSV donnent un PDF rempli par
// ligne (archive ZIP), ou un seul PDF qui les met bout à bout.

export const MISSING_FILES_MESSAGE = 'Déposez un formulaire PDF et un fichier CSV (une ligne par document à produire).';
export const EMPTY_CSV_MESSAGE = 'Le CSV ne contient aucune ligne de données sous sa ligne d\'en-têtes.';
export const NO_MATCH_MESSAGE = 'Aucune colonne du CSV ne porte le nom d\'un champ du formulaire : nommez la première ligne comme les champs.';
export const MAX_ROWS = 1000;

/** Le CSV d'Excel en français est souvent en Windows-1252 plutôt qu'en UTF-8. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s_-]+/g, ' ').trim().toLowerCase();

/** Colonne du CSV → champ du formulaire : nom exact, sinon sans casse, accents ni séparateurs. */
export function matchColumns(headers: string[], fields: FormField[]): Map<number, FormField> {
  const editable = fields.filter((field) => !field.readOnly);
  const exact = new Map(editable.map((field) => [field.name, field]));
  const loose = new Map(editable.map((field) => [normalize(field.name), field]));
  const matched = new Map<number, FormField>();
  const used = new Set<string>();
  headers.forEach((header, index) => {
    const field = exact.get(header.trim()) ?? loose.get(normalize(header));
    if (field && !used.has(field.name)) {
      matched.set(index, field);
      used.add(field.name);
    }
  });
  return matched;
}

export const mailMerge: ProcessorFn = async (files, onProgress, options = {}) => {
  const pdf = files.find((file) => /\.pdf$/i.test(file.name) || file.type === 'application/pdf');
  const csv = files.find((file) => /\.csv$/i.test(file.name) || file.type === 'text/csv');
  if (!pdf || !csv) throw new Error(MISSING_FILES_MESSAGE);

  onProgress(5, 'Lecture du formulaire et du tableau…');
  const template = new Uint8Array(await pdf.arrayBuffer());
  const fields = await readFormFields(template);
  if (!fields.length) throw new Error(NO_FORM_MESSAGE);
  const table = parseCsv(decodeCsv(new Uint8Array(await csv.arrayBuffer())));
  const [headers = [], ...lines] = table;
  const rows = lines.filter((row) => row.some((cell) => cell.trim()));
  if (!rows.length) throw new Error(EMPTY_CSV_MESSAGE);
  if (rows.length > MAX_ROWS) throw new Error(`Le CSV compte ${rows.length} lignes : ${MAX_ROWS} au plus par publipostage. Découpez-le en plusieurs fichiers.`);
  const columns = matchColumns(headers, fields);
  if (!columns.size) throw new Error(NO_MATCH_MESSAGE);

  const merged = String(options.output ?? 'zip') === 'fusion';
  // Dans un PDF unique, des champs de même nom se mêleraient : on aplatit toujours.
  const flatten = merged || String(options.flatten ?? 'oui') !== 'non';
  const nameColumn = String(options.nameColumn ?? '').trim();
  const nameIndex = nameColumn ? headers.findIndex((h) => normalize(h) === normalize(nameColumn)) : -1;
  if (nameColumn && nameIndex < 0) throw new Error(`La colonne « ${nameColumn} » n'existe pas dans le CSV.`);

  const width = String(rows.length).length;
  const outputs: { name: string; bytes: Uint8Array }[] = [];
  const taken = new Set<string>();
  for (let r = 0; r < rows.length; r++) {
    onProgress(10 + Math.round((80 * r) / rows.length), `Document ${r + 1} sur ${rows.length}…`);
    const values: FormValues = {};
    for (const [index, field] of columns) values[field.name] = rows[r][index] ?? '';
    const { bytes } = await fillForm(template, values, { flatten });
    const number = String(r + 1).padStart(width, '0');
    let name = nameIndex >= 0 && rows[r][nameIndex]?.trim() ? safeFileName(rows[r][nameIndex].trim(), number) : number;
    while (taken.has(name.toLowerCase())) name = `${name}_${number}`;
    taken.add(name.toLowerCase());
    outputs.push({ name: `${name}.pdf`, bytes });
  }

  onProgress(92, merged ? 'Assemblage du PDF…' : 'Création de l\'archive…');
  const ignored = headers.filter((_, index) => !columns.has(index) && index !== nameIndex).filter((h) => h.trim());
  const summary = `${rows.length} document(s) depuis « ${csv.name} ». Colonnes associées : ${[...columns.values()].map((f) => f.name).join(', ')}.`
    + (ignored.length ? ` Colonnes sans champ correspondant : ${ignored.join(', ')}.` : '');

  if (merged) {
    const { PDFDocument } = await loadPdfLib();
    const out = await PDFDocument.create();
    for (const { bytes } of outputs) {
      const doc = await PDFDocument.load(bytes);
      for (const page of await out.copyPages(doc, doc.getPageIndices())) out.addPage(page);
    }
    onProgress(100, 'Terminé !');
    return {
      files: [{ blob: new Blob([new Uint8Array(await out.save())], { type: 'application/pdf' }), filename: outputName(pdf, 'publipostage') }],
      message: summary,
    };
  }

  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const { name, bytes } of outputs) zip.file(name, bytes);
  const blob = await zip.generateAsync({ type: 'blob' });
  onProgress(100, 'Terminé !');
  return { files: [{ blob, filename: outputName(pdf, 'publipostage', 'zip') }], message: summary };
};
