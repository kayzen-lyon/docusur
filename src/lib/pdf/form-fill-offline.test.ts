import { beforeAll, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { fillForm, readFormFields } from './form-fill';

// Fichier à part : la police Unicode, une fois chargée, reste en cache pour la session.
beforeAll(() => {
  vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
});

async function makeForm(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  doc.getForm().createTextField('nom').addToPage(page, { x: 20, y: 100, width: 200, height: 20 });
  return doc.save();
}

it('sans police Unicode (hors ligne), remplit quand même mais refuse d\'aplatir', async () => {
  const result = await fillForm(await makeForm(), { nom: 'Ελένη' });
  expect((await readFormFields(result.bytes))[0].value).toBe('Ελένη');
  await expect(fillForm(await makeForm(), { nom: 'Ελένη' }, { flatten: true })).rejects.toThrow(/ne peut pas être aplati/);
});
