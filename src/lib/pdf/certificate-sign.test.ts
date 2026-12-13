import { describe, expect, it } from "vitest";
import forge from "node-forge";
import { PDFDocument } from "pdf-lib";
import {
  BAD_CERTIFICATE_MESSAGE, MISSING_CERTIFICATE_MESSAGE, MISSING_PDF_MESSAGE, createSelfSignedP12, signWithCertificate,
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

/** Vérifie la signature : empreinte des plages /ByteRange = messageDigest signé ; renvoie le CN. */
async function verify(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = binary(bytes);
  // La dernière signature posée est la seule à jour.
  const match = [...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)].at(-1) ?? null;
  expect(match).not.toBeNull();
  const [a, b, c, d] = match!.slice(1).map(Number);
  const hex = text.slice(a + b + 1, c - 1).replace(/(00)+$/, "");
  const p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.hexToBytes(hex))) as forge.pkcs7.PkcsSignedData & {
    rawCapture: { authenticatedAttributes: forge.asn1.Asn1[] };
  };
  const md = forge.md.sha256.create();
  md.update(binary(bytes.subarray(a, a + b)) + binary(bytes.subarray(c, c + d)));
  const digestAttr = p7.rawCapture.authenticatedAttributes.find(
    (attr) => forge.asn1.derToOid((attr.value as forge.asn1.Asn1[])[0].value as string) === forge.pki.oids.messageDigest,
  )!;
  const signedDigest = (((digestAttr.value as forge.asn1.Asn1[])[1].value as forge.asn1.Asn1[])[0].value) as string;
  expect(signedDigest).toBe(md.digest().getBytes());
  return forge.util.decodeUtf8(p7.certificates[0].subject.getField("CN").value as string);
}

describe("signature par certificat", () => {
  it("signe avec un certificat auto-signé au nom accentué", async () => {
    const result = await signWithCertificate([await makePdf(1)], noProgress, { certSource: "auto", commonName: "Hélène Dupré", reason: "Accord" });
    expect(result.files[0].filename).toBe("contrat_signé.pdf");
    expect(await verify(result.files[0].blob)).toBe("Hélène Dupré");
    expect(result.message).toMatch(/Signé par Hélène Dupré/);
    expect(result.message).toMatch(/identité inconnue/);
  }, 30_000);

  it("signe avec un .p12 fourni, déposé avant le PDF, et une signature visible", async () => {
    const p12 = await createSelfSignedP12("Société Exemple", "secret");
    const result = await signWithCertificate([p12File(p12, "cert.pfx"), await makePdf(2)], noProgress, {
      certSource: "fichier", password: "secret", visible: "oui", page: 2, position: "bottom-right", location: "Lyon",
    });
    expect(await verify(result.files[0].blob)).toBe("Société Exemple");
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
    expect(await verify(result.files[0].blob)).toBe("B");
    expect(result.message).toMatch(/ne sont plus valides/);
  }, 30_000);
});
