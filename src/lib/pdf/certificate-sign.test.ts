import { describe, expect, it } from "vitest";
import forge from "node-forge";
import { PDFDocument } from "pdf-lib";
import { PDFDocument as PdfDoc, degrees } from "pdf-lib";
import {
  BAD_CERTIFICATE_MESSAGE, MISSING_CERTIFICATE_MESSAGE, MISSING_PDF_MESSAGE, TOO_MANY_PDFS_MESSAGE, createSelfSignedP12,
  signWithCertificate,
} from "./certificate-sign";

const noProgress = () => {};

async function makePdf(pageCount: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) doc.addPage([300, 400]).drawText(`Page ${i + 1}`, { x: 20, y: 350, size: 12 });
  return new File([new Uint8Array(await doc.save({ useObjectStreams: false }))], "contrat.pdf", { type: "application/pdf" });
}

const p12File = (bytes: Uint8Array, name = "moi.p12") => new File([new Uint8Array(bytes)], name, { type: "application/x-pkcs12" });

/** Octets → chaîne binaire (un caractère par octet, vrai latin-1). */
const binary = (bytes: Uint8Array): string => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
};

type Asn1 = forge.asn1.Asn1;
const der = (node: Asn1): string => forge.asn1.toDer(node).getBytes();
const children = (node: Asn1): Asn1[] => node.value as Asn1[];

/**
 * Vérifie la signature comme un lecteur PDF : empreinte des plages /ByteRange
 * = messageDigest signé, et certificat du signataire retrouvé dans la
 * signature grâce à l'émetteur et au numéro de série inscrits (octet pour
 * octet). Renvoie son CN et la liste des certificats joints.
 */
async function verify(blob: Blob): Promise<{ cn: string; certificates: number }> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = binary(bytes);
  // La dernière signature posée est la seule à jour.
  const match = [...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)].at(-1) ?? null;
  expect(match).not.toBeNull();
  const [a, b, c, d] = match!.slice(1).map(Number);
  expect(c + d).toBe(bytes.length);
  const hex = text.slice(a + b + 1, c - 1).replace(/(00)+$/, "");
  const p7Asn1 = forge.asn1.fromDer(forge.util.hexToBytes(hex), false);
  const p7 = forge.pkcs7.messageFromAsn1(p7Asn1) as forge.pkcs7.PkcsSignedData & {
    rawCapture: { authenticatedAttributes: Asn1[] };
  };
  const md = forge.md.sha256.create();
  md.update(binary(bytes.subarray(a, a + b)) + binary(bytes.subarray(c, c + d)));
  const digestAttr = p7.rawCapture.authenticatedAttributes.find(
    (attr) => forge.asn1.derToOid(children(attr)[0].value as string) === forge.pki.oids.messageDigest,
  )!;
  expect(children(children(digestAttr)[1])[0].value).toBe(md.digest().getBytes());

  const signedData = children(children(children(p7Asn1)[1])[0]);
  const certs = children(signedData.find((node) => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 0)!);
  const signerInfo = children(children(signedData.at(-1)!)[0]);
  const [issuer, serial] = children(signerInfo[1]);
  const signerCert = certs.find((cert) => {
    const tbs = children(children(cert)[0]);
    return der(tbs[3]) === der(issuer) && der(tbs[1]) === der(serial);
  });
  expect(signerCert, "certificat du signataire introuvable d'après l'émetteur et le numéro de série").toBeDefined();
  const cn = forge.pki.certificateFromAsn1(signerCert!).subject.getField("CN").value as string;
  return { cn: forge.util.decodeUtf8(cn), certificates: certs.length };
}

/** Clé RSA générée par WebCrypto (rapide), convertie pour node-forge. */
async function rsaKey(bits = 2048): Promise<forge.pki.rsa.PrivateKey> {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign"],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  return forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(binary(pkcs8))) as forge.pki.rsa.PrivateKey;
}

/** Certificat de `subjectKey` au nom `cn`, signé par `issuerKey` au nom de `issuerCn`. */
function issue(cn: string, subjectKey: forge.pki.rsa.PrivateKey, issuerCn: string, issuerKey: forge.pki.rsa.PrivateKey, serial: string) {
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.setRsaPublicKey(subjectKey.n, subjectKey.e);
  cert.serialNumber = serial;
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 864e5);
  const name = (value: string) => [{ name: "commonName", value, valueTagClass: forge.asn1.Type.UTF8 }] as unknown as forge.pki.CertificateField[];
  cert.setSubject(name(cn));
  cert.setIssuer(name(issuerCn));
  cert.sign(issuerKey, forge.md.sha256.create());
  return cert;
}

const toP12 = (key: forge.pki.rsa.PrivateKey, certs: forge.pki.Certificate[], password: string | null) =>
  new Uint8Array(Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(key, certs, password as string, { algorithm: "aes256" })).getBytes(), "binary"));

async function signatureWidgets(blob: Blob): Promise<{ names: string[]; rects: number[][]; crop: { x: number; y: number; width: number; height: number } }> {
  const doc = await PDFDocument.load(await blob.arrayBuffer());
  const fields = doc.getForm().getFields();
  const page = doc.getPage(0);
  return {
    names: fields.map((field) => field.getName()),
    rects: fields.flatMap((field) => field.acroField.getWidgets().map((widget) => {
      const { x, y, width, height } = widget.getRectangle();
      return [x, y, x + width, y + height];
    })),
    crop: page.getCropBox(),
  };
}

describe("signature par certificat", () => {
  it("signe avec un certificat auto-signé au nom accentué", async () => {
    const result = await signWithCertificate([await makePdf(1)], noProgress, { certSource: "auto", commonName: "Hélène Dupré", reason: "Accord" });
    expect(result.files[0].filename).toBe("contrat_signé.pdf");
    expect((await verify(result.files[0].blob)).cn).toBe("Hélène Dupré");
    expect(result.message).toMatch(/Signé par Hélène Dupré/);
    expect(result.message).toMatch(/identité inconnue/);
  }, 30_000);

  it("signe avec un .p12 fourni, déposé avant le PDF, et une signature visible", async () => {
    const p12 = await createSelfSignedP12("Société Exemple", "secret");
    const result = await signWithCertificate([p12File(p12, "cert.pfx"), await makePdf(2)], noProgress, {
      certSource: "fichier", password: "secret", visible: "oui", page: 2, position: "bottom-right", location: "Lyon",
    });
    expect((await verify(result.files[0].blob)).cn).toBe("Société Exemple");
    expect(result.message).toMatch(/Signé par Société Exemple/);
    expect(result.message).not.toMatch(/identité inconnue/);
  }, 30_000);

  it("refuse un mauvais mot de passe ou un fichier illisible avec un message clair", async () => {
    const p12 = await createSelfSignedP12("A", "secret");
    await expect(signWithCertificate([await makePdf(1), p12File(p12)], noProgress, { certSource: "fichier", password: "faux" }))
      .rejects.toThrow(BAD_CERTIFICATE_MESSAGE);
    await expect(signWithCertificate([await makePdf(1), p12File(new Uint8Array([1, 2, 3]))], noProgress, { certSource: "fichier", password: "x" }))
      .rejects.toThrow(BAD_CERTIFICATE_MESSAGE);
  }, 30_000);

  it("demande le certificat, le PDF, le nom et une page existante", async () => {
    await expect(signWithCertificate([await makePdf(1)], noProgress, { certSource: "fichier" })).rejects.toThrow(MISSING_CERTIFICATE_MESSAGE);
    await expect(signWithCertificate([], noProgress, { certSource: "auto", commonName: "A" })).rejects.toThrow(MISSING_PDF_MESSAGE);
    await expect(signWithCertificate([await makePdf(1)], noProgress, { certSource: "auto", commonName: " " })).rejects.toThrow(/nom du signataire/);
    await expect(signWithCertificate([await makePdf(2)], noProgress, { certSource: "auto", commonName: "A", visible: "oui", page: 3 }))
      .rejects.toThrow(/La page 3 n'existe pas/);
  }, 30_000);

  it("prévient que les signatures existantes ne sont plus valides", async () => {
    const first = await signWithCertificate([await makePdf(1)], noProgress, { certSource: "auto", commonName: "A" });
    const signedOnce = new File([first.files[0].blob], "contrat.pdf", { type: "application/pdf" });
    const result = await signWithCertificate([signedOnce], noProgress, { certSource: "auto", commonName: "B" });
    expect((await verify(result.files[0].blob)).cn).toBe("B");
    const { names } = await signatureWidgets(result.files[0].blob);
    expect(new Set(names).size).toBe(names.length);
    expect(result.message).toMatch(/ne sont plus valides/);
  }, 30_000);

  it("retrouve le certificat de la clé même si l'autorité vient en premier, et un nom d'émetteur accentué", async () => {
    const caKey = await rsaKey();
    const leafKey = await rsaKey();
    const ca = issue("Autorité Racine Test", caKey, "Autorité Racine Test", caKey, "01");
    const leaf = issue("Agnès Martin", leafKey, "Autorité Racine Test", caKey, "02");
    const result = await signWithCertificate([await makePdf(1), p12File(toP12(leafKey, [ca, leaf], "pw"))], noProgress, { certSource: "fichier", password: "pw" });
    expect(result.message).toMatch(/Signé par Agnès Martin/);
    expect(await verify(result.files[0].blob)).toEqual({ cn: "Agnès Martin", certificates: 2 });
  }, 60_000);

  it("signe avec une chaîne de certificats RSA-4096 volumineuse", async () => {
    const rootKey = await rsaKey(4096);
    const midKey = await rsaKey(4096);
    const leafKey = await rsaKey(4096);
    const chain = [
      issue("Signataire eIDAS", leafKey, "Autorité intermédiaire", midKey, "03"),
      issue("Autorité intermédiaire", midKey, "Racine", rootKey, "02"),
      issue("Racine", rootKey, "Racine", rootKey, "01"),
    ];
    const result = await signWithCertificate([await makePdf(1), p12File(toP12(leafKey, chain, "pw"))], noProgress, { certSource: "fichier", password: "pw" });
    expect(await verify(result.files[0].blob)).toEqual({ cn: "Signataire eIDAS", certificates: 3 });
  }, 120_000);

  it("accepte un .p12 dont la clé n'est pas chiffrée", async () => {
    const key = await rsaKey();
    const cert = issue("Sans Chiffrement", key, "Sans Chiffrement", key, "01");
    const result = await signWithCertificate([await makePdf(1), p12File(toP12(key, [cert], null))], noProgress, { certSource: "fichier", password: "" });
    expect((await verify(result.files[0].blob)).cn).toBe("Sans Chiffrement");
  }, 60_000);

  it("refuse deux PDF", async () => {
    await expect(signWithCertificate([await makePdf(1), await makePdf(1)], noProgress, { certSource: "auto", commonName: "A" }))
      .rejects.toThrow(TOO_MANY_PDFS_MESSAGE);
  });

  it("place le cadre visible dans la zone visible d'une page tournée au repère décalé", async () => {
    for (const angle of [0, 90, 180, 270]) {
      for (const position of ["top-left", "bottom-right"]) {
        const doc = await PdfDoc.create();
        const page = doc.addPage([300, 800]);
        page.setMediaBox(0, -400, 300, 800);
        page.setCropBox(0, -400, 300, 800);
        page.setRotation(degrees(angle));
        const file = new File([new Uint8Array(await doc.save({ useObjectStreams: false }))], "tourne.pdf", { type: "application/pdf" });
        const result = await signWithCertificate([file], noProgress, { certSource: "auto", commonName: "A", visible: "oui", page: 1, position });
        const { rects, crop } = await signatureWidgets(result.files[0].blob);
        const [x1, y1, x2, y2] = rects[0];
        expect(x2 - x1, `${angle}° ${position}`).toBeGreaterThan(0);
        expect(x1 >= crop.x && y1 >= crop.y && x2 <= crop.x + crop.width && y2 <= crop.y + crop.height, `${angle}° ${position} : ${rects[0]}`).toBe(true);
      }
    }
  }, 60_000);
});
