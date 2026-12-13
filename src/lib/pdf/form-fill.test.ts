import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { asChecked, fillForm, parseFormData, readFormFields, toJson, toXfdf } from './form-fill';

async function makeForm(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 600]);
  const form = doc.getForm();
  const nom = form.createTextField('identite.nom');
  nom.addToPage(page, { x: 50, y: 500, width: 200, height: 20 });
  const adresse = form.createTextField('adresse');
  adresse.enableMultiline();
  adresse.addToPage(page, { x: 50, y: 400, width: 300, height: 60 });
  const code = form.createTextField('code');
  code.setMaxLength(5);
  code.addToPage(page, { x: 50, y: 360, width: 80, height: 20 });
  form.createCheckBox('accord').addToPage(page, { x: 50, y: 320, width: 15, height: 15 });
  const civilite = form.createRadioGroup('civilite');
  civilite.addOptionToPage('Madame', page, { x: 50, y: 280, width: 15, height: 15 });
  civilite.addOptionToPage('Monsieur', page, { x: 100, y: 280, width: 15, height: 15 });
  const pays = form.createDropdown('pays');
  pays.addOptions(['France', 'Belgique', 'Suisse']);
  pays.addToPage(page, { x: 50, y: 240, width: 120, height: 20 });
  const fige = form.createTextField('fige');
  fige.setText('ne pas toucher');
  fige.enableReadOnly();
  fige.addToPage(page, { x: 50, y: 200, width: 120, height: 20 });
  return doc.save();
}

const enc = (text: string) => new TextEncoder().encode(text);

// La police Unicode se charge par fetch : on la sert depuis public/fonts.
beforeAll(() => {
  vi.stubGlobal('fetch', async (input: unknown) => {
    const match = /\/fonts\/(DejaVuSans(?:-Bold)?\.ttf)$/.exec(String(input));
    if (match) return new Response(readFileSync(resolve(process.cwd(), 'public/fonts', match[1])));
    throw new Error('Requête réseau inattendue pendant un test : ' + String(input));
  });
});

describe('formulaires PDF', () => {
  it('liste les champs avec leur type, leurs choix et leurs contraintes', async () => {
    const fields = await readFormFields(await makeForm());
    expect(fields.map((f) => [f.name, f.kind])).toEqual([
      ['identite.nom', 'text'], ['adresse', 'text'], ['code', 'text'], ['accord', 'checkbox'],
      ['civilite', 'radio'], ['pays', 'select'], ['fige', 'text'],
    ]);
    expect(fields.find((f) => f.name === 'adresse')?.multiline).toBe(true);
    expect(fields.find((f) => f.name === 'code')?.maxLength).toBe(5);
    expect(fields.find((f) => f.name === 'civilite')?.options).toEqual(['Madame', 'Monsieur']);
    expect(fields.find((f) => f.name === 'fige')).toMatchObject({ readOnly: true, value: 'ne pas toucher' });
  });

  it('remplit chaque type de champ et ignore ce qui ne peut pas l\'être', async () => {
    const result = await fillForm(await makeForm(), {
      'identite.nom': 'Hélène Dupré', adresse: '1 rue de la Paix\n69001 Lyon', code: '6900123',
      accord: true, civilite: 'Madame', pays: 'Suisse', fige: 'changé', inconnu: 'x', 'pays-bis': 'y',
    });
    expect(result.filled).toBe(6);
    expect(result.skipped.sort()).toEqual(['fige', 'inconnu', 'pays-bis']);
    const fields = await readFormFields(result.bytes);
    const value = (name: string) => fields.find((f) => f.name === name)?.value;
    expect(value('identite.nom')).toBe('Hélène Dupré');
    expect(value('adresse')).toBe('1 rue de la Paix\n69001 Lyon');
    expect(value('code')).toBe('69001');
    expect(value('accord')).toBe(true);
    expect(value('civilite')).toBe('Madame');
    expect(value('pays')).toBe('Suisse');
    expect(value('fige')).toBe('ne pas toucher');
  });

  it('refuse un choix absent de la liste', async () => {
    const result = await fillForm(await makeForm(), { pays: 'Italie', civilite: 'Autre' });
    expect(result.filled).toBe(0);
    expect(result.skipped.sort()).toEqual(['civilite', 'pays']);
  });

  it('accepte du texte hors de l\'alphabet latin (police Unicode embarquée)', async () => {
    const result = await fillForm(await makeForm(), { 'identite.nom': 'Ελένη Δουπρέ — Олена' });
    const fields = await readFormFields(result.bytes);
    expect(fields.find((f) => f.name === 'identite.nom')?.value).toBe('Ελένη Δουπρέ — Олена');
  });

  it('aplatit le formulaire sur demande', async () => {
    const result = await fillForm(await makeForm(), { 'identite.nom': 'A' }, { flatten: true });
    expect(await readFormFields(result.bytes)).toEqual([]);
  });

  it('exporte en XFDF et en JSON, et relit ses propres exports', async () => {
    const values = { 'identite.nom': 'A & <B>', accord: true, civilite: 'Madame' };
    const xfdf = toXfdf(values, 'formulaire.pdf');
    expect(xfdf).toContain('<field name="identite.nom"><value>A &amp; &lt;B&gt;</value></field>');
    expect(parseFormData(enc(xfdf), 'donnees.xfdf')).toEqual({ 'identite.nom': 'A & <B>', accord: 'Oui', civilite: 'Madame' });
    expect(parseFormData(enc(toJson(values)), 'donnees.json')).toEqual(values);
  });

  it('lit un XFDF à champs imbriqués', () => {
    const xfdf = `<?xml version="1.0"?><xfdf xmlns="http://ns.adobe.com/xfdf/"><fields>
      <field name="identite"><field name="nom"><value>Dupont</value></field></field>
      <field name="accord"><value>Yes</value></field></fields></xfdf>`;
    expect(parseFormData(enc(xfdf), 'x.xfdf')).toEqual({ 'identite.nom': 'Dupont', accord: 'Yes' });
  });

  it('lit un FDF d\'Acrobat : noms hiérarchiques, noms PDF, UTF-16 et Latin-1', () => {
    const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
    const fdf = '%FDF-1.2\n1 0 obj\n<< /FDF << /Fields [ '
      + '<< /T (identite) /Kids [ << /T (nom) /V <FEFF00C9006C00E8006E0065> >> ] >> '
      + '<< /T (accord) /V /Yes >> << /T (ville) /V (Saint-\xC9tienne \\(42\\)) >> '
      + '] >> >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF';
    expect(parseFormData(latin1(fdf), 'donnees.fdf')).toEqual({
      'identite.nom': 'Élène', accord: 'Yes', ville: 'Saint-Étienne (42)',
    });
  });

  it('refuse un fichier de données illisible', () => {
    expect(() => parseFormData(enc('{pas du json'), 'x.json')).toThrow(/n'a pas pu être lu/);
  });

  it('interprète les cases cochées comme Acrobat', () => {
    expect(['Yes', 'Oui', 'On', '1', 'true'].map(asChecked)).toEqual([true, true, true, true, true]);
    expect(['Off', 'non', '', 'false', '0'].map(asChecked)).toEqual([false, false, false, false, false]);
  });
});
