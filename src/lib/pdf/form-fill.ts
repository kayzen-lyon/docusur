import type { PDFDocument, PDFField, PDFFont } from 'pdf-lib';
import { embedTextFonts, loadPdfLib } from './shared';

// Formulaires PDF (AcroForm) : lire les champs, les remplir, échanger leurs
// valeurs en FDF, XFDF (formats d'Acrobat) ou JSON. Tout reste dans l'onglet.

export type FieldKind = 'text' | 'checkbox' | 'radio' | 'select';
export type FieldValue = string | boolean;
export type FormValues = Record<string, FieldValue>;

export interface FormField {
  name: string;
  kind: FieldKind;
  value: FieldValue;
  /** Choix possibles (boutons radio, listes). */
  options?: string[];
  multiline?: boolean;
  maxLength?: number;
  readOnly: boolean;
  /** Liste où l'on peut aussi saisir une valeur libre. */
  editable?: boolean;
}

export const NO_FORM_MESSAGE = 'Ce PDF ne contient aucun champ de formulaire à remplir.';

async function describeField(field: PDFField): Promise<FormField | null> {
  const lib = await loadPdfLib();
  const name = field.getName();
  const readOnly = field.isReadOnly();
  if (field instanceof lib.PDFTextField) {
    return {
      name, kind: 'text', value: field.getText() ?? '', readOnly,
      multiline: field.isMultiline(), maxLength: field.getMaxLength(),
    };
  }
  if (field instanceof lib.PDFCheckBox) return { name, kind: 'checkbox', value: field.isChecked(), readOnly };
  if (field instanceof lib.PDFRadioGroup) {
    return { name, kind: 'radio', value: field.getSelected() ?? '', options: field.getOptions(), readOnly };
  }
  if (field instanceof lib.PDFDropdown) {
    return { name, kind: 'select', value: field.getSelected()[0] ?? '', options: field.getOptions(), readOnly, editable: field.isEditable() };
  }
  if (field instanceof lib.PDFOptionList) {
    return { name, kind: 'select', value: field.getSelected()[0] ?? '', options: field.getOptions(), readOnly };
  }
  return null; // Boutons et champs de signature : rien à remplir.
}

async function openForm(bytes: Uint8Array): Promise<PDFDocument> {
  const { PDFDocument } = await loadPdfLib();
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (error) {
    if (error instanceof Error && /encrypt/i.test(error.message)) {
      throw new Error('Ce PDF est protégé : déverrouillez-le d\'abord avec l\'outil « Déverrouiller PDF ».', { cause: error });
    }
    throw new Error('Ce fichier n\'est pas un PDF lisible.', { cause: error });
  }
}

/** Champs remplissables du PDF, dans l'ordre du formulaire. */
export async function readFormFields(bytes: Uint8Array): Promise<FormField[]> {
  const doc = await openForm(bytes);
  const fields: FormField[] = [];
  for (const field of doc.getForm().getFields()) {
    const described = await describeField(field);
    if (described) fields.push(described);
  }
  return fields;
}

const OFF = /^(off|non|no|false|0|)$/i;

/** Interprète une valeur importée pour une case à cocher. */
export function asChecked(value: FieldValue): boolean {
  return typeof value === 'boolean' ? value : !OFF.test(value.trim());
}

function needsUnicode(font: PDFFont, values: FormValues): boolean {
  return Object.values(values).some((value) => {
    if (typeof value !== 'string' || !value) return false;
    try { font.encodeText(value); return false; } catch { return true; }
  });
}

export interface FillResult {
  bytes: Uint8Array;
  filled: number;
  /** Valeurs non appliquées : champ inconnu, en lecture seule ou choix impossible. */
  skipped: string[];
}

export async function fillForm(bytes: Uint8Array, values: FormValues, options: { flatten?: boolean } = {}): Promise<FillResult> {
  const lib = await loadPdfLib();
  const doc = await openForm(bytes);
  const form = doc.getForm();
  const fields = new Map(form.getFields().map((field) => [field.getName(), field]));
  const skipped: string[] = [];
  let filled = 0;

  for (const [name, value] of Object.entries(values)) {
    const field = fields.get(name);
    if (!field || field.isReadOnly()) { skipped.push(name); continue; }
    try {
      if (field instanceof lib.PDFTextField) {
        const text = typeof value === 'boolean' ? (value ? 'Oui' : '') : value;
        const max = field.getMaxLength();
        field.setText(max !== undefined ? text.slice(0, max) : text);
      } else if (field instanceof lib.PDFCheckBox) {
        if (asChecked(value)) field.check(); else field.uncheck();
      } else if (field instanceof lib.PDFRadioGroup) {
        const choice = String(value);
        if (!choice || OFF.test(choice)) field.clear();
        else if (field.getOptions().includes(choice)) field.select(choice);
        else { skipped.push(name); continue; }
      } else if (field instanceof lib.PDFDropdown || field instanceof lib.PDFOptionList) {
        const choice = String(value);
        if (!choice) field.clear();
        else if (field.getOptions().includes(choice) || (field instanceof lib.PDFDropdown && field.isEditable())) field.select(choice);
        else { skipped.push(name); continue; }
      } else { skipped.push(name); continue; }
      filled++;
    } catch {
      skipped.push(name);
    }
  }

  // Un formulaire XFA prendrait le pas sur les valeurs écrites dans les champs.
  if (form.hasXFA()) form.deleteXFA();
  const helvetica = await doc.embedFont(lib.StandardFonts.Helvetica);
  const font = needsUnicode(helvetica, values) ? (await embedTextFonts(doc)).regular : helvetica;
  try {
    form.updateFieldAppearances(font);
  } catch (error) {
    // Police Unicode indisponible (hors ligne) : la visionneuse dessinera les champs.
    if (options.flatten) {
      throw new Error('Certains caractères demandent une police qui n\'a pas pu être chargée (connexion ?) : le formulaire ne peut pas être aplati. Réessayez sans aplatir.', { cause: error });
    }
    form.acroForm.dict.set(lib.PDFName.of('NeedAppearances'), lib.PDFBool.True);
  }
  if (options.flatten) form.flatten({ updateFieldAppearances: false });
  return { bytes: await doc.save({ updateFieldAppearances: false }), filled, skipped };
}

// ───────────────────────── Échange de données ─────────────────────────

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const exportValue = (value: FieldValue) => (typeof value === 'boolean' ? (value ? 'Oui' : 'Off') : value);

/** XFDF (XML de formulaire d'Acrobat), noms complets « parent.enfant ». */
export function toXfdf(values: FormValues, pdfName: string): string {
  const fields = Object.entries(values)
    .map(([name, value]) => `    <field name="${escapeXml(name)}"><value>${escapeXml(exportValue(value))}</value></field>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve">\n  <f href="${escapeXml(pdfName)}"/>\n  <fields>\n${fields}\n  </fields>\n</xfdf>\n`;
}

export function toJson(values: FormValues): string {
  return `${JSON.stringify(values, null, 2)}\n`;
}

function parseXfdf(text: string): FormValues {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.getElementsByTagName('parsererror').length) throw new Error('XFDF illisible.');
  const values: FormValues = {};
  const walk = (node: Element, prefix: string) => {
    for (const child of Array.from(node.children)) {
      if (child.localName !== 'field') continue;
      const name = prefix + (child.getAttribute('name') ?? '');
      const value = Array.from(child.children).find((c) => c.localName === 'value');
      if (value) values[name] = value.textContent ?? '';
      walk(child, `${name}.`);
    }
  };
  for (const fields of Array.from(xml.getElementsByTagNameNS('*', 'fields'))) walk(fields, '');
  return values;
}

function parseJson(text: string): FormValues {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON attendu : un objet { "nom du champ": valeur }.');
  const values: FormValues = {};
  for (const [name, value] of Object.entries(data)) {
    if (typeof value === 'boolean' || typeof value === 'string') values[name] = value;
    else if (typeof value === 'number') values[name] = String(value);
    else if (Array.isArray(value) && value.length) values[name] = String(value[0]);
  }
  return values;
}

// FDF : syntaxe d'objets PDF. Petit lecteur suffisant pour /Fields, /T, /V, /Kids.
class PdfName { constructor(readonly name: string) {} }
type FdfDict = { [key: string]: FdfObject };
type FdfObject = string | number | boolean | null | PdfName | FdfObject[] | FdfDict;

const isDict = (o: FdfObject | undefined): o is FdfDict =>
  !!o && typeof o === 'object' && !Array.isArray(o) && !(o instanceof PdfName);

function decodePdfString(raw: string): string {
  if (raw.charCodeAt(0) === 0xfe && raw.charCodeAt(1) === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < raw.length; i += 2) out += String.fromCharCode((raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1));
    return out;
  }
  // PDFDocEncoding ≈ Latin-1 pour les caractères courants ; l'UTF-8 brut est aussi toléré.
  try { return decodeURIComponent(escape(raw)); } catch { return raw; }
}

function parseFdfObjects(text: string): FdfObject[] {
  let i = 0;
  const skip = () => {
    while (i < text.length) {
      if (/\s/.test(text[i])) i++;
      else if (text[i] === '%') { while (i < text.length && text[i] !== '\n' && text[i] !== '\r') i++; }
      else break;
    }
  };
  const literal = (): string => {
    let depth = 1;
    let out = '';
    i++;
    while (i < text.length && depth > 0) {
      const c = text[i++];
      if (c === '\\') {
        const n = text[i++];
        const map: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
        if (n in map) out += map[n];
        else if (/[0-7]/.test(n)) {
          let oct = n;
          while (oct.length < 3 && /[0-7]/.test(text[i])) oct += text[i++];
          out += String.fromCharCode(parseInt(oct, 8));
        } else if (n === '\r' || n === '\n') { if (n === '\r' && text[i] === '\n') i++; }
        else out += n;
      } else if (c === '(') { depth++; out += c; }
      else if (c === ')') { depth--; if (depth > 0) out += c; }
      else out += c;
    }
    return decodePdfString(out);
  };
  const value = (): FdfObject => {
    skip();
    const c = text[i];
    if (c === '<' && text[i + 1] === '<') {
      i += 2;
      const dict: FdfDict = {};
      for (;;) {
        skip();
        if (text.startsWith('>>', i)) { i += 2; return dict; }
        if (i >= text.length) return dict;
        const key = value();
        const entry = value();
        if (key instanceof PdfName) dict[key.name] = entry;
      }
    }
    if (c === '<') {
      const end = text.indexOf('>', i);
      const hex = text.slice(i + 1, end).replace(/\s/g, '');
      i = end + 1;
      let raw = '';
      for (let k = 0; k < hex.length; k += 2) raw += String.fromCharCode(parseInt(hex.slice(k, k + 2).padEnd(2, '0'), 16));
      return decodePdfString(raw);
    }
    if (c === '(') return literal();
    if (c === '[') {
      i++;
      const list: FdfObject[] = [];
      for (;;) {
        skip();
        if (text[i] === ']' || i >= text.length) { i++; return list; }
        list.push(value());
      }
    }
    if (c === '/') {
      i++;
      let name = '';
      while (i < text.length && !/[\s/<>[\]()%]/.test(text[i])) name += text[i++];
      return new PdfName(name.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
    }
    let word = '';
    while (i < text.length && !/[\s/<>[\]()%]/.test(text[i])) word += text[i++];
    if (!word) { i++; return null; }
    if (/^[+-]?\d*\.?\d+$/.test(word)) return Number(word);
    return word === 'true' ? true : word === 'false' ? false : null;
  };
  const out: FdfObject[] = [];
  while (i < text.length) {
    skip();
    if (i >= text.length) break;
    out.push(value());
  }
  return out;
}

function parseFdf(text: string): FormValues {
  const values: FormValues = {};
  const walk = (fields: FdfObject, prefix: string) => {
    if (!Array.isArray(fields)) return;
    for (const field of fields) {
      if (!isDict(field)) continue;
      const own = typeof field.T === 'string' ? field.T : '';
      const name = own ? prefix + own : prefix.replace(/\.$/, '');
      const v = field.V;
      if (typeof v === 'string') values[name] = v;
      else if (v instanceof PdfName) values[name] = v.name;
      else if (Array.isArray(v) && typeof v[0] === 'string') values[name] = v[0];
      if (field.Kids) walk(field.Kids, own ? `${name}.` : prefix);
    }
  };
  for (const object of parseFdfObjects(text.replace(/^[\s\S]*?(?=<<)/, ''))) {
    if (!isDict(object)) continue;
    const fdf = object.FDF;
    if (isDict(fdf)) walk(fdf.Fields ?? [], '');
  }
  return values;
}

/** Valeurs lues dans un fichier FDF, XFDF ou JSON (d'après son nom, puis son contenu). */
export function parseFormData(bytes: Uint8Array, fileName: string): FormValues {
  const name = fileName.toLowerCase();
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
  const trimmed = text.trimStart();
  try {
    if (name.endsWith('.json') || trimmed.startsWith('{')) return parseJson(text);
    if (name.endsWith('.xfdf') || name.endsWith('.xml') || trimmed.startsWith('<?xml') || trimmed.startsWith('<xfdf')) return parseXfdf(text);
    // FDF : octets bruts, un caractère par octet (les chaînes sont en PDFDocEncoding ou UTF-16).
    let raw = '';
    for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return parseFdf(raw);
  } catch (error) {
    throw new Error(`« ${fileName} » n'a pas pu être lu : attendu un fichier FDF, XFDF ou JSON de données de formulaire.`, { cause: error });
  }
}
