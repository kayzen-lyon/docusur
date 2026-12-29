/**
 * Bibliothèques open source embarquées. Source unique pour la page
 * « Licences open source » et pour le tableau des moteurs de la page Sécurité.
 */
export interface OpenSourceLib {
  name: string;
  license: string;
  use: string;
  /** Vrai pour les moteurs qui lisent ou produisent vos fichiers. */
  engine: boolean;
}

export const OPEN_SOURCE_LIBS: OpenSourceLib[] = [
  { name: "pdf-lib", license: "MIT", use: "Manipulation PDF (fusion, découpe, pages…)", engine: true },
  { name: "pdf.js (pdfjs-dist)", license: "Apache-2.0", use: "Rendu et extraction de texte PDF", engine: true },
  { name: "MuPDF WASM", license: "AGPL-3.0", use: "Caviardage réel, purge XMP, anonymisation", engine: true },
  { name: "qpdf (WASM)", license: "Apache-2.0", use: "Chiffrement et déchiffrement AES-256 standard", engine: true },
  { name: "@signpdf", license: "MIT", use: "Signature numérique des PDF", engine: true },
  { name: "node-forge", license: "BSD-3-Clause", use: "Certificats et signature PKCS#7", engine: true },
  { name: "Tesseract.js", license: "Apache-2.0", use: "Reconnaissance de texte (OCR) locale", engine: true },
  { name: "pptxgenjs", license: "MIT", use: "Génération de fichiers PowerPoint", engine: true },
  { name: "Takumi", license: "MIT ou Apache-2.0", use: "Mise en page des factures et des devis", engine: true },
  { name: "docx", license: "MIT", use: "Génération de fichiers Word", engine: true },
  { name: "xlsx (SheetJS)", license: "Apache-2.0", use: "Lecture et écriture de tableurs", engine: true },
  { name: "mammoth", license: "BSD-2-Clause", use: "Extraction du contenu Word", engine: true },
  { name: "jszip", license: "MIT/GPL", use: "Archives ZIP et formats Office", engine: true },
  { name: "marked", license: "MIT", use: "Conversion Markdown", engine: true },
  { name: "qrcode", license: "MIT", use: "Génération de QR codes", engine: true },
  { name: "franc-min", license: "MIT", use: "Détection de langue", engine: true },
  { name: "React / React Router", license: "MIT", use: "Interface de l'application", engine: false },
  { name: "Tailwind CSS", license: "MIT", use: "Système de design", engine: false },
  { name: "lucide-react", license: "ISC", use: "Icônes", engine: false },
  { name: "@pdf-lib/fontkit", license: "MIT", use: "Polices embarquées dans les PDF générés", engine: false },
  {
    name: "DejaVu Sans",
    license: "Bitstream Vera / domaine public",
    use: "Police Unicode des PDF créés à partir de texte",
    engine: false,
  },
  { name: "Outfit, Plus Jakarta Sans", license: "SIL OFL 1.1", use: "Polices de l'interface, servies localement", engine: false },
];

export const PROCESSING_ENGINES = OPEN_SOURCE_LIBS.filter((lib) => lib.engine);
