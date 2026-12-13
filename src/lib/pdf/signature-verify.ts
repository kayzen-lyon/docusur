import forge from 'node-forge';
import type { ProcessorFn } from './types';
import { outputName } from './shared';

// Vérifie les signatures numériques d'un PDF, entièrement dans le navigateur :
// intégrité (empreinte des octets signés), signature cryptographique (clé
// publique du certificat du signataire), couverture du fichier et période de
// validité du certificat. Aucune liste d'autorités de confiance : l'identité
// du signataire est rapportée, jamais garantie.

type Asn1 = forge.asn1.Asn1;
const { asn1 } = forge;

const OID = {
  signedData: '1.2.840.113549.1.7.2',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  timestampToken: '1.2.840.113549.1.9.16.2.14',
  rsaEncryption: '1.2.840.113549.1.1.1',
  rsaPss: '1.2.840.113549.1.1.10',
  ecPublicKey: '1.2.840.10045.2.1',
  commonName: '2.5.4.3',
  organization: '2.5.4.10',
} as const;

const DIGESTS: Record<string, string> = {
  '1.3.14.3.2.26': 'SHA-1',
  '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384',
  '2.16.840.1.101.3.4.2.3': 'SHA-512',
};

// Algorithmes de signature « RSA avec empreinte » : l'empreinte est implicite.
const RSA_WITH: Record<string, string> = {
  '1.2.840.113549.1.1.5': 'SHA-1',
  '1.2.840.113549.1.1.11': 'SHA-256',
  '1.2.840.113549.1.1.12': 'SHA-384',
  '1.2.840.113549.1.1.13': 'SHA-512',
};
const ECDSA_WITH: Record<string, string> = {
  '1.2.840.10045.4.1': 'SHA-1',
  '1.2.840.10045.4.3.2': 'SHA-256',
  '1.2.840.10045.4.3.3': 'SHA-384',
  '1.2.840.10045.4.3.4': 'SHA-512',
};
const CURVES: Record<string, { name: string; size: number }> = {
  '1.2.840.10045.3.1.7': { name: 'P-256', size: 32 },
  '1.3.132.0.34': { name: 'P-384', size: 48 },
  '1.3.132.0.35': { name: 'P-521', size: 66 },
};

export type Verdict = 'valide' | 'altérée' | 'non vérifiable';

export interface SignatureReport {
  index: number;
  verdict: Verdict;
  signer: string;
  subFilter: string;
  signingTime?: Date;
  digest?: string;
  intact?: boolean;
  signatureOk?: boolean;
  coversWholeFile: boolean;
  bytesAfter: number;
  timestamp: boolean;
  selfSigned?: boolean;
  certificateValidAtSigning?: boolean;
  certificates: { subject: string; issuer: string; notBefore: Date; notAfter: Date }[];
  problem?: string;
}

export const NO_SIGNATURE_MESSAGE = 'Ce PDF ne contient aucune signature numérique.';

/** Chaîne binaire (un caractère par octet), sans décodage windows-1252. */
function binary(bytes: Uint8Array, start = 0, end = bytes.length): string {
  let out = '';
  for (let i = start; i < end; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, end)));
  }
  return out;
}

function toBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

/** CMS lu depuis /Contents, complété de zéros après la fin de la structure. */
function readCms(hex: string): Asn1 {
  // node-forge accepte { parseAllBytes } ; ses types ne connaissent que l'ancien booléen.
  const options = { parseAllBytes: false } as unknown as boolean;
  return asn1.fromDer(forge.util.hexToBytes(hex), options);
}

function der(node: Asn1): string {
  return asn1.toDer(node).getBytes();
}

function children(node: Asn1 | undefined): Asn1[] {
  return node && Array.isArray(node.value) ? (node.value as Asn1[]) : [];
}

function oidOf(node: Asn1 | undefined): string {
  return node && typeof node.value === 'string' ? asn1.derToOid(node.value) : '';
}

/** Texte d'une valeur de nom X.509 (UTF8String, BMPString ou chaîne simple). */
function nameText(node: Asn1): string {
  const raw = typeof node.value === 'string' ? node.value : '';
  if (node.type === asn1.Type.UTF8) {
    try { return forge.util.decodeUtf8(raw); } catch { return raw; }
  }
  if (node.type === asn1.Type.BMPSTRING) {
    let out = '';
    for (let i = 0; i + 1 < raw.length; i += 2) out += String.fromCharCode((raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1));
    return out;
  }
  return raw;
}

function describeName(name: Asn1): string {
  let cn = '';
  let org = '';
  for (const rdn of children(name)) {
    for (const atv of children(rdn)) {
      const [type, value] = children(atv);
      const oid = oidOf(type);
      if (oid === OID.commonName && value) cn = nameText(value);
      if (oid === OID.organization && value) org = nameText(value);
    }
  }
  if (cn && org && org !== cn) return `${cn} (${org})`;
  return cn || org || 'nom inconnu';
}

function asn1Time(node: Asn1): Date {
  const value = node.value as string;
  return node.type === asn1.Type.UTCTIME ? asn1.utcTimeToDate(value) : asn1.generalizedTimeToDate(value);
}

interface ParsedCertificate {
  der: string;
  issuerDer: string;
  subjectDer: string;
  serial: string;
  subject: string;
  issuer: string;
  notBefore: Date;
  notAfter: Date;
  spki: Asn1;
  subjectKeyId?: string;
}

function parseCertificate(cert: Asn1): ParsedCertificate {
  const tbs = children(cert)[0];
  const fields = children(tbs);
  // Le champ version, facultatif, est une balise contextuelle [0].
  const offset = fields[0]?.tagClass === asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const serial = fields[offset];
  const issuer = fields[offset + 2];
  const validity = children(fields[offset + 3]);
  const subject = fields[offset + 4];
  const spki = fields[offset + 5];
  let subjectKeyId: string | undefined;
  for (const field of fields.slice(offset + 6)) {
    if (field.tagClass !== asn1.Class.CONTEXT_SPECIFIC || field.type !== 3) continue;
    for (const extension of children(children(field)[0])) {
      const parts = children(extension);
      if (oidOf(parts[0]) !== '2.5.29.14') continue;
      const octets = parts[parts.length - 1].value as string;
      const inner = asn1.fromDer(octets);
      subjectKeyId = inner.value as string;
    }
  }
  return {
    der: der(cert),
    issuerDer: der(issuer),
    subjectDer: der(subject),
    serial: serial.value as string,
    subject: describeName(subject),
    issuer: describeName(issuer),
    notBefore: asn1Time(validity[0]),
    notAfter: asn1Time(validity[1]),
    spki,
    subjectKeyId,
  };
}

async function digest(algorithm: string, data: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest(algorithm, data as BufferSource);
  return binary(new Uint8Array(hash));
}

/** Signature ECDSA DER (r, s) → format brut r‖s attendu par WebCrypto. */
function ecdsaRaw(signature: string, size: number): Uint8Array {
  const [r, s] = children(asn1.fromDer(signature));
  const part = (node: Asn1) => {
    const bytes = toBytes(node.value as string);
    const trimmed = bytes.subarray(Math.max(0, bytes.length - size));
    const out = new Uint8Array(size);
    out.set(trimmed, size - trimmed.length);
    return out;
  };
  const out = new Uint8Array(size * 2);
  out.set(part(r), 0);
  out.set(part(s), size);
  return out;
}

async function verifySignedAttributes(
  cert: ParsedCertificate,
  signatureAlgorithm: string,
  digestAlgorithm: string,
  signedAttributes: string,
  signature: string,
): Promise<boolean | 'unsupported'> {
  const spkiDer = toBytes(der(cert.spki));
  const keyAlgorithm = oidOf(children(children(cert.spki)[0])[0]);
  const data = toBytes(signedAttributes);
  if (keyAlgorithm === OID.rsaEncryption) {
    if (signatureAlgorithm === OID.rsaPss) return 'unsupported';
    const hash = RSA_WITH[signatureAlgorithm] ?? (signatureAlgorithm === OID.rsaEncryption ? digestAlgorithm : undefined);
    if (!hash) return 'unsupported';
    const key = await crypto.subtle.importKey('spki', spkiDer as BufferSource, { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['verify']);
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, toBytes(signature) as BufferSource, data as BufferSource);
  }
  if (keyAlgorithm === OID.ecPublicKey) {
    const curve = CURVES[oidOf(children(children(cert.spki)[0])[1])];
    const hash = ECDSA_WITH[signatureAlgorithm] ?? digestAlgorithm;
    if (!curve) return 'unsupported';
    const key = await crypto.subtle.importKey('spki', spkiDer as BufferSource, { name: 'ECDSA', namedCurve: curve.name }, false, ['verify']);
    return crypto.subtle.verify({ name: 'ECDSA', hash }, key, ecdsaRaw(signature, curve.size) as BufferSource, data as BufferSource);
  }
  return 'unsupported';
}

interface Field {
  byteRange: [number, number, number, number];
  contents: string;
  subFilter: string;
  /** Le fichier a été réécrit : /Contents n'est plus à l'emplacement signé. */
  misplaced: boolean;
}

/** /Contents le plus proche d'une position : celui du même dictionnaire de signature. */
function nearestContents(text: string, at: number): string {
  const from = Math.max(0, at - 80000);
  const region = text.slice(from, at + 80000);
  let best = '';
  let distance = Infinity;
  for (const found of region.matchAll(/\/Contents\s*<([0-9a-fA-F]+)>/g)) {
    const start = from + (found.index ?? 0);
    const gap = start > at ? start - at : at - (start + found[0].length);
    if (gap < distance) { distance = gap; best = found[1]; }
  }
  return best;
}

/** Champs de signature : chaque /ByteRange avec ses /Contents et son /SubFilter. */
function findSignatures(bytes: Uint8Array): Field[] {
  const text = binary(bytes);
  const fields: Field[] = [];
  const pattern = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const range = match.slice(1, 5).map(Number) as [number, number, number, number];
    const [, length1, start2] = range;
    // Le dictionnaire de la signature entoure le /ByteRange : on y cherche /SubFilter et /Contents.
    const around = text.slice(Math.max(0, match.index - 4000), Math.min(text.length, match.index + 4000));
    const subFilter = /\/SubFilter\s*\/([A-Za-z0-9._#-]+)/.exec(around)?.[1] ?? 'inconnu';
    const inPlace = text[length1] === '<' && text[start2 - 1] === '>' ? text.slice(length1 + 1, start2 - 1) : '';
    const misplaced = !/^[0-9a-fA-F]+$/.test(inPlace);
    const contents = misplaced ? nearestContents(text, match.index) : inPlace;
    fields.push({ byteRange: range, contents, subFilter, misplaced });
  }
  return fields;
}

/** Nom du signataire, lu sans rien vérifier (signature déplacée par une réécriture). */
function signerNameOnly(hex: string): string {
  try {
    const cms = readCms(hex);
    const signedData = children(children(children(cms)[1])[0]);
    const set = signedData.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
    const certificates = children(set).map(parseCertificate);
    const sid = children(children(signedData[signedData.length - 1])[0])[1];
    const signer = certificates.find((c) => c.issuerDer === der(children(sid)[0]) && c.serial === children(sid)[1].value);
    return (signer ?? certificates[0])?.subject ?? 'inconnu';
  } catch {
    return 'inconnu';
  }
}

async function checkSignature(bytes: Uint8Array, field: Field, index: number): Promise<SignatureReport> {
  const [start1, length1, start2, length2] = field.byteRange;
  const end = start2 + length2;
  const report: SignatureReport = {
    index,
    verdict: 'non vérifiable',
    signer: 'inconnu',
    subFilter: field.subFilter,
    coversWholeFile: start1 === 0 && end === bytes.length,
    bytesAfter: Math.max(0, bytes.length - end),
    timestamp: false,
    certificates: [],
  };
  if (field.misplaced || start1 !== 0 || end > bytes.length || start2 < length1) {
    report.verdict = 'altérée';
    report.problem = 'Le fichier a été réécrit après cette signature : elle ne correspond plus à son contenu.';
    report.coversWholeFile = false;
    report.signer = signerNameOnly(field.contents);
    return report;
  }
  if (!/^(adbe\.pkcs7\.detached|ETSI\.CAdES\.detached)$/.test(field.subFilter)) {
    report.problem = `Format de signature non pris en charge (${field.subFilter}).`;
    return report;
  }
  try {
    const cms = readCms(field.contents);
    const [contentType, wrapped] = children(cms);
    if (oidOf(contentType) !== OID.signedData) throw new Error('contenu inattendu');
    const signedData = children(children(wrapped)[0]);
    const certificateSet = signedData.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
    const certificates = children(certificateSet).map(parseCertificate);
    report.certificates = certificates.map(({ subject, issuer, notBefore, notAfter }) => ({ subject, issuer, notBefore, notAfter }));
    const signerInfo = children(signedData[signedData.length - 1])[0];
    const parts = children(signerInfo);
    const sid = parts[1];
    const digestAlgorithm = DIGESTS[oidOf(children(parts[2])[0])];
    let position = 3;
    const signedAttributes = parts[position]?.tagClass === asn1.Class.CONTEXT_SPECIFIC && parts[position].type === 0 ? parts[position++] : undefined;
    const signatureAlgorithm = oidOf(children(parts[position++])[0]);
    const signature = parts[position++].value as string;
    const unsigned = parts[position];
    report.timestamp = children(unsigned).some((attribute) => oidOf(children(attribute)[0]) === OID.timestampToken);

    // Le signataire : par émetteur et numéro de série, ou par identifiant de clé.
    const signer = sid.tagClass === asn1.Class.CONTEXT_SPECIFIC
      ? certificates.find((c) => c.subjectKeyId === sid.value)
      : certificates.find((c) => c.issuerDer === der(children(sid)[0]) && c.serial === children(sid)[1].value);
    if (!signer) throw new Error('certificat du signataire absent');
    report.signer = signer.subject;
    report.selfSigned = signer.issuerDer === signer.subjectDer;
    if (!digestAlgorithm) {
      report.problem = 'Algorithme d\'empreinte non pris en charge.';
      return report;
    }
    report.digest = digestAlgorithm;
    if (!signedAttributes) {
      report.problem = 'Signature sans attributs signés : format ancien, non vérifié.';
      return report;
    }
    let messageDigest = '';
    for (const attribute of children(signedAttributes)) {
      const [type, values] = children(attribute);
      const value = children(values)[0];
      if (oidOf(type) === OID.messageDigest) messageDigest = value.value as string;
      if (oidOf(type) === OID.signingTime) report.signingTime = asn1Time(value);
    }
    const signedBytes = new Uint8Array(length1 + length2);
    signedBytes.set(bytes.subarray(0, length1), 0);
    signedBytes.set(bytes.subarray(start2, end), length1);
    report.intact = (await digest(digestAlgorithm, signedBytes)) === messageDigest;

    // Les attributs signés sont signés sous forme de SET (balise 0x31), pas [0].
    const asSet = asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, children(signedAttributes));
    const verified = await verifySignedAttributes(signer, signatureAlgorithm, digestAlgorithm, der(asSet), signature);
    if (verified === 'unsupported') {
      report.problem = 'Algorithme de signature non pris en charge (seuls RSA PKCS#1 v1.5 et ECDSA le sont).';
      return report;
    }
    report.signatureOk = verified;
    const at = report.signingTime ?? new Date();
    report.certificateValidAtSigning = at >= signer.notBefore && at <= signer.notAfter;
    report.verdict = report.intact && report.signatureOk ? 'valide' : 'altérée';
    if (!report.intact) report.problem = 'Le contenu signé a été modifié après la signature.';
    else if (!report.signatureOk) report.problem = 'La signature ne correspond pas au certificat joint.';
  } catch {
    report.problem = 'Signature illisible ou endommagée.';
    report.verdict = 'altérée';
  }
  return report;
}

export async function verifyPdfSignatures(bytes: Uint8Array): Promise<SignatureReport[]> {
  const fields = findSignatures(bytes);
  const reports: SignatureReport[] = [];
  for (let i = 0; i < fields.length; i++) reports.push(await checkSignature(bytes, fields[i], i + 1));
  return reports;
}

const dateTime = (date: Date) => date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
const day = (date: Date) => date.toLocaleDateString('fr-FR');

function describe(report: SignatureReport, last: boolean): string[] {
  const lines = [`SIGNATURE ${report.index} — ${report.verdict.toUpperCase()}`, `Signataire : ${report.signer}`];
  if (report.signingTime) lines.push(`Date de signature déclarée : ${dateTime(report.signingTime)}`);
  lines.push(`Format : ${report.subFilter}${report.digest ? `, empreinte ${report.digest}` : ''}`);
  if (report.intact !== undefined) lines.push(`Contenu signé : ${report.intact ? 'intact' : 'MODIFIÉ'}`);
  if (report.signatureOk !== undefined) lines.push(`Signature cryptographique : ${report.signatureOk ? 'correcte' : 'INCORRECTE'}`);
  if (report.problem) lines.push(`Problème : ${report.problem}`);
  if (report.coversWholeFile) {
    lines.push('Couverture : tout le fichier.');
  } else if (report.bytesAfter > 0) {
    lines.push(last
      ? `Couverture : ${report.bytesAfter} octet(s) ajoutés après la signature (modifications ultérieures, non couvertes par elle).`
      : 'Couverture : le document a été complété après cette signature (autre signature ou modifications).');
  }
  if (report.timestamp) lines.push('Horodatage : présent (non vérifié).');
  if (report.certificateValidAtSigning !== undefined) {
    lines.push(`Certificat : ${report.certificateValidAtSigning ? 'en cours de validité' : 'HORS période de validité'} à la date de signature.`);
  }
  if (report.selfSigned) lines.push('Certificat auto-signé : l\'identité du signataire n\'est garantie par aucune autorité.');
  if (report.certificates.length) {
    lines.push('Certificats joints :');
    for (const cert of report.certificates) {
      lines.push(`  - ${cert.subject}, émis par ${cert.issuer}, valable du ${day(cert.notBefore)} au ${day(cert.notAfter)}`);
    }
  }
  return lines;
}

export const verifySignatures: ProcessorFn = async (files, onProgress) => {
  const pdf = files[0];
  onProgress(20, 'Lecture des signatures…');
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  const reports = await verifyPdfSignatures(bytes);
  if (!reports.length) throw new Error(NO_SIGNATURE_MESSAGE);
  onProgress(90, 'Rédaction du rapport…');
  const lines = [
    'VÉRIFICATION DES SIGNATURES — DocuSûr',
    '',
    `Fichier : ${pdf.name}`,
    `Vérifié le : ${dateTime(new Date())}`,
    `Signatures trouvées : ${reports.length}`,
    '',
    ...reports.flatMap((report, i) => [...describe(report, i === reports.length - 1), '']),
    'À savoir : « valide » signifie que le contenu signé est intact et que la signature correspond au',
    'certificat joint. DocuSûr ne consulte aucune liste d\'autorités de confiance ni de révocation :',
    'l\'identité du signataire est celle inscrite dans le certificat, sans garantie.',
  ];
  const count = (verdict: Verdict) => reports.filter((r) => r.verdict === verdict).length;
  const summary = [
    count('valide') && `${count('valide')} valide(s)`,
    count('altérée') && `${count('altérée')} altérée(s)`,
    count('non vérifiable') && `${count('non vérifiable')} non vérifiable(s)`,
  ].filter(Boolean).join(', ');
  const last = reports[reports.length - 1];
  const after = last.bytesAfter > 0 ? ' Le document a été modifié après la dernière signature.' : '';
  onProgress(100, 'Terminé !');
  return {
    files: [{ blob: new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), filename: outputName(pdf, 'verification-signatures', 'txt') }],
    message: `${reports.length} signature(s) : ${summary}. Signataire${reports.length > 1 ? 's' : ''} : ${reports.map((r) => r.signer).join(', ')}.${after}`,
  };
};
