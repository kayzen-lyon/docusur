import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { EMPTY_CSV_MESSAGE, MISSING_FILES_MESSAGE, NO_MATCH_MESSAGE, decodeCsv, mailMerge } from './mail-merge';
import { readFormFields } from './form-fill';

const noop = () => {};

async function formPdf(): Promise<File> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const form = doc.getForm();
  form.createTextField('Nom').addToPage(page, { x: 30, y: 220, width: 200, height: 20 });
  form.createTextField('Ville').addToPage(page, { x: 30, y: 180, width: 200, height: 20 });
  form.createCheckBox('Adhérent').addToPage(page, { x: 30, y: 140, width: 15, height: 15 });
  return new File([new Uint8Array(await doc.save())], 'attestation.pdf', { type: 'application/pdf' });
}

const csvFile = (text: string, encode = (t: string) => new TextEncoder().encode(t)) =>
  new File([new Uint8Array(encode(text))], 'membres.csv', { type: 'text/csv' });

async function zipEntries(blob: Blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return zip;
}

describe('publipostage', () => {
  it('produit un PDF rempli par ligne, en ZIP, avec association souple des colonnes', async () => {
    const csv = csvFile('nom;VILLE;adherent;Remarque\nDupont;Lyon;oui;x\n"Martin, Léa";Saint-Étienne;non;y\n;;;\n');
    const result = await mailMerge([csv, await formPdf()], noop, { flatten: 'non' });
    expect(result.files[0].filename).toBe('attestation_publipostage.zip');
    expect(result.message).toBe('2 document(s) depuis « membres.csv ». Colonnes associées : Nom, Ville, Adhérent. Colonnes sans champ correspondant : Remarque.');
    const zip = await zipEntries(result.files[0].blob);
    expect(Object.keys(zip.files)).toEqual(['1.pdf', '2.pdf']);
    const second = await readFormFields(await zip.file('2.pdf')!.async('uint8array'));
    expect(second.map((f) => f.value)).toEqual(['Martin, Léa', 'Saint-Étienne', false]);
  });

  it('nomme les fichiers d\'après une colonne, sans doublon ni caractère interdit', async () => {
    const csv = csvFile('Nom,Ville\nDupont/Jean,Lyon\nDupont/Jean,Paris\n');
    const result = await mailMerge([await formPdf(), csv], noop, { nameColumn: 'nom' });
    const zip = await zipEntries(result.files[0].blob);
    expect(Object.keys(zip.files)).toEqual(['Jean.pdf', 'Jean_2.pdf']);
    // Aplati par défaut : plus aucun champ.
    expect(await readFormFields(await zip.file('Jean.pdf')!.async('uint8array'))).toEqual([]);
  });

  it('assemble un seul PDF, toujours aplati', async () => {
    const csv = csvFile('Nom,Ville\nA,Lyon\nB,Paris\nC,Nice\n');
    const result = await mailMerge([await formPdf(), csv], noop, { output: 'fusion', flatten: 'non' });
    const doc = await PDFDocument.load(await result.files[0].blob.arrayBuffer());
    expect(result.files[0].filename).toBe('attestation_publipostage.pdf');
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getForm().getFields()).toEqual([]);
  });

  it('lit un CSV en Windows-1252 (Excel)', async () => {
    const latin1 = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
    expect(decodeCsv(latin1('Ville\nSaint-\xC9tienne\n'))).toBe('Ville\nSaint-Étienne\n');
    const result = await mailMerge([await formPdf(), csvFile('Ville\nSaint-\xC9tienne\n', latin1)], noop, { flatten: 'non' });
    const zip = await zipEntries(result.files[0].blob);
    expect((await readFormFields(await zip.file('1.pdf')!.async('uint8array')))[1].value).toBe('Saint-Étienne');
  });

  it('explique ce qui manque', async () => {
    await expect(mailMerge([await formPdf()], noop)).rejects.toThrow(MISSING_FILES_MESSAGE);
    await expect(mailMerge([await formPdf(), csvFile('Nom\n')], noop)).rejects.toThrow(EMPTY_CSV_MESSAGE);
    await expect(mailMerge([await formPdf(), csvFile('Prénom\nA\n')], noop)).rejects.toThrow(NO_MATCH_MESSAGE);
    await expect(mailMerge([await formPdf(), csvFile('Nom\nA\n')], noop, { nameColumn: 'Id' })).rejects.toThrow(/« Id » n'existe pas/);
  });
});
