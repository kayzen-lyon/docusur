import { useEffect } from "react";

const libs: { name: string; license: string; use: string }[] = [
  { name: "pdf-lib", license: "MIT", use: "Manipulation PDF (fusion, découpe, pages…)" },
  { name: "pdf.js (pdfjs-dist)", license: "Apache-2.0", use: "Rendu et extraction de texte PDF" },
  { name: "MuPDF WASM", license: "AGPL-3.0", use: "Redaction réelle, purge XMP, anonymisation" },
  { name: "qpdf (WASM)", license: "Apache-2.0", use: "Chiffrement/déchiffrement AES-256 standard" },
  { name: "Tesseract.js", license: "Apache-2.0", use: "Reconnaissance de texte (OCR) locale" },
  { name: "pptxgenjs", license: "MIT", use: "Génération de fichiers PowerPoint" },
  { name: "docx", license: "MIT", use: "Génération de fichiers Word" },
  { name: "xlsx (SheetJS)", license: "Apache-2.0", use: "Lecture/écriture de tableurs" },
  { name: "mammoth", license: "BSD-2-Clause", use: "Extraction du contenu Word" },
  { name: "jszip", license: "MIT/GPL", use: "Archives ZIP et formats Office" },
  { name: "marked", license: "MIT", use: "Conversion Markdown" },
  { name: "qrcode", license: "MIT", use: "Génération de QR codes" },
  { name: "franc-min", license: "MIT", use: "Détection de langue" },
  { name: "React / React Router", license: "MIT", use: "Interface de l'application" },
  { name: "Tailwind CSS", license: "MIT", use: "Système de design" },
  { name: "lucide-react", license: "ISC", use: "Icônes" },
  { name: "@pdf-lib/fontkit", license: "MIT", use: "Polices embarquées dans les PDF générés" },
  { name: "DejaVu Sans", license: "Bitstream Vera / domaine public", use: "Police Unicode des PDF créés à partir de texte" },
  { name: "Outfit, Plus Jakarta Sans", license: "SIL OFL 1.1", use: "Polices de l'interface, servies localement" },
];

export default function LicencesPage() {
  useEffect(() => { document.title = "Licences open source | DocuSûr"; }, []);
  return (
    <section className="py-16 md:py-24">
      <div className="max-w-3xl mx-auto px-6">
        <h1 className="text-3xl md:text-4xl font-black text-navy mb-4 tracking-tight">Licences open source</h1>
        <p className="text-muted-foreground mb-10 leading-relaxed">
          DocuSûr est construit sur des logiciels libres qui s'exécutent entièrement dans votre navigateur.
          Aucune donnée n'est envoyée à un serveur. Nous remercions ces projets et publions ici leurs licences.
        </p>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-secondary text-left">
                <th className="px-4 py-3 font-bold text-foreground">Bibliothèque</th>
                <th className="px-4 py-3 font-bold text-foreground">Licence</th>
                <th className="px-4 py-3 font-bold text-foreground">Usage</th>
              </tr>
            </thead>
            <tbody>
              {libs.map((l, i) => (
                <tr key={l.name} className={i % 2 ? "bg-card" : "bg-background"}>
                  <td className="px-4 py-3 font-semibold text-foreground whitespace-nowrap">{l.name}</td>
                  <td className="px-4 py-3 text-trust-blue font-medium whitespace-nowrap">{l.license}</td>
                  <td className="px-4 py-3 text-muted-foreground">{l.use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground mt-6">
          MuPDF est distribué sous licence AGPL-3.0 : conformément à ses termes, le code source de DocuSûr est
          disponible sur demande. Les autres composants sont sous licences permissives (MIT, Apache-2.0, BSD, ISC).
        </p>
      </div>
    </section>
  );
}
