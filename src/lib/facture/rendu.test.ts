import { readFile, writeFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ligne, saisie } from './exemple';
import { creerPdf, nomDuFichier } from './rendu';
import type { Saisie } from './types';

/** Texte de chaque page du PDF fabriqué, espaces normalisées. */
async function pages(document: Saisie, nom?: string) {
  const octets = await creerPdf(document);
  if (nom && process.env.APERCU_FACTURE) await writeFile(`${process.env.APERCU_FACTURE}/${nom}.pdf`, octets);
  const pdf = await pdfjs.getDocument({ data: octets.slice() }).promise;
  const textes: string[] = [];
  for (let numero = 1; numero <= pdf.numPages; numero++) {
    const { items } = await (await pdf.getPage(numero)).getTextContent();
    textes.push(items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' '));
  }
  return textes;
}

const servirPolices = () => vi.stubGlobal('fetch', vi.fn(async (adresse: string) => new Response(await readFile(`public${adresse}`))));

afterEach(() => vi.unstubAllGlobals());

describe('PDF de facture et de devis', () => {
  it('imprime les informations obligatoires, sans charger de police', async () => {
    const reseau = vi.fn();
    vi.stubGlobal('fetch', reseau);
    const [page, ...suite] = await pages(saisie({
      bonCommande: 'BC-7', notes: 'Merci de votre confiance.',
      emetteur: { ...saisie().emetteur, iban: 'FR7630006000011234567890189', email: 'contact@exemple.fr' },
      client: { ...saisie().client, livraison: '3 quai Perrache\n69002 Lyon' },
      lignes: [ligne({ quantite: '12,5', unite: 'h', prix: '64' }), ligne({ designation: 'Livre « Œuvre »', prix: '30', taux: '5.5' })],
    }), 'facture');
    expect(suite).toEqual([]);
    for (const texte of ['Facture F-2026-001', '29/12/2026', '28/01/2027', '20/12/2026', 'BC-7', 'Camille Élan EI', '732829320',
      'FR44732829320', 'Société Noël', '3 quai Perrache', '12,5 h', '830,00 €', '160,00 €', '1,65 €', '991,65 €',
      'IBAN : FR76 3000', 'Escompte pour paiement anticipé : néant', '40 €', 'Page 1 / 1']) expect(page).toContain(texte);
    expect(page).not.toContain('Bon pour accord');
    expect(reseau.mock.calls.filter(([adresse]) => String(adresse).startsWith('/fonts'))).toEqual([]);
  });

  it('prévoit la signature du client sur un devis', async () => {
    const [page] = await pages(saisie({ nature: 'devis', numero: 'D-1', regime: 'franchise', lieu: 'Sur place' }), 'devis');
    for (const texte of ['Devis D-1', 'Valable jusqu', 'Bon pour accord', 'Devis gratuit', 'art. 293 B', 'Total à payer', 'Sur place']) {
      expect(page).toContain(texte);
    }
    expect(page).not.toContain('Total TTC');
  });

  it("répartit une longue facture sur plusieurs pages en répétant l'en-tête du tableau", async () => {
    const lignes = Array.from({ length: 60 }, (_, index) => ligne({ designation: `Prestation numéro ${index + 1}` }));
    const textes = await pages(saisie({ lignes }), 'longue');
    expect(textes.length).toBeGreaterThan(1);
    expect(textes[1]).toContain('Désignation');
    const tout = textes.join(' ');
    for (const { designation } of lignes) expect(tout).toContain(designation);
    expect(textes.at(-1)).toContain(`Page ${textes.length} / ${textes.length}`);
  });

  it('prend la police de secours pour les alphabets étendus', async () => {
    servirPolices();
    const [page] = await pages(saisie({ client: { ...saisie().client, nom: 'Łukasz Ștefan Ελλάδα' } }), 'etendu');
    expect(page).toContain('Łukasz Ștefan Ελλάδα');
  });

  it("explique qu'un caractère ne peut pas être imprimé", async () => {
    servirPolices();
    await expect(creerPdf(saisie({ notes: '東京' }))).rejects.toThrow(/ne peuvent pas être imprimés/);
  });

  it('nomme le fichier sans caractère interdit', () => {
    expect(nomDuFichier(saisie({ numero: '2026:12' }))).toBe('Facture_2026_12.pdf');
    expect(nomDuFichier(saisie({ nature: 'devis', numero: '2026/12' }))).toBe('Devis_2026_12.pdf');
  });
});
