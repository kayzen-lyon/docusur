import { lireAdresse } from './adresse';
import { calculerTotaux, DECIMALES_PRIX, lireNombre, totalLigne, type Totaux } from './calculs';
import { MENTION_FRANCHISE, mentionsFacturX, nomEmetteur } from './mentions';
import type { Ligne, Saisie } from './types';
import { bloc, valeur, type Noeud } from './xml';

// Données d'une facture électronique Factur-X, profil EN 16931 (syntaxe CII),
// avec les compléments français de la norme XP Z12-012. Les codes « BT-n »
// sont les numéros de champ de la norme.
//
// Validé avec les schémas et règles publiés par le FNFE-MPE :
// https://github.com/fnfempe/France_RFE

export const PROFIL = 'urn:cen.eu:en16931:2017';
/** Annuaire français : l'adresse électronique d'une entreprise commence par son SIREN. */
const ANNUAIRE = '0225';

const ESPACES = [
  'xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"',
  'xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"',
  'xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"',
].join(' ');

/** Cadre de facturation (BT-23) : dépôt d'une facture de biens, de services ou mixte. */
const CADRES = { biens: 'B1', services: 'S1', mixte: 'M1' };

/** Codes d'unité (recommandation 20 de l'ONU). Une unité inconnue devient « pièce », et son nom est noté. */
const UNITES: [RegExp, string][] = [
  [/^(h|heures?)$/i, 'HUR'], [/^(j|jours?|journées?)$/i, 'DAY'], [/^semaines?$/i, 'WEE'], [/^mois$/i, 'MON'], [/^(an|ans|années?)$/i, 'ANN'],
  [/^(m|mètres?)$/i, 'MTR'], [/^(m²|m2)$/i, 'MTK'], [/^(m³|m3)$/i, 'MTQ'], [/^km$/i, 'KMT'],
  [/^(g|grammes?)$/i, 'GRM'], [/^(kg|kilos?)$/i, 'KGM'], [/^(t|tonnes?)$/i, 'TNE'], [/^(l|litres?)$/i, 'LTR'], [/^kwh$/i, 'KWH'],
  [/^(|u|unités?|pièces?|pces?|pcs)$/i, 'C62'],
];

const chiffres = (texte: string) => texte.replace(/\s/g, '');
const sirenDe = (texte: string) => chiffres(texte).slice(0, 9);
const numeroTva = (texte: string) => chiffres(texte).toUpperCase();

/** Entier de 10^-decimales → « -1234.5 », sans zéros inutiles au-delà de `minimum` décimales. */
export function decimal(entier: number, decimales: number, minimum = 2): string {
  const absolu = String(Math.abs(entier)).padStart(decimales + 1, '0');
  const fraction = absolu.slice(absolu.length - decimales).replace(/0+$/, '').padEnd(minimum, '0');
  return `${entier < 0 ? '-' : ''}${absolu.slice(0, absolu.length - decimales)}${fraction && `.${fraction}`}`;
}
const montant = (centimes: number) => decimal(centimes, 2);

const date = (nom: string, iso: string) =>
  bloc(nom, valeur('udt:DateTimeString', iso.replace(/-/g, ''), { format: '102' }));

interface CategorieTva { code: 'S' | 'E' | 'AE'; taux: string; motif: string; codeMotif: string }

/** Catégorie de TVA d'une ligne ou d'un sous-total, avec le motif s'il n'y a pas de TVA. */
function categorie(saisie: Saisie, taux: string): CategorieTva {
  if (saisie.regime === 'franchise') return { code: 'E', taux: '0', motif: MENTION_FRANCHISE, codeMotif: 'VATEX-FR-FRANCHISE' };
  if (saisie.regime === 'autoliquidation') return { code: 'AE', taux: '0', motif: 'Autoliquidation', codeMotif: 'VATEX-EU-AE' };
  if (saisie.regime === 'exoneration' || Number(taux) === 0) return { code: 'E', taux: '0', motif: saisie.motifExoneration, codeMotif: '' };
  return { code: 'S', taux, motif: '', codeMotif: '' };
}

function ligneXml(saisie: Saisie, ligne: Ligne, index: number): string {
  const quantite = lireNombre(ligne.quantite, 3) ?? 0;
  const prix = lireNombre(ligne.prix, DECIMALES_PRIX) ?? 0;
  // La norme interdit un prix négatif : une remise devient une quantité négative.
  const signe = prix < 0 ? -1 : 1;
  const [, unite] = UNITES.find(([motif]) => motif.test(ligne.unite.trim())) ?? [];
  const { code, taux } = categorie(saisie, ligne.taux);
  const [nom, ...details] = ligne.designation.trim().split('\n');
  return bloc('ram:IncludedSupplyChainTradeLineItem',
    bloc('ram:AssociatedDocumentLineDocument', valeur('ram:LineID', String(index + 1)),
      bloc('ram:IncludedNote', valeur('ram:Content', unite ? '' : `Unité : ${ligne.unite.trim()}`))),
    bloc('ram:SpecifiedTradeProduct', valeur('ram:Name', nom), valeur('ram:Description', details.join('\n'))),
    bloc('ram:SpecifiedLineTradeAgreement', bloc('ram:NetPriceProductTradePrice', valeur('ram:ChargeAmount', decimal(prix * signe, DECIMALES_PRIX)))),
    bloc('ram:SpecifiedLineTradeDelivery', valeur('ram:BilledQuantity', decimal(quantite * signe, 3, 0), { unitCode: unite ?? 'C62' })),
    bloc('ram:SpecifiedLineTradeSettlement',
      bloc('ram:ApplicableTradeTax', valeur('ram:TypeCode', 'VAT'), valeur('ram:CategoryCode', code), valeur('ram:RateApplicablePercent', taux)),
      bloc('ram:SpecifiedTradeSettlementLineMonetarySummation', valeur('ram:LineTotalAmount', montant(totalLigne(ligne) ?? 0)))));
}

function adresseXml(texte: string): string {
  const adresse = lireAdresse(texte);
  if (!adresse) throw new Error("L'adresse doit finir par le code postal et la ville.");
  const [une, deux = '', trois = ''] = adresse.voie;
  return bloc('ram:PostalTradeAddress', valeur('ram:PostcodeCode', adresse.codePostal), valeur('ram:LineOne', une), valeur('ram:LineTwo', deux),
    valeur('ram:LineThree', trois), valeur('ram:CityName', adresse.ville), valeur('ram:CountryID', 'FR'));
}

interface Partie { nom: string; forme?: string; siren: string; adresse: string; electronique: string; contact?: Noeud; fiscal: Noeud }

function partieXml(balise: string, { nom, forme = '', siren, adresse, electronique, contact, fiscal }: Partie): string {
  const numero = chiffres(siren);
  return bloc(balise,
    valeur('ram:GlobalID', numero.length === 14 ? numero : '', { schemeID: '0009' }),
    valeur('ram:Name', nom), valeur('ram:Description', forme),
    bloc('ram:SpecifiedLegalOrganization', valeur('ram:ID', sirenDe(siren), { schemeID: '0002' })),
    contact, adresseXml(adresse),
    bloc('ram:URIUniversalCommunication', valeur('ram:URIID', electronique, { schemeID: ANNUAIRE })), fiscal);
}

const immatriculation = (identifiant: string, schemeID: string) =>
  bloc('ram:SpecifiedTaxRegistration', valeur('ram:ID', identifiant, { schemeID }));

function vendeurXml(saisie: Saisie): string {
  const { emetteur } = saisie;
  return partieXml('ram:SellerTradeParty', {
    nom: nomEmetteur(saisie), forme: emetteur.statut === 'societe' ? emetteur.forme : 'Entrepreneur individuel',
    siren: emetteur.siren, adresse: emetteur.adresse, electronique: sirenDe(emetteur.siren),
    contact: (emetteur.telephone.trim() || emetteur.email.trim()) && bloc('ram:DefinedTradeContact', valeur('ram:PersonName', emetteur.nom),
      bloc('ram:TelephoneUniversalCommunication', valeur('ram:CompleteNumber', emetteur.telephone)),
      bloc('ram:EmailURIUniversalCommunication', valeur('ram:URIID', emetteur.email))),
    // Sans numéro de TVA (franchise), la norme demande un identifiant fiscal local : le SIREN (BT-32).
    fiscal: emetteur.tva.trim() ? immatriculation(numeroTva(emetteur.tva), 'VA') : immatriculation(sirenDe(emetteur.siren), 'FC'),
  });
}

function accordXml(saisie: Saisie): string {
  const { client } = saisie;
  return bloc('ram:ApplicableHeaderTradeAgreement', vendeurXml(saisie),
    partieXml('ram:BuyerTradeParty', {
      nom: client.nom, siren: client.siren, adresse: client.adresse,
      electronique: chiffres(client.electronique) || sirenDe(client.siren),
      fiscal: client.tva.trim() && immatriculation(numeroTva(client.tva), 'VA'),
    }),
    bloc('ram:BuyerOrderReferencedDocument', valeur('ram:IssuerAssignedID', saisie.bonCommande)));
}

function livraisonXml(saisie: Saisie): string {
  const { client, dateOperation } = saisie;
  return bloc('ram:ApplicableHeaderTradeDelivery',
    client.livraison.trim() && bloc('ram:ShipToTradeParty', valeur('ram:Name', client.nom), adresseXml(client.livraison)),
    bloc('ram:ActualDeliverySupplyChainEvent', date('ram:OccurrenceDateTime', dateOperation)));
}

/** Sous-totaux de TVA. Hors TVA, la norme en attend un seul, à zéro, avec le motif. */
function tvaXml(saisie: Saisie, { ht, tva }: Totaux): string[] {
  const sousTotaux = tva.length ? tva : [{ taux: '0', base: ht, montant: 0 }];
  // TVA exigible à la facture (débits) ou à l'encaissement (services sans option).
  const exigibilite = saisie.tvaDebits ? '5' : saisie.operation === 'services' ? '72' : '';
  return sousTotaux.map((sousTotal) => {
    const { code, taux, motif, codeMotif } = categorie(saisie, sousTotal.taux);
    return bloc('ram:ApplicableTradeTax', valeur('ram:CalculatedAmount', montant(sousTotal.montant)), valeur('ram:TypeCode', 'VAT'),
      valeur('ram:ExemptionReason', motif), valeur('ram:BasisAmount', montant(sousTotal.base)), valeur('ram:CategoryCode', code),
      valeur('ram:ExemptionReasonCode', codeMotif), valeur('ram:DueDateTypeCode', code === 'S' ? exigibilite : ''), valeur('ram:RateApplicablePercent', taux));
  });
}

function reglementXml(saisie: Saisie): string {
  const totaux = calculerTotaux(saisie.lignes, saisie.regime);
  const { ht, ttc } = totaux;
  const iban = chiffres(saisie.emetteur.iban).toUpperCase();
  const virement = iban && (!saisie.paiement.trim() || /virement/i.test(saisie.paiement));
  return bloc('ram:ApplicableHeaderTradeSettlement',
    valeur('ram:InvoiceCurrencyCode', 'EUR'),
    // 30 : virement, avec son IBAN. Tout autre moyen de paiement reste décrit en clair.
    virement && bloc('ram:SpecifiedTradeSettlementPaymentMeans', valeur('ram:TypeCode', '30'),
      bloc('ram:PayeePartyCreditorFinancialAccount', valeur('ram:IBANID', iban))),
    tvaXml(saisie, totaux),
    bloc('ram:SpecifiedTradePaymentTerms', valeur('ram:Description', saisie.paiement), date('ram:DueDateDateTime', saisie.echeance)),
    bloc('ram:SpecifiedTradeSettlementHeaderMonetarySummation', valeur('ram:LineTotalAmount', montant(ht)), valeur('ram:TaxBasisTotalAmount', montant(ht)),
      valeur('ram:TaxTotalAmount', montant(ttc - ht), { currencyID: 'EUR' }), valeur('ram:GrandTotalAmount', montant(ttc)), valeur('ram:DuePayableAmount', montant(ttc))));
}

/** Fichier `factur-x.xml` d'une saisie déjà contrôlée. */
export function creerXml(saisie: Saisie): string {
  const notes = mentionsFacturX(saisie).map(({ code, texte }) =>
    bloc('ram:IncludedNote', valeur('ram:Content', texte), valeur('ram:SubjectCode', code)));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rsm:CrossIndustryInvoice ${ESPACES}>${
    bloc('rsm:ExchangedDocumentContext',
      bloc('ram:BusinessProcessSpecifiedDocumentContextParameter', valeur('ram:ID', CADRES[saisie.operation])),
      bloc('ram:GuidelineSpecifiedDocumentContextParameter', valeur('ram:ID', PROFIL)))
  }${
    bloc('rsm:ExchangedDocument', valeur('ram:ID', saisie.numero), valeur('ram:TypeCode', '380'), date('ram:IssueDateTime', saisie.date), notes)
  }${
    bloc('rsm:SupplyChainTradeTransaction', saisie.lignes.map((ligne, index) => ligneXml(saisie, ligne, index)),
      accordXml(saisie), livraisonXml(saisie), reglementXml(saisie))
  }</rsm:CrossIndustryInvoice>`;
}
