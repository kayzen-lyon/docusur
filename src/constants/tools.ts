import {
  FileText, FileArchive, FileSignature, FileType, FileCode,
  Scissors, RotateCw, Lock, Unlock, Scan, ScanText,
  GitCompare, Eraser, Crop, Fingerprint, BrainCircuit,
  FilePlus, FileMinus, ArrowUpDown, Layers, LayoutGrid, Maximize2,
  FileType2, Hash, Table2, ListChecks, Contrast, Heading,
  Stamp, Link2, Info, ShieldCheck, QrCode, FlaskConical, Languages, UserX,
  ImageDown, Image as ImageIcon, Images, BookOpen, Hash as HashIcon, Moon,
  FileDown, ScanLine, Paperclip, Table, PenTool, Camera,
  Braces, FilePlus2, Copy, RefreshCw, SplitSquareHorizontal, Rows3,
  PencilRuler,
  type LucideIcon
} from "lucide-react";

export interface Tool {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  color: string;
  category: string;
}

export const tools: Tool[] = [
  { id: "fusionner", name: "Fusionner PDF", description: "Combinez vos PDF rapidement.", icon: FileText, color: "text-trust-blue", category: "Gestion" },
  { id: "diviser", name: "Diviser PDF", description: "Séparez vos pages PDF.", icon: Scissors, color: "text-trust-blue", category: "Gestion" },
  { id: "compresser", name: "Compresser PDF", description: "Réduisez la taille de vos fichiers.", icon: FileArchive, color: "text-bright-red", category: "Gestion" },
  { id: "pdf-word", name: "PDF en Word", description: "Convertissez PDF vers Word.", icon: FileText, color: "text-trust-blue", category: "Conversion" },
  { id: "pdf-ppt", name: "PDF en PowerPoint", description: "Convertissez PDF vers PPT.", icon: FileText, color: "text-trust-blue", category: "Conversion" },
  { id: "pdf-excel", name: "PDF en Excel", description: "Convertissez PDF vers Excel.", icon: FileText, color: "text-emerald", category: "Conversion" },
  { id: "word-pdf", name: "Word en PDF", description: "Convertissez Word vers PDF.", icon: FileText, color: "text-trust-blue", category: "Conversion" },
  { id: "ppt-pdf", name: "PowerPoint en PDF", description: "Convertissez PPT vers PDF.", icon: FileText, color: "text-trust-blue", category: "Conversion" },
  { id: "excel-pdf", name: "Excel en PDF", description: "Convertissez Excel vers PDF.", icon: FileText, color: "text-emerald", category: "Conversion" },
  { id: "modifier", name: "Modifier PDF", description: "Ajoutez texte, images, formes.", icon: FileSignature, color: "text-trust-blue", category: "Édition" },
  { id: "pdf-jpg", name: "PDF en JPG", description: "Extrayez images ou pages.", icon: FileType, color: "text-bright-red", category: "Conversion" },
  { id: "jpg-pdf", name: "JPG en PDF", description: "Convertissez images vers PDF.", icon: FileType, color: "text-bright-red", category: "Conversion" },
  { id: "signer", name: "Signer PDF", description: "Signature électronique sécurisée.", icon: FileSignature, color: "text-bright-red", category: "Édition" },
  { id: "filigrane", name: "Filigrane", description: "Appliquez texte ou image.", icon: FileSignature, color: "text-slate-text", category: "Édition" },
  { id: "pivoter", name: "Faire pivoter PDF", description: "Tournez vos pages PDF.", icon: RotateCw, color: "text-trust-blue", category: "Gestion" },
  { id: "html-pdf", name: "HTML en PDF", description: "Convertissez pages web en PDF.", icon: FileCode, color: "text-trust-blue", category: "Conversion" },
  { id: "deverrouiller", name: "Déverrouiller PDF", description: "Retirez le mot de passe.", icon: Unlock, color: "text-emerald", category: "Sécurité" },
  { id: "proteger", name: "Protéger PDF", description: "Chiffrez vos documents.", icon: Lock, color: "text-bright-red", category: "Sécurité" },
  { id: "organiser", name: "Organiser PDF", description: "Triez vos pages PDF.", icon: FileArchive, color: "text-trust-blue", category: "Gestion" },
  { id: "pdf-a", name: "PDF en PDF/A", description: "Archivage long-terme.", icon: FileText, color: "text-slate-text", category: "Conversion" },
  { id: "reparer", name: "Réparer PDF", description: "Réparez PDF endommagés.", icon: FileArchive, color: "text-bright-red", category: "Gestion" },
  { id: "numeros", name: "Numéros de pages", description: "Insérez numéros de pages.", icon: FileText, color: "text-slate-text", category: "Édition" },
  { id: "numeriser", name: "Numériser au format PDF", description: "Numérisez avec votre mobile.", icon: Scan, color: "text-trust-blue", category: "Gestion" },
  { id: "ocr", name: "OCR PDF", description: "Convertissez PDF numérisés.", icon: ScanText, color: "text-trust-blue", category: "Avancé" },
  { id: "comparer", name: "Comparer PDF", description: "Comparez vos documents.", icon: GitCompare, color: "text-trust-blue", category: "Avancé" },
  { id: "censurer", name: "Censurer PDF", description: "Supprimez infos sensibles.", icon: Eraser, color: "text-bright-red", category: "Sécurité" },
  { id: "rogner", name: "Rogner PDF", description: "Réduisez les marges.", icon: Crop, color: "text-trust-blue", category: "Édition" },
  { id: "purge-adn", name: "Purge d'ADN numérique", description: "Supprimez les métadonnées invisibles.", icon: Fingerprint, color: "text-bright-red", category: "Sécurité" },
  { id: "analyse-structure", name: "Analyse de Structure", description: "Extraction intelligente de la structure et métadonnées.", icon: BrainCircuit, color: "text-trust-blue", category: "Avancé" },

  // ===== Nouveaux outils =====
  { id: "extraire-pages", name: "Extraire des pages", description: "Sélectionnez les pages à conserver.", icon: FilePlus, color: "text-trust-blue", category: "Gestion" },
  { id: "supprimer-pages", name: "Supprimer des pages", description: "Retirez les pages inutiles.", icon: FileMinus, color: "text-bright-red", category: "Gestion" },
  { id: "inverser-pages", name: "Inverser l'ordre", description: "Retournez l'ordre des pages.", icon: ArrowUpDown, color: "text-trust-blue", category: "Gestion" },
  { id: "entrelacer", name: "Entrelacer recto/verso", description: "Fusionnez deux scans simple face.", icon: Layers, color: "text-emerald", category: "Gestion" },
  { id: "n-up", name: "Pages par feuille (N-up)", description: "2 ou 4 pages sur une feuille.", icon: LayoutGrid, color: "text-trust-blue", category: "Gestion" },
  { id: "redimensionner", name: "Redimensionner", description: "A4, Letter, A3, A5.", icon: Maximize2, color: "text-trust-blue", category: "Gestion" },
  { id: "pdf-texte", name: "PDF en Texte", description: "Extrayez tout le texte (.txt).", icon: FileType2, color: "text-slate-text", category: "Conversion" },
  { id: "texte-pdf", name: "Texte en PDF", description: "Convertissez un .txt en PDF.", icon: FileText, color: "text-slate-text", category: "Conversion" },
  { id: "markdown-pdf", name: "Markdown en PDF", description: "Convertissez du Markdown en PDF.", icon: FileCode, color: "text-trust-blue", category: "Conversion" },
  { id: "csv-pdf", name: "CSV en PDF", description: "Tableau CSV vers PDF.", icon: Table2, color: "text-emerald", category: "Conversion" },
  { id: "aplatir-formulaire", name: "Aplatir un formulaire", description: "Verrouillez les champs remplis.", icon: ListChecks, color: "text-trust-blue", category: "Édition" },
  { id: "niveaux-gris", name: "Niveaux de gris", description: "Économisez l'encre couleur.", icon: Contrast, color: "text-slate-text", category: "Édition" },
  { id: "entete-pied", name: "En-tête & pied de page", description: "Ajoutez en-têtes et pieds.", icon: Heading, color: "text-trust-blue", category: "Édition" },
  { id: "tampon", name: "Tampon", description: "APPROUVÉ, CONFIDENTIEL, PAYÉ…", icon: Stamp, color: "text-bright-red", category: "Édition" },
  { id: "extraire-liens", name: "Extraire les liens", description: "Listez toutes les URL du PDF.", icon: Link2, color: "text-trust-blue", category: "Avancé" },
  { id: "infos-pdf", name: "Infos du document", description: "Métadonnées et dimensions.", icon: Info, color: "text-slate-text", category: "Avancé" },
  { id: "empreinte", name: "Empreinte SHA-256", description: "Certificat d'intégrité.", icon: ShieldCheck, color: "text-emerald", category: "Sécurité" },
  { id: "anonymiser-rgpd", name: "Anonymiser (RGPD)", description: "Caviarde emails, tél., IBAN, n° sécu.", icon: UserX, color: "text-bright-red", category: "Sécurité" },
  { id: "detecter-langue", name: "Détecter la langue", description: "Identifiez la langue du document.", icon: Languages, color: "text-trust-blue", category: "Avancé" },
  { id: "qr-code", name: "Générateur de QR code", description: "Créez un QR code (PNG HD).", icon: QrCode, color: "text-trust-blue", category: "Avancé" },
  { id: "pdf-test", name: "PDF de test", description: "Générez un PDF factice.", icon: FlaskConical, color: "text-slate-text", category: "Avancé" },

  // ===== Vague 2 =====
  { id: "image-compresser", name: "Compresser une image", description: "Réduisez le poids (JPG).", icon: ImageDown, color: "text-emerald", category: "Conversion" },
  { id: "image-convertir", name: "Convertir une image", description: "JPG, PNG, WebP.", icon: ImageIcon, color: "text-trust-blue", category: "Conversion" },
  { id: "heic-jpg", name: "HEIC en JPG", description: "Photos iPhone en JPG.", icon: Images, color: "text-bright-red", category: "Conversion" },
  { id: "pdf-markdown", name: "PDF en Markdown", description: "Extraire en .md.", icon: FileDown, color: "text-slate-text", category: "Conversion" },
  { id: "extraire-tableaux", name: "Extraire les tableaux", description: "Tableaux PDF vers CSV.", icon: Table, color: "text-emerald", category: "Avancé" },
  { id: "extraire-images", name: "Extraire les images", description: "Images embarquées (ZIP).", icon: Images, color: "text-trust-blue", category: "Avancé" },
  { id: "pieces-jointes", name: "Extraire les pièces jointes", description: "Fichiers attachés au PDF.", icon: Paperclip, color: "text-slate-text", category: "Avancé" },
  { id: "lire-qr", name: "Lire un QR code", description: "Décodez un QR depuis PDF/image.", icon: ScanLine, color: "text-trust-blue", category: "Avancé" },
  { id: "livret", name: "Imposition livret", description: "Ordre de pliage pour agrafer.", icon: BookOpen, color: "text-trust-blue", category: "Gestion" },
  { id: "bates", name: "Numérotation Bates", description: "Préfixe + numéro (juridique).", icon: HashIcon, color: "text-bright-red", category: "Édition" },
  { id: "inverser-couleurs", name: "Mode nuit (inverser)", description: "Inversez les couleurs.", icon: Moon, color: "text-slate-text", category: "Édition" },
  { id: "signature-manuscrite", name: "Signature manuscrite", description: "Dessinez et apposez votre signature.", icon: PenTool, color: "text-bright-red", category: "Édition" },
  { id: "scanner-camera", name: "Scanner avec la caméra", description: "Numérisez un document au format PDF.", icon: Camera, color: "text-trust-blue", category: "Gestion" },

  // ===== Vague 3 =====
  { id: "json-pdf", name: "JSON en PDF", description: "Convertissez du JSON formaté.", icon: Braces, color: "text-slate-text", category: "Conversion" },
  { id: "page-blanche", name: "Ajouter une page blanche", description: "Insérez une page vierge.", icon: FilePlus2, color: "text-trust-blue", category: "Gestion" },
  { id: "dupliquer-pages", name: "Dupliquer des pages", description: "Copiez des pages du PDF.", icon: Copy, color: "text-trust-blue", category: "Gestion" },
  { id: "image-pivoter", name: "Pivoter une image", description: "90°, 180°, 270°.", icon: RefreshCw, color: "text-emerald", category: "Conversion" },
  { id: "diviser-taille", name: "Diviser par taille", description: "Parts sous X Mo (ZIP).", icon: SplitSquareHorizontal, color: "text-bright-red", category: "Gestion" },
  { id: "pages-paires-impaires", name: "Pages paires / impaires", description: "Extrayez un côté du scan.", icon: Rows3, color: "text-trust-blue", category: "Gestion" },
  { id: "editeur-pdf", name: "Éditeur PDF visuel", description: "Ajoutez texte, surlignage, cadres.", icon: PencilRuler, color: "text-bright-red", category: "Édition" },
];
