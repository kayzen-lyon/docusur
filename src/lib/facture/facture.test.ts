import { beforeEach, describe, expect, it } from 'vitest';
import { calculerTotaux, dateIso, euros, lireNombre, prixLisible, totalLigne } from './calculs';
import { avertir, controler, ibanValide, sirenValide, tvaValide } from './controle';
import { CLE_EMETTEUR, lireEmetteur, retenirEmetteur } from './emetteur';
import { identite, mentions, MENTION_FRANCHISE } from './mentions';
import { ligne, saisie } from './exemple';
import { EMETTEUR_VIDE } from './types';

describe('calculs', () => {
  it('lit les nombres à la française et refuse le reste', () => {
    expect(lireNombre('1 234,50', 2)).toBe(123_450);
    expect(lireNombre('1\u202f234.5 €', 2)).toBe(123_450);
    expect(lireNombre('-10', 2)).toBe(-1000);
    expect(lireNombre('\u221210', 2)).toBe(-1000);
    for (const faux of ['', 'abc', '1,234', '1.2.3', '1e5', '99999999999']) expect(lireNombre(faux, 2), faux).toBeNull();
  });

  it("arrondit au centime sans erreur de nombre à virgule", () => {
    expect(totalLigne(ligne({ quantite: '1', prix: '1,01' }))).toBe(101);
    expect(totalLigne(ligne({ quantite: '1,5', prix: '0,01' }))).toBe(2);
    expect(totalLigne(ligne({ quantite: '-1,5', prix: '0,01' }))).toBe(-2);
    expect(totalLigne(ligne({ quantite: '3', prix: '0,10' }))).toBe(30);
  });

  it('accepte un prix unitaire au dix-millième', () => {
    expect(totalLigne(ligne({ quantite: '1000', prix: '0,085' }))).toBe(8500);
    expect(prixLisible('0,085')).toBe('0,085\u00a0€');
    expect(prixLisible('64')).toBe('64,00\u00a0€');
  });

  it('calcule la TVA par taux, sur la somme des lignes', () => {
    const lignes = [ligne({ prix: '0,33' }), ligne({ prix: '0,33' }), ligne({ prix: '0,33' }), ligne({ prix: '100', taux: '5.5' })];
    expect(calculerTotaux(lignes, 'tva')).toEqual({
      ht: 10_099, ttc: 10_669,
      tva: [{ taux: '20', base: 99, montant: 20 }, { taux: '5.5', base: 10_000, montant: 550 }],
    });
    expect(calculerTotaux(lignes, 'franchise')).toEqual({ ht: 10_099, tva: [], ttc: 10_099 });
  });

  it('écrit les montants avec des espaces insécables simples', () => {
    expect(euros(123_450)).toBe('1\u00a0234,50\u00a0€');
  });

  it('passe les fins de mois', () => {
    expect(dateIso(30, new Date(2026, 11, 29))).toBe('2027-01-28');
  });
});

describe('contrôles', () => {
  it('reconnaît SIREN, SIRET, TVA et IBAN', () => {
    expect(sirenValide('732 829 320')).toBe(true);
    expect(sirenValide('73282932000074')).toBe(true);
    for (const faux of ['732829321', '000000000', '123', '']) expect(sirenValide(faux), faux).toBe(false);
    expect(tvaValide('FR44 732829320')).toBe(true);
    expect(tvaValide('DE123456789')).toBe(true);
    for (const faux of ['12345', 'FR123', 'FR99111111111', 'FR45732829320']) expect(tvaValide(faux), faux).toBe(false);
    expect(ibanValide('FR76 3000 6000 0112 3456 7890 189')).toBe(true);
    expect(ibanValide('FR76 3000 6000 0112 3456 7890 188')).toBe(false);
  });

  it('accepte une saisie complète, facture ou devis', () => {
    expect(controler(saisie())).toEqual({});
    expect(controler(saisie({ nature: 'devis', dateOperation: '' }))).toEqual({});
  });

  it('signale chaque champ obligatoire absent', () => {
    const vide = saisie({ numero: '', dateOperation: '', echeance: '2026-01-01', lignes: [ligne({ designation: '', quantite: 'x', prix: '' })],
      emetteur: EMETTEUR_VIDE, client: { ...saisie().client, nom: '', adresse: '' } });
    expect(Object.keys(controler(vide))).toEqual(['numero', 'echeance', 'dateOperation', 'emetteur.nom', 'emetteur.adresse',
      'emetteur.siren', 'client.nom', 'client.adresse', 'lignes.0.designation', 'lignes.0.quantite', 'lignes.0.prix']);
  });

  it("exige le numéro de TVA du vendeur au-dessus de 150 € hors taxes", () => {
    const sansTva = { ...saisie().emetteur, tva: '' };
    expect(controler(saisie({ emetteur: sansTva, lignes: [ligne({ prix: '150' })] }))).toEqual({});
    expect(controler(saisie({ emetteur: sansTva, lignes: [ligne({ prix: '150,01' })] }))).toHaveProperty(['emetteur.tva']);
    expect(controler(saisie({ emetteur: sansTva, regime: 'franchise', lignes: [ligne({ prix: '900' })] }))).toEqual({});
  });

  it('refuse une remise supérieure au montant facturé à son taux', () => {
    const remise = (taux: string) => saisie({ motifExoneration: 'art. 261 du CGI', lignes: [ligne(), ligne({ prix: '50', taux: '5.5' }), ligne({ prix: '-60', taux })] });
    expect(controler(remise('5.5')).lignes).toMatch(/5,5/);
    expect(controler(remise('20'))).toEqual({});
  });

  it('exige un motif pour une ligne à 0 %, et l’imprime', () => {
    const lignes = [ligne(), ligne({ taux: '0' })];
    expect(controler(saisie({ lignes }))).toHaveProperty('motifExoneration');
    const complete = saisie({ lignes, motifExoneration: 'Exonération, art. 261 du CGI' });
    expect(controler(complete)).toEqual({});
    expect(mentions(complete)).toContain('Exonération, art. 261 du CGI');
  });

  it("n'exige pas le numéro de TVA du client sur un devis en autoliquidation", () => {
    expect(controler(saisie({ nature: 'devis', regime: 'autoliquidation' }))).toEqual({});
    expect(controler(saisie({ regime: 'autoliquidation' }))).toHaveProperty(['client.tva']);
  });

  it('refuse un montant qui déborderait du PDF', () => {
    expect(controler(saisie({ lignes: [ligne({ quantite: '100000', prix: '100000' })] }))).toHaveProperty(['lignes.0.prix']);
  });

  it("refuse un total négatif et l'autoliquidation d'un particulier", () => {
    expect(controler(saisie({ lignes: [ligne({ prix: '-5' })] })).lignes).toMatch(/avoir/);
    expect(controler(saisie({ regime: 'autoliquidation', client: { ...saisie().client, type: 'particulier' } })).regime).toBeTruthy();
  });

  it('avertit sans bloquer', () => {
    const avis = avertir(saisie({ echeance: '2027-06-01', client: { ...saisie().client, siren: '' } })).join(' ');
    expect(avis).toMatch(/SIREN/);
    expect(avis).toMatch(/60 jours/);
    expect(avertir(saisie({ nature: 'devis' }))).toEqual([]);
  });
});

describe('mentions', () => {
  it("n'imprime l'indemnité de 40 € que pour un client professionnel", () => {
    expect(mentions(saisie()).join()).toContain('40 €');
    expect(mentions(saisie({ client: { ...saisie().client, type: 'particulier' } })).join()).not.toContain('40 €');
  });

  it('adapte la mention de TVA au régime', () => {
    expect(mentions(saisie({ regime: 'franchise' }))[0]).toBe(MENTION_FRANCHISE);
    expect(mentions(saisie({ regime: 'autoliquidation' }))[0]).toBe('Autoliquidation');
    expect(mentions(saisie({ tvaDebits: true })).join()).toContain('débits');
  });

  it('indique si le devis est gratuit ou payant, sans mention de retard', () => {
    const texte = mentions(saisie({ nature: 'devis' })).join();
    expect(texte).toContain('Devis gratuit');
    expect(texte).not.toContain('Pénalités');
    expect(mentions(saisie({ nature: 'devis', prixDevis: '50 € TTC' })).join()).toContain('Devis payant : 50 € TTC');
  });

  it("écrit l'identité légale selon le statut", () => {
    expect(identite(saisie())).toBe('Camille Élan EI · SIREN 732829320 · TVA FR44732829320');
    expect(identite(saisie({ emetteur: { ...saisie().emetteur, nom: 'Camille Élan EI' } }))).toContain('Camille Élan EI ·');
    expect(identite(saisie({ emetteur: { ...saisie().emetteur, statut: 'societe', forme: 'SAS au capital de 1 000 €', immatriculationEnCours: true } })))
      .toContain("SAS au capital de 1 000 € · SIRET en cours d'attribution");
  });
});

describe('coordonnées retenues', () => {
  beforeEach(() => window.localStorage.clear());

  it('enregistre, relit et efface', () => {
    expect(lireEmetteur()).toBeNull();
    retenirEmetteur(saisie().emetteur);
    expect(lireEmetteur()).toEqual(saisie().emetteur);
    retenirEmetteur(null);
    expect(window.localStorage.getItem(CLE_EMETTEUR)).toBeNull();
  });

  it('écarte un contenu abîmé', () => {
    window.localStorage.setItem(CLE_EMETTEUR, '{oups');
    expect(lireEmetteur()).toBeNull();
    window.localStorage.setItem(CLE_EMETTEUR, '{"nom":12,"adresse":"Lyon","statut":"x","intrus":"y"}');
    expect(lireEmetteur()).toEqual({ ...EMETTEUR_VIDE, adresse: 'Lyon' });
  });
});
