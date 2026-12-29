import { safeFileName } from '@/lib/pdf/shared';
import { DocumentFacture, PiedDePage } from './document';
import { creerXml } from './facturx';
import { MARGES } from './marges';
import type { Saisie } from './types';

type Moteur = typeof import('takumi-pdf');
type Polices = NonNullable<Parameters<Moteur['render']>[1]>['fonts'];

const POLICE_ABSENTE = /^No font the text can use draws (.+?)\. Check/s;

async function lireOctets(adresse: string): Promise<ArrayBuffer> {
  const reponse = await fetch(adresse);
  if (!reponse.ok) throw new Error('La police nécessaire à certains caractères n’a pas pu être chargée. Vérifiez votre connexion.');
  return reponse.arrayBuffer();
}

/** DejaVu Sans, déjà servie par le site, couvre les lettres absentes de la police intégrée (ł, ș, grec…). */
async function policesDeSecours(): Promise<Polices> {
  const [normale, grasse] = await Promise.all([lireOctets('/fonts/DejaVuSans.ttf'), lireOctets('/fonts/DejaVuSans-Bold.ttf')]);
  return [
    { name: 'DejaVu Sans', data: normale, weight: 400 },
    { name: 'DejaVu Sans', data: grasse, weight: 700 },
  ];
}

const EXTENSION_FACTURX = {
  name: 'Factur-X PDFA Extension Schema',
  prefix: 'fx',
  namespace: 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#',
  properties: [
    { name: 'DocumentFileName', value: 'factur-x.xml', description: 'The name of the embedded XML document' },
    { name: 'DocumentType', value: 'INVOICE', description: 'The type of the hybrid document in capital letters, e.g. INVOICE or ORDER' },
    { name: 'Version', value: '1.0', description: 'The actual version of the standard applying to the embedded XML document' },
    { name: 'ConformanceLevel', value: 'EN 16931', description: 'The conformance level of the embedded XML document' },
  ],
};

/** Facture électronique : PDF d'archivage (PDF/A-3) qui contient les mêmes données en XML. */
const optionsFacturX = (saisie: Saisie) => ({
  pdfa: '3b' as const,
  attachments: [{
    name: 'factur-x.xml', data: creerXml(saisie), mimeType: 'text/xml',
    description: 'Données de la facture au format Factur-X', relationship: 'alternative' as const,
  }],
});

/** Fabrique le PDF. Le moteur (2 Mo compressés) n'est chargé qu'ici, à la demande. */
export async function creerPdf(saisie: Saisie): Promise<Uint8Array> {
  const { render } = await import('takumi-pdf');
  const titre = `${saisie.nature === 'facture' ? 'Facture' : 'Devis'} ${saisie.numero.trim()}`;
  const electronique = saisie.nature === 'facture' && saisie.facturX;
  const dessiner = (fonts?: Polices) => render(<DocumentFacture saisie={saisie} />, {
    size: 'a4',
    lang: 'fr',
    margin: MARGES,
    footer: <PiedDePage saisie={saisie} />,
    metadata: {
      title: titre, authors: [saisie.emetteur.nom.trim()], creator: 'DocuSûr', creationDate: new Date().toISOString(),
      ...(electronique && { xmp: [EXTENSION_FACTURX] }),
    },
    ...(electronique && optionsFacturX(saisie)),
    ...(fonts && { fonts }),
  });
  try {
    return await dessiner();
  } catch (premiere) {
    if (!(premiere instanceof Error) || !POLICE_ABSENTE.test(premiere.message)) throw premiere;
  }
  const fonts = await policesDeSecours();
  try {
    return await dessiner(fonts);
  } catch (seconde) {
    const absents = seconde instanceof Error ? POLICE_ABSENTE.exec(seconde.message) : null;
    if (!absents) throw seconde;
    throw new Error(`Ces caractères ne peuvent pas être imprimés, retirez-les : ${absents[1].replace(/ \(U\+[0-9A-F]+\)/g, '')}`, { cause: seconde });
  }
}

export const nomDuFichier = (saisie: Saisie) =>
  `${safeFileName(`${saisie.nature === 'facture' ? 'Facture' : 'Devis'}_${saisie.numero.trim().replace(/[\\/]/g, '_')}`)}.pdf`;
