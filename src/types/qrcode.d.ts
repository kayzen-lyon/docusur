// Le paquet `qrcode` ne fournit pas de types. Seules les deux fonctions
// utilisées par l'outil « Générateur de QR code » sont déclarées ici.
declare module "qrcode" {
  interface QRCodeOptions {
    width?: number;
    margin?: number;
    /** « L », « M », « Q » ou « H ». */
    errorCorrectionLevel?: string;
    color?: { dark?: string; light?: string };
  }

  const QRCode: {
    toString(text: string, options?: QRCodeOptions & { type?: "svg" | "utf8" | "terminal" }): Promise<string>;
    toDataURL(text: string, options?: QRCodeOptions): Promise<string>;
  };
  export default QRCode;
}
