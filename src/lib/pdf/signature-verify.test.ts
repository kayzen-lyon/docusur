import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { signWithCertificate } from './certificate-sign';
import { NO_SIGNATURE_MESSAGE, verifyPdfSignatures, verifySignatures } from './signature-verify';

const noop = () => {};

async function blankPdf(): Promise<File> {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]).drawText('Contrat', { x: 20, y: 350, size: 12 });
  return new File([new Uint8Array(await doc.save())], 'contrat.pdf', { type: 'application/pdf' });
}

async function signed(file: File, commonName: string): Promise<Uint8Array> {
  const result = await signWithCertificate([file], noop, { certSource: 'auto', commonName });
  return new Uint8Array(await result.files[0].blob.arrayBuffer());
}

const asFile = (bytes: Uint8Array, name = 'signé.pdf') => new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });

describe('vérification des signatures', () => {
  it('reconnaît une signature intacte, son signataire et son certificat auto-signé', async () => {
    const bytes = await signed(await blankPdf(), 'Hélène Dupré');
    const [report] = await verifyPdfSignatures(bytes);
    expect(report).toMatchObject({
      verdict: 'valide',
      intact: true,
      signatureOk: true,
      coversWholeFile: true,
      bytesAfter: 0,
      selfSigned: true,
      certificateValidAtSigning: true,
      digest: 'SHA-256',
      subFilter: 'adbe.pkcs7.detached',
    });
    expect(report.signer).toBe('Hélène Dupré (Certificat de test DocuSûr)');
    expect(report.signingTime).toBeInstanceOf(Date);
  });

  it('vérifie une signature ECDSA produite par OpenSSL (CAdES)', async () => {
    const path = resolve(process.cwd(), 'src/test/fixtures/ecdsa-signe.pdf');
    const [report] = await verifyPdfSignatures(new Uint8Array(readFileSync(path)));
    expect(report).toMatchObject({ verdict: 'valide', intact: true, signatureOk: true, subFilter: 'ETSI.CAdES.detached', coversWholeFile: true });
    expect(report.signer).toBe('Signataire ECDSA (Test OpenSSL)');
  });

  it('signale un contenu modifié après la signature', async () => {
    const bytes = await signed(await blankPdf(), 'A');
    const tampered = bytes.slice();
    const at = new TextDecoder('ascii').decode(tampered).indexOf('Contrat');
    // Le texte est compressé : on modifie plutôt un octet de l'en-tête, couvert par la signature.
    tampered[at > 0 ? at : 10] ^= 0x01;
    const [report] = await verifyPdfSignatures(tampered);
    expect(report.verdict).toBe('altérée');
    expect(report.intact).toBe(false);
  });

  it('signale des octets ajoutés après la dernière signature', async () => {
    const bytes = await signed(await blankPdf(), 'A');
    const extended = new Uint8Array([...bytes, ...new TextEncoder().encode('\n% ajout\n')]);
    const [report] = await verifyPdfSignatures(extended);
    expect(report.verdict).toBe('valide');
    expect(report.coversWholeFile).toBe(false);
    expect(report.bytesAfter).toBe(9);
    const result = await verifySignatures([asFile(extended)], noop);
    expect(result.message).toContain('modifié après la dernière signature');
  });

  it('déclare altérée une signature que la réécriture du fichier a déplacée', async () => {
    const once = await signed(await blankPdf(), 'Premier');
    const twice = await signed(asFile(once), 'Second');
    const reports = await verifyPdfSignatures(twice);
    expect(reports.map((r) => [r.signer.split(' (')[0], r.verdict, r.coversWholeFile])).toEqual([
      ['Premier', 'altérée', false],
      ['Second', 'valide', true],
    ]);
  });

  it('rédige un rapport et un message de synthèse', async () => {
    const bytes = await signed(await blankPdf(), 'Hélène Dupré');
    const result = await verifySignatures([asFile(bytes, 'contrat_signé.pdf')], noop);
    expect(result.files[0].filename).toBe('contrat_signé_verification-signatures.txt');
    expect(result.message).toBe('1 signature(s) : 1 valide(s). Signataire : Hélène Dupré (Certificat de test DocuSûr).');
    const text = await result.files[0].blob.text();
    expect(text).toContain('SIGNATURE 1 — VALIDE');
    expect(text).toContain('Certificat auto-signé');
  });

  it('refuse un PDF sans signature', async () => {
    await expect(verifySignatures([await blankPdf()], noop)).rejects.toThrow(NO_SIGNATURE_MESSAGE);
  });
});
