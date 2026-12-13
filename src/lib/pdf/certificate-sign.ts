// Signature numérique d'un PDF avec un certificat (.p12 / .pfx) ou un
// certificat de test auto-signé. Chargé à la demande : node-forge et
// @signpdf ne font pas partie du premier chargement.
//
// Le PDF est réenregistré par pdf-lib avec un gabarit de signature
// (adbe.pkcs7.detached), puis @signpdf calcule l'empreinte SHA-256 des
// octets couverts et y insère la signature PKCS#7 produite par
// CertificateSigner (ci-dessous).
import { Buffer as BufferPolyfill } from 'buffer';
import forge from 'node-forge';
import { SignPdf } from '@signpdf/signpdf';
import { Signer } from '@signpdf/utils';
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
export const TOO_MANY_PDFS_MESSAGE = 'Déposez un seul PDF à signer (et, le cas échéant, votre certificat).';
export const MISSING_CERTIFICATE_MESSAGE = 'Ajoutez votre certificat (.p12 ou .pfx).';
export const BAD_CERTIFICATE_MESSAGE = 'Mot de passe du certificat incorrect, ou fichier de certificat illisible.';
export const SIGNING_FAILED_MESSAGE = "La signature n'a pas pu être posée sur ce PDF. Essayez l'outil « Réparer PDF », puis recommencez.";

const CERTIFICATE_EXTENSIONS = new Set(['p12', 'pfx']);

const toBinary = (bytes: Uint8Array): string => NodeBuffer.from(bytes).toString('binary');

/** Clé privée, certificat qui lui correspond, et chaîne complète (certificat en tête). */
export interface Credentials {
  key: forge.pki.rsa.PrivateKey;
  cert: forge.pki.Certificate;
  chain: forge.pki.Certificate[];
}

/** Valeur d'un champ de nom : node-forge rend les octets bruts, on décode l'UTF-8 s'il y en a. */
function decodeField(raw: string): string {
  try {
    return forge.util.decodeUtf8(raw);
  } catch {
    return raw; // latin-1 ou PrintableString : gardé tel quel
  }
}

/** Nom commun (CN) du certificat, lisible. */
export function signerName(cert: forge.pki.Certificate): string {
  return decodeField((cert.subject.getField('CN')?.value as string | undefined) ?? '').trim() || 'Signataire';
}

function matchesKey(cert: forge.pki.Certificate, key: forge.pki.rsa.PrivateKey): boolean {
  const publicKey = cert.publicKey as forge.pki.rsa.PublicKey;
  return Boolean(publicKey?.n) && publicKey.n.compareTo(key.n) === 0 && publicKey.e.compareTo(key.e) === 0;
}

/** Champ laissé vide : le fichier peut avoir un mot de passe vide ou ne pas en avoir du tout. */
function parseP12(p12: Uint8Array, passphrase: string): forge.pkcs12.Pkcs12Pfx {
  const asn1 = forge.asn1.fromDer(toBinary(p12));
  try {
    return forge.pkcs12.pkcs12FromAsn1(asn1, false, passphrase);
  } catch (error) {
    if (passphrase !== '') throw error;
    return forge.pkcs12.pkcs12FromAsn1(asn1, false);
  }
}

/** Lit un .p12 / .pfx ; lève BAD_CERTIFICATE_MESSAGE s'il est illisible ou incomplet. */
export function readP12(p12: Uint8Array, passphrase: string): Credentials {
  try {
    const parsed = parseP12(p12, passphrase);
    const { certBag, pkcs8ShroudedKeyBag, keyBag } = forge.pki.oids;
    const certs = (parsed.getBags({ bagType: certBag })[certBag] ?? [])
      .map((bag) => bag.cert)
      .filter((cert): cert is forge.pki.Certificate => Boolean(cert));
    // Clé chiffrée (cas courant) ou en clair (OpenSSL -keypbe NONE).
    const keys = [
      ...(parsed.getBags({ bagType: pkcs8ShroudedKeyBag })[pkcs8ShroudedKeyBag] ?? []),
      ...(parsed.getBags({ bagType: keyBag })[keyBag] ?? []),
    ].map((bag) => bag.key as forge.pki.rsa.PrivateKey | undefined);
    for (const key of keys) {
      if (!key?.n) continue;
      // Le certificat du signataire est celui de la clé, pas forcément le premier du fichier.
      const cert = certs.find((candidate) => matchesKey(candidate, key));
      if (cert) return { key, cert, chain: [cert, ...certs.filter((other) => other !== cert)] };
    }
  } catch {
    // traité ci-dessous
  }
  throw new Error(BAD_CERTIFICATE_MESSAGE);
}

/**
 * Certificat X.509 auto-signé valable un an (clé RSA 2048 générée par
 * WebCrypto, rapide), au nom de `commonName`.
 */
export async function createSelfSignedCredentials(commonName: string): Promise<Credentials> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
  const key = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(forge.util.createBuffer(toBinary(pkcs8)))) as forge.pki.rsa.PrivateKey;

  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.setRsaPublicKey(key.n, key.e);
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
  cert.sign(key, forge.md.sha256.create());
  // Relu depuis le DER : mêmes octets que ceux qu'un vérificateur verra.
  const reread = forge.pki.certificateFromAsn1(forge.pki.certificateToAsn1(cert));
  return { key, cert: reread, chain: [reread] };
}

/** Le même certificat de test, emballé en .p12 protégé par `passphrase`. */
export async function createSelfSignedP12(commonName: string, passphrase: string): Promise<Uint8Array> {
  const { key, cert } = await createSelfSignedCredentials(commonName);
  const p12 = forge.pkcs12.toPkcs12Asn1(key, [cert], passphrase, { algorithm: 'aes256' });
  return new Uint8Array(NodeBuffer.from(forge.asn1.toDer(p12).getBytes(), 'binary'));
}

/**
 * Signataire PKCS#7 détaché, SHA-256, pour adbe.pkcs7.detached.
 *
 * node-forge réencoderait en UTF-8 un nom d'émetteur déjà encodé
 * (« DocuSÃ»r ») : l'émetteur inscrit dans la signature ne correspondrait
 * plus au certificat et les vérificateurs ne le retrouveraient pas. On lui
 * donne donc l'émetteur décodé et le numéro de série, et on joint la chaîne.
 */
class CertificateSigner extends Signer {
  constructor(private readonly credentials: Credentials) {
    super();
  }

  async sign(pdfBuffer: Buffer, signingTime?: Date): Promise<Buffer> {
    const { key, cert, chain } = this.credentials;
    const p7 = forge.pkcs7.createSignedData();
    p7.content = forge.util.createBuffer(NodeBuffer.from(pdfBuffer).toString('binary'));
    chain.forEach((certificate) => p7.addCertificate(certificate));
    const issuer = cert.issuer.attributes.map((attribute) => ({
      ...attribute,
      value: (attribute.valueTagClass as unknown as forge.asn1.Type) === forge.asn1.Type.UTF8 ? decodeField(attribute.value as string) : attribute.value,
    }));
    p7.addSigner({
      key,
      issuer,
      serialNumber: cert.serialNumber,
      digestAlgorithm: forge.pki.oids.sha256,
      // L'ordre des attributs compte pour la validation européenne (DSS).
      authenticatedAttributes: [
        { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
        { type: forge.pki.oids.signingTime, value: (signingTime ?? new Date()) as unknown as string },
        { type: forge.pki.oids.messageDigest },
      ],
    } as unknown as Parameters<typeof p7.addSigner>[0]);
    p7.sign({ detached: true });
    return NodeBuffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), 'binary') as unknown as Buffer;
  }
}

/** Place réservée à la signature, en caractères hexadécimaux : chaîne jointe + signature + marge. */
function signatureLength(chain: forge.pki.Certificate[]): number {
  const certBytes = chain.reduce((sum, cert) => sum + forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).length(), 0);
  return Math.max(8192, 2 * (certBytes + 4096));
}

/** Vrai si le document porte déjà un champ de signature ; renvoie aussi les noms de champs. */
async function existingFields(doc: PDFDocument): Promise<{ signed: boolean; names: Set<string> }> {
  const { PDFSignature } = await loadPdfLib();
  try {
    const fields = doc.getForm().getFields();
    return { signed: fields.some((field) => field instanceof PDFSignature), names: new Set(fields.map((field) => field.getName())) };
  } catch {
    return { signed: false, names: new Set() };
  }
}

/**
 * Dessine le cadre visible, droit à l'écran quelle que soit la rotation de la
 * page et dans sa zone visible (CropBox), et renvoie son rectangle [x1, y1, x2, y2]
 * en coordonnées de la page.
 */
async function drawVisibleBox(
  doc: PDFDocument, page: PDFPage, position: string,
  lines: { signer: string; date: string; reason: string },
): Promise<number[]> {
  const { rgb, degrees } = await loadPdfLib();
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

  const crop = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = angle === 90 || angle === 270;
  // Dimensions telles qu'affichées.
  const viewW = sideways ? crop.height : crop.width;
  const viewH = sideways ? crop.width : crop.height;
  // Point affiché (u, v), origine en bas à gauche de l'écran → coordonnées de la page.
  const toPage = (u: number, v: number): { x: number; y: number } => {
    switch (angle) {
      case 90: return { x: crop.x + crop.width - v, y: crop.y + u };
      case 180: return { x: crop.x + crop.width - u, y: crop.y + crop.height - v };
      case 270: return { x: crop.x + v, y: crop.y + crop.height - u };
      default: return { x: crop.x + u, y: crop.y + v };
    }
  };
  // Le contenu est tourné de `angle` à l'affichage : on dessine tourné d'autant en sens inverse.
  const rotate = degrees(angle);

  const width = Math.max(180, ...rows.map((row) => row.font.widthOfTextAtSize(row.value, row.size) + 2 * padding));
  const boxW = Math.min(width, viewW - 72);
  const boxH = rows.reduce((sum, row) => sum + row.size + lineGap, 0) - lineGap + 2 * padding;
  const { x: u, y: v } = placeBox(position, viewW, viewH, boxW, boxH, 36);

  const origin = toPage(u, v);
  page.drawRectangle({ ...origin, width: boxW, height: boxH, rotate, borderColor: rgb(0.07, 0.16, 0.27), borderWidth: 1, color: rgb(0.97, 0.98, 1) });
  let cursor = v + boxH - padding;
  for (const row of rows) {
    cursor -= row.size;
    page.drawText(row.value, { ...toPage(u + padding, cursor), rotate, size: row.size, font: row.font, color: rgb(0.07, 0.16, 0.27), maxWidth: boxW - 2 * padding });
    cursor -= lineGap;
  }
  const corners = [toPage(u, v), toPage(u + boxW, v), toPage(u, v + boxH), toPage(u + boxW, v + boxH)];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** @signpdf nomme toujours le champ « Signature1 » : on lui donne un nom libre dans le document. */
async function renameNewSignatureField(page: PDFPage, taken: Set<string>): Promise<void> {
  const { PDFArray, PDFDict, PDFName, PDFString } = await loadPdfLib();
  const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  const widget = annots?.lookupMaybe(annots.size() - 1, PDFDict);
  if (!widget) return;
  let index = 1;
  while (taken.has(`Signature${index}`)) index += 1;
  widget.set(PDFName.of('T'), PDFString.of(`Signature${index}`));
}

export const signWithCertificate: ProcessorFn = async (files, onProgress, options) => {
  const pdfFiles = files.filter((file) => isPdfFile(file));
  if (pdfFiles.length === 0) throw new Error(MISSING_PDF_MESSAGE);
  if (pdfFiles.length > 1) throw new Error(TOO_MANY_PDFS_MESSAGE);
  const [pdfFile] = pdfFiles;
  const certFile = files.find((file) => CERTIFICATE_EXTENSIONS.has(fileExtension(file.name)));
  const selfSigned = textOption(options, 'certSource', 'fichier') === 'auto';

  onProgress(10, 'Préparation du certificat…');
  let credentials: Credentials;
  if (selfSigned) {
    const name = textOption(options, 'commonName').trim();
    if (!name) throw new Error('Indiquez le nom du signataire.');
    credentials = await createSelfSignedCredentials(name);
  } else {
    if (!certFile) throw new Error(MISSING_CERTIFICATE_MESSAGE);
    credentials = readP12(new Uint8Array(await certFile.arrayBuffer()), textOption(options, 'password'));
  }
  const signer = signerName(credentials.cert);

  onProgress(35, 'Préparation du PDF…');
  const doc = await loadPdfDoc(pdfFile);
  const fields = await existingFields(doc);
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
    signatureLength: signatureLength(credentials.chain),
    appName: 'DocuSûr',
  });
  await renameNewSignatureField(page, fields.names);
  const unsigned = NodeBuffer.from(await doc.save({ useObjectStreams: false }));

  onProgress(70, 'Signature…');
  let signed: Uint8Array;
  try {
    signed = await new SignPdf().sign(unsigned, new CertificateSigner(credentials), signingTime);
  } catch {
    // Le certificat a déjà été lu (ou créé) et la place réservée suit sa taille : l'échec vient du PDF.
    throw new Error(SIGNING_FAILED_MESSAGE);
  }
  onProgress(100, 'Terminé');

  const notes = [`Signé par ${signer}.`];
  if (selfSigned) {
    notes.push("Certificat de test auto-signé : Acrobat affichera « identité inconnue » et cette signature n'a pas de valeur juridique.");
  }
  if (fields.signed) notes.push('Les signatures déjà présentes dans ce PDF ne sont plus valides.');
  return {
    files: [{ blob: pdfBlob(new Uint8Array(signed)), filename: outputName(pdfFile, 'signé') }],
    message: notes.join(' '),
  };
};
