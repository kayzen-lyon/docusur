import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lireAdresse } from './adresse';
import { controler } from './controle';
import { ligne, saisie } from './exemple';
import { creerXml, decimal } from './facturx';
import { creerPdf } from './rendu';
import type { Saisie } from './types';

const base = saisie({ facturX: true });
const LOGO_TRANSPARENT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR4nGMQiTrRgIwZSBcAAJWhG2G6uXMYAAAAAElFTkSuQmCC';
const factureX = (champs: Partial<Saisie> = {}): Saisie => ({ ...base, ...champs });

// Un cas par règle de la norme. APERCU_FACTURE=<dossier> écrit leurs PDF, à
// passer aux contrôleurs officiels (schémas du FNFE-MPE, veraPDF).
const CAS: Record<string, Saisie> = {
  simple: factureX(),
  complete: factureX({
    bonCommande: 'BC-7', notes: 'Merci & à bientôt <3', tvaDebits: true, operation: 'mixte', paiement: 'Virement\nà 30 jours',
    emetteur: { ...base.emetteur, statut: 'societe', nom: 'Atelier Élan', forme: 'SAS au capital de 1 000 €', siren: '73282932000074', iban: 'FR76 3000 6000 0112 3456 7890 189',
      email: 'contact@exemple.fr', telephone: '04 00 00 00 00', assurance: 'MAAF, contrat 123, France' },
    client: { ...base.client, livraison: 'Entrepôt B\n3 quai Perrache\n69002 Lyon\nFrance', tva: 'FR44732829320', electronique: '732829320_COMPTA' },
    lignes: [ligne({ designation: 'Développement\nPages et formulaire', quantite: '12,5', unite: 'h', prix: '64,1234' }), ligne({ designation: 'Livre', prix: '30', taux: '5.5' }),
      ligne({ designation: 'Remise', prix: '-10' }), ligne({ designation: 'Pose', quantite: '2', unite: 'forfait', prix: '0,085' })],
  }),
  franchise: factureX({ regime: 'franchise', emetteur: { ...base.emetteur, tva: '' } }),
  autoliquidation: factureX({ regime: 'autoliquidation', operation: 'biens', client: { ...base.client, tva: 'FR44732829320' } }),
  exoneration: factureX({ regime: 'exoneration', motifExoneration: 'Exonération de TVA, art. 261 du CGI' }),
  tauxZero: factureX({ motifExoneration: 'Exonération de TVA, art. 261 du CGI', lignes: [ligne(), ligne({ taux: '0' }), ligne({ taux: '10' })] }),
};

CAS.logoEtAlphabets = factureX({ logo: LOGO_TRANSPARENT, client: { ...base.client, nom: 'Łukasz Ștefan Ελλάδα' } });

const lire = (document: Saisie) => new DOMParser().parseFromString(creerXml(document), 'text/xml');
const textes = (xml: Document, nom: string) => [...xml.getElementsByTagName(nom)].map((noeud) => noeud.textContent);

describe('adresse', () => {
  it('sépare la voie, le code postal et la ville', () => {
    expect(lireAdresse("1 rue de l'Église\n69001 Lyon")).toEqual({ voie: ["1 rue de l'Église"], codePostal: '69001', ville: 'Lyon' });
    expect(lireAdresse('1 rue Haute, 69001 Lyon Cedex 01, France')).toEqual({ voie: ['1 rue Haute'], codePostal: '69001', ville: 'Lyon Cedex 01' });
    expect(lireAdresse('A\nB\nC\nD\n13001 Marseille')?.voie).toEqual(['A', 'B', 'C, D']);
    for (const fausse of ['', '1 rue Haute', '69001 Lyon', '1 rue Haute\n1000 Bruxelles', '1 rue Haute\n69001 Lyon\nBelgique']) expect(lireAdresse(fausse), fausse).toBeNull();
  });
});

describe('données Factur-X', () => {
  it('écrit les nombres avec un point et sans zéros inutiles', () => {
    expect([decimal(5, 2), decimal(-1050, 2), decimal(850, 4), decimal(12_500, 3, 0), decimal(2000, 3, 0)]).toEqual(['0.05', '-10.50', '0.085', '12.5', '2']);
  });

  it.each(Object.entries(CAS))('produit un XML bien formé et des totaux justes : %s', (_, document) => {
    expect(controler(document)).toEqual({});
    const xml = lire(document);
    expect(xml.getElementsByTagName('parsererror')).toHaveLength(0);
    const somme = (nom: string, parent: string) => [...xml.getElementsByTagName(parent)]
      .flatMap((noeud) => [...noeud.getElementsByTagName(nom)]).reduce((total, noeud) => total + Math.round(Number(noeud.textContent) * 100), 0);
    const entete = 'ram:SpecifiedTradeSettlementHeaderMonetarySummation';
    expect(somme('ram:LineTotalAmount', 'ram:SpecifiedTradeSettlementLineMonetarySummation')).toBe(somme('ram:LineTotalAmount', entete));
    expect(somme('ram:BasisAmount', 'ram:ApplicableTradeTax')).toBe(somme('ram:TaxBasisTotalAmount', entete));
    expect(somme('ram:CalculatedAmount', 'ram:ApplicableTradeTax')).toBe(somme('ram:TaxTotalAmount', entete));
    expect(somme('ram:TaxBasisTotalAmount', entete) + somme('ram:TaxTotalAmount', entete)).toBe(somme('ram:GrandTotalAmount', entete));
    expect(textes(xml, 'ram:SubjectCode')).toEqual(['AAB', 'PMD', 'PMT']);
  });

  it('échappe le texte, compte une remise en quantité négative et nomme les unités', () => {
    const xml = lire(CAS.complete);
    expect(textes(xml, 'ram:Content')).toContain('Merci & à bientôt <3');
    expect(textes(xml, 'ram:Content')).toContain('Unité : forfait');
    expect(textes(xml, 'ram:ChargeAmount')).toEqual(['64.1234', '30.00', '10.00', '0.085']);
    expect([...xml.getElementsByTagName('ram:BilledQuantity')].map((noeud) => [noeud.textContent, noeud.getAttribute('unitCode')]))
      .toEqual([['12.5', 'HUR'], ['1', 'C62'], ['-1', 'C62'], ['2', 'C62']]);
    expect(textes(xml, 'ram:URIID')).toEqual(['contact@exemple.fr', '732829320', '732829320_COMPTA']);
  });

  it('annonce un virement seulement si c’est le moyen choisi', () => {
    const emetteur = { ...base.emetteur, iban: 'FR7630006000011234567890189' };
    expect(textes(lire(factureX({ emetteur })), 'ram:IBANID')).toHaveLength(1);
    expect(textes(lire(factureX({ emetteur, paiement: 'Chèque' })), 'ram:IBANID')).toHaveLength(0);
  });

  it('justifie l’absence de TVA', () => {
    expect(textes(lire(CAS.franchise), 'ram:ExemptionReasonCode')).toEqual(['VATEX-FR-FRANCHISE']);
    expect(textes(lire(CAS.autoliquidation), 'ram:CategoryCode')).toEqual(['AE', 'AE']);
    expect(textes(lire(CAS.exoneration), 'ram:ExemptionReason')).toEqual(['Exonération de TVA, art. 261 du CGI']);
  });
});

describe('contrôles propres à Factur-X', () => {
  it('demande ce que la norme exige, dans l’ordre du formulaire', () => {
    const erreurs = controler(factureX({
      numero: 'n° 12', emetteur: { ...base.emetteur, adresse: 'Lyon', tva: '', immatriculationEnCours: true },
      client: { ...base.client, adresse: 'Lyon', siren: '', livraison: 'Lyon', electronique: 'x' },
    }));
    expect(Object.keys(erreurs)).toEqual(['numero', 'emetteur.adresse', 'emetteur.siren', 'emetteur.tva', 'client.adresse', 'client.livraison', 'client.siren', 'client.electronique']);
    expect(controler(factureX({ client: { ...base.client, type: 'particulier' } }))).toHaveProperty(['client.type']);
  });

  it('refuse un numéro de TVA étranger au SIREN et une adresse hors de France', () => {
    expect(controler(factureX({ emetteur: { ...base.emetteur, tva: 'FR83404833048' } }))).toHaveProperty(['emetteur.tva']);
    expect(controler(factureX({ client: { ...base.client, tva: 'DE123456789' } }))).toHaveProperty(['client.tva']);
    expect(controler(factureX({ client: { ...base.client, adresse: '1 rue A\n98000 Monaco' } }))).toHaveProperty(['client.adresse']);
    expect(controler(factureX({ client: { ...base.client, electronique: '732 829 320' } }))).toEqual({});
  });

  it('refuse les dates, SIRET, e-mails et textes invisibles fautifs', () => {
    expect(Object.keys(controler(factureX({ date: '12026-12-29', echeance: '12027-01-28', dateOperation: '0026-12-20' })))).toEqual(['date', 'echeance', 'dateOperation']);
    expect(controler(factureX({ client: { ...base.client, siren: '73282932012345' } }))).toHaveProperty(['client.siren']);
    expect(controler(factureX({ client: { ...base.client, siren: '35600000000048' } }))).toEqual({});
    expect(controler(factureX({ client: { ...base.client, nom: '\u0001' } }))).toHaveProperty(['client.nom']);
    expect(controler(factureX({ emetteur: { ...base.emetteur, email: 'abc' } }))).toHaveProperty(['emetteur.email']);
  });

  it('ne change rien aux devis ni aux factures simples', () => {
    const client = { ...base.client, siren: '', adresse: 'Lyon' };
    expect(controler(factureX({ nature: 'devis', client }))).toEqual({});
    expect(controler(saisie({ client }))).toEqual({});
  });
});

describe('PDF Factur-X', () => {
  beforeEach(() => void vi.stubGlobal('fetch', vi.fn(async (adresse: string) => new Response(await readFile(`public${adresse}`)))));
  afterEach(() => vi.unstubAllGlobals());

  it.each(Object.entries(CAS))('joint les données à un PDF/A-3 : %s', async (nom, document) => {
    const octets = await creerPdf(document);
    if (process.env.APERCU_FACTURE) {
      await mkdir(process.env.APERCU_FACTURE, { recursive: true });
      await writeFile(`${process.env.APERCU_FACTURE}/facturx-${nom}.pdf`, octets);
    }
    const pdf = await pdfjs.getDocument({ data: octets.slice() }).promise;
    const jointes = await pdf.getAttachments() as Record<string, { filename: string; content: Uint8Array }>;
    expect(Object.values(jointes).map(({ filename }) => filename)).toEqual(['factur-x.xml']);
    const { content } = Object.values(jointes)[0];
    expect(new TextDecoder().decode(content)).toBe(creerXml(document));
    expect((await PDFDocument.load(octets)).catalog.has(PDFName.of('AF'))).toBe(true);
    const brut = new TextDecoder('latin1').decode(octets);
    expect(brut).toContain('<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>');
    expect(brut).toMatch(/pdfaid:part(>|=")3/);
  });

  it('ne joint rien à une facture simple ni à un devis', async () => {
    for (const document of [saisie(), factureX({ nature: 'devis' })]) {
      expect((await PDFDocument.load(await creerPdf(document))).catalog.has(PDFName.of('AF'))).toBe(false);
    }
  });
});
