// Signature numérique d'un PDF avec un certificat (.p12 / .pfx) ou un
// certificat de test auto-signé. Chargé à la demande : node-forge et
// @signpdf ne font pas partie du premier chargement.
//
// Le PDF est réenregistré par pdf-lib avec un gabarit de signature
// (adbe.pkcs7.detached), puis @signpdf calcule l'empreinte SHA-256 des
// octets couverts et y insère la signature PKCS#7.
import { Buffer as BufferPolyfill } from 'buffer';
import forge from 'node-forge';
import { SignPdf } from '@signpdf/signpdf';
import { P12Signer } from '@signpdf/signer-p12';
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib';
import type { PDFDocument, PDFPage } from 'pdf-lib';
import type { ProcessorFn } from './types';
import {
  embedTextFonts, fileExtension, flagOption, isPdfFile, loadPdfDoc, loadPdfLib, numberOption, outputName, pdfBlob,
  placeBox, textOption, toWinAnsi,
} from './shared';

// @signpdf attend la classe Buffer de Node : on la fournit au navigateur.
const globalScope = globalThis as unknown as { Buffer?: typeof BufferPolyfill };
globalScope.Buffer ??= BufferPolyfill;
const NodeBuffer = globalScope.Buffer;

export const MISSING_PDF_MESSAGE = 'Ajoutez le PDF à signer.';
export const MISSING_CERTIFICATE_MESSAGE = 'Ajoutez votre certificat (.p12 ou .pfx).';
export const BAD_CERTIFICATE_MESSAGE = 'Mot de passe du certificat incorrect, ou fichier de certificat illisible.';
export const SIGNING_FAILED_MESSAGE = "La signature n'a pas pu être posée sur ce PDF. Essayez l'outil « Réparer PDF », puis recommencez.";

const CERTIFICATE_EXTENSIONS = new Set(['p12', 'pfx']);

const toBinary = (bytes: Uint8Array): string => NodeBuffer.from(bytes).toString('binary');

/**
 * Crée un certificat X.509 auto-signé valable un an (clé RSA 2048 générée par
 * WebCrypto) et le renvoie emballé en PKCS#12, protégé par `passphrase`.
 */
export async function createSelfSignedP12(commonName: string, passphrase: string): Promise<Uint8Array> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
  const privateKey = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(forge.util.createBuffer(toBinary(pkcs8))));
  const { n, e } = privateKey as forge.pki.rsa.PrivateKey;

  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.setRsaPublicKey(n, e);
  // Numéro de série positif (premier octet < 0x80).
  cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(15));
  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 60_000);
  cert.validity.notAfter = new Date(now.getTime() + 365 * 24 * 3600 * 1000);
  const subject = [
    { name: 'commonName', value: commonName, valueTagClass: forge.asn1.Type.UTF8 },
    { name: 'organizationName', value: 'Certificat de test DocuSûr', valueTagClass: forge.asn1.Type.UTF8 },
  ] as unknown as forge.pki.CertificateField[]; // valueTagClass : UTF8String, pour les accents.
  cert.setSubject(subject);
  cert.setIssuer(subject);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, nonRepudiation: true },
  ]);
  cert.sign(privateKey, forge.md.sha256.create());

  const p12 = forge.pkcs12.toPkcs12Asn1(privateKey, [cert], passphrase, { algorithm: 'aes256' });
  return new Uint8Array(NodeBuffer.from(forge.asn1.toDer(p12).getBytes(), 'binary'));
}

/** Nom commun (CN) du certificat du .p12 ; lève BAD_CERTIFICATE_MESSAGE si illisible. */
export function readSignerName(p12: Uint8Array, passphrase: string): string {
  let cert: forge.pki.Certificate | undefined;
  try {
    const parsed = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(toBinary(p12)), false, passphrase);
    const bags = parsed.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
    const keyBags = parsed.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
    if (keyBags.length === 0) throw new Error('clé privée absente');
    cert = bags.find((bag) => bag.cert)?.cert;
  } catch {
    throw new Error(BAD_CERTIFICATE_MESSAGE);
  }
  if (!cert) throw new Error(BAD_CERTIFICATE_MESSAGE);
  // node-forge rend les octets bruts du champ : on décode l'UTF-8 s'il y en a.
  const raw = (cert.subject.getField('CN')?.value as string | undefined) ?? '';
  let name = raw;
  try {
    name = forge.util.decodeUtf8(raw);
  } catch {
    // Nom en latin-1 ou en PrintableString : gardé tel quel.
  }
  return name.trim() || 'Signataire';
}

/** Vrai si le document porte déjà un champ de signature. */
async function hasSignatureField(doc: PDFDocument): Promise<boolean> {
  const { PDFSignature } = await loadPdfLib();
  try {
    return doc.getForm().getFields().some((field) => field instanceof PDFSignature);
  } catch {
    return false;
  }
}

/** Dessine le cadre visible et renvoie son rectangle [x1, y1, x2, y2]. */
async function drawVisibleBox(
  doc: PDFDocument, page: PDFPage, position: string,
  lines: { signer: string; date: string; reason: string },
): Promise<number[]> {
  const { rgb } = await loadPdfLib();
  const fonts = await embedTextFonts(doc);
  const text = (value: string) => (fonts.unicode ? value : toWinAnsi(value));
  const rows = [
    { value: text('Signé numériquement par'), font: fonts.regular, size: 8 },
    { value: text(lines.signer), font: fonts.bold, size: 11 },
    { value: text(lines.date), font: fonts.regular, size: 8 },
    ...(lines.reason ? [{ value: text(`Motif : ${lines.reason}`), font: fonts.regular, size: 8 }] : []),
  ];
  const padding = 8;
  const lineGap = 3;
  const width = Math.max(180, ...rows.map((row) => row.font.widthOfTextAtSize(row.value, row.size) + 2 * padding));
  const height = rows.reduce((sum, row) => sum + row.size + lineGap, 0) - lineGap + 2 * padding;
  const { width: pageW, height: pageH } = page.getSize();
  const boxW = Math.min(width, pageW - 72);
  const { x, y } = placeBox(position, pageW, pageH, boxW, height, 36);
  page.drawRectangle({ x, y, width: boxW, height, borderColor: rgb(0.07, 0.16, 0.27), borderWidth: 1, color: rgb(0.97, 0.98, 1) });
  let cursor = y + height - padding;
  for (const row of rows) {
    cursor -= row.size;
    page.drawText(row.value, { x: x + padding, y: cursor, size: row.size, font: row.font, color: rgb(0.07, 0.16, 0.27), maxWidth: boxW - 2 * padding });
    cursor -= lineGap;
  }
  return [x, y, x + boxW, y + height];
}

export const signWithCertificate: ProcessorFn = async (files, onProgress, options) => {
  const pdfFile = files.find((file) => isPdfFile(file));
  if (!pdfFile) throw new Error(MISSING_PDF_MESSAGE);
  const certFile = files.find((file) => CERTIFICATE_EXTENSIONS.has(fileExtension(file.name)));
  const selfSigned = textOption(options, 'certSource', 'fichier') === 'auto';

  onProgress(10, 'Préparation du certificat…');
  let p12: Uint8Array;
  let passphrase: string;
  let signer: string;
  if (selfSigned) {
    signer = textOption(options, 'commonName').trim();
    if (!signer) throw new Error('Indiquez le nom du signataire.');
    passphrase = forge.util.bytesToHex(forge.random.getBytesSync(16));
    p12 = await createSelfSignedP12(signer, passphrase);
  } else {
    if (!certFile) throw new Error(MISSING_CERTIFICATE_MESSAGE);
    passphrase = textOption(options, 'password');
    p12 = new Uint8Array(await certFile.arrayBuffer());
    signer = readSignerName(p12, passphrase);
  }

  onProgress(35, 'Préparation du PDF…');
  const doc = await loadPdfDoc(pdfFile);
  const alreadySigned = await hasSignatureField(doc);
  const reason = textOption(options, 'reason').trim();
  const location = textOption(options, 'location').trim();
  const contact = textOption(options, 'contact').trim();
  const signingTime = new Date();

  let page = doc.getPage(0);
  let widgetRect = [0, 0, 0, 0];
  if (flagOption(options, 'visible')) {
    const total = doc.getPageCount();
    const pageNumber = numberOption(options, 'page', 1, 1);
    if (pageNumber > total) {
      throw new Error(`La page ${pageNumber} n'existe pas : le document compte ${total} page${total > 1 ? 's' : ''}.`);
    }
    page = doc.getPage(pageNumber - 1);
    const date = `Le ${signingTime.toLocaleDateString('fr-FR')} à ${signingTime.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    widgetRect = await drawVisibleBox(doc, page, textOption(options, 'position', 'bottom-right'), { signer, date, reason });
  }

  pdflibAddPlaceholder({
    pdfDoc: doc,
    pdfPage: page,
    reason,
    contactInfo: contact,
    name: signer,
    location,
    signingTime,
    widgetRect,
    appName: 'DocuSûr',
  });
  const unsigned = NodeBuffer.from(await doc.save({ useObjectStreams: false }));

  onProgress(70, 'Signature…');
  let signed: Uint8Array;
  try {
    signed = await new SignPdf().sign(unsigned, new P12Signer(NodeBuffer.from(p12), { passphrase }), signingTime);
  } catch {
    // Le certificat a déjà été lu (ou créé) : l'échec vient du PDF.
    throw new Error(SIGNING_FAILED_MESSAGE);
  }
  onProgress(100, 'Terminé');

  const notes = [`Signé par ${signer}.`];
  if (selfSigned) {
    notes.push("Certificat de test auto-signé : Acrobat affichera « identité inconnue » et cette signature n'a pas de valeur juridique.");
  }
  if (alreadySigned) notes.push('Les signatures déjà présentes dans ce PDF ne sont plus valides.');
  return {
    files: [{ blob: pdfBlob(new Uint8Array(signed)), filename: outputName(pdfFile, 'signé') }],
    message: notes.join(' '),
  };
};
