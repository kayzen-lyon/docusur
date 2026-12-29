import {
  FileText, FileArchive, FileSignature, FileType, FileCode,
  Scissors, RotateCw, Lock, Unlock, Scan, ScanText,
  GitCompare, Eraser, Crop, Fingerprint, BrainCircuit,
  FilePlus, FileMinus, ArrowUpDown, Layers, LayoutGrid, Maximize2,
  FileType2, Hash, Table2, ListChecks, Contrast, Heading,
  Stamp, Link2, Info, ShieldCheck, QrCode, FlaskConical, Languages, UserX,
  ImageDown, Image as ImageIcon, Images, BookOpen, Moon,
  FileDown, ScanLine, Paperclip, Table, PenTool, Camera,
  Braces, FilePlus2, Copy, RefreshCw, SplitSquareHorizontal, Rows3,
  PencilRuler, FileX2, Tags, MessageSquareOff, Columns2, ImagePlus, Frame, FileKey, BadgeCheck, FormInput, Mails, ListTree, ReceiptText, SquareDashed, BookText, Globe, Accessibility, RotateCcwSquare, Diff,
  type LucideIcon
} from "lucide-react";

export interface Tool {
  id: string;
  name: string;
  /** Une phrase, 60 caractères au plus : ce que l'outil fait réellement. */
  description: string;
  icon: LucideIcon;
  color: string;
  category: string;
}

// Les identifiants servent d'adresses (/outils/<id>) : ils ne changent jamais.
// Chaque description doit pouvoir être vérifiée dans le traitement correspondant.
export const tools: Tool[] = [
  { id: "fusionner", name: "Fusionner PDF", description: "Réunit plusieurs PDF en un seul, avec signets au besoin.", icon: FileText, color: "text-trust-blue", category: "Organiser" },
  { id: "diviser", name: "Diviser PDF", description: "Découpe un PDF par page, par plages ou toutes les N pages.", icon: Scissors, color: "text-trust-blue", category: "Organiser" },
  { id: "compresser", name: "Compresser PDF", description: "Allège un PDF, sans perte ou en convertissant en images.", icon: FileArchive, color: "text-bright-red", category: "Organiser" },
  { id: "pdf-word", name: "PDF en Word", description: "Reconstitue le PDF en .docx : titres, tableaux, images.", icon: FileText, color: "text-trust-blue", category: "Convertir" },
  { id: "pdf-ppt", name: "PDF en PowerPoint", description: "Crée un .pptx où chaque page devient une image.", icon: FileText, color: "text-trust-blue", category: "Convertir" },
  { id: "pdf-excel", name: "PDF en Excel", description: "Range le texte d'un PDF en cellules selon sa position.", icon: FileText, color: "text-emerald", category: "Convertir" },
  { id: "word-pdf", name: "Word en PDF", description: "Convertit le texte d'un .docx en PDF, sans images.", icon: FileText, color: "text-trust-blue", category: "Convertir" },
  { id: "ppt-pdf", name: "PowerPoint en PDF", description: "Convertit le texte des diapositives d'un .pptx en PDF.", icon: FileText, color: "text-trust-blue", category: "Convertir" },
  { id: "excel-pdf", name: "Excel en PDF", description: "Met en tableau PDF les valeurs d'un classeur ou d'un CSV.", icon: FileText, color: "text-emerald", category: "Convertir" },
  { id: "editeur-pdf", name: "Modifier un PDF", description: "Modifiez textes et images du PDF, ajoutez-en d'autres.", icon: PencilRuler, color: "text-bright-red", category: "Modifier" },
  { id: "remplir-formulaire", name: "Remplir un formulaire", description: "Remplit les champs d'un formulaire PDF, import FDF/XFDF.", icon: FormInput, color: "text-trust-blue", category: "Modifier" },
  { id: "modifier", name: "Ajouter du texte", description: "Écrit une ligne de texte à l'endroit choisi d'une page.", icon: FileSignature, color: "text-trust-blue", category: "Modifier" },
  { id: "pdf-jpg", name: "PDF en JPG", description: "Convertit les pages en JPG ou PNG, de 72 à 300 ppp.", icon: FileType, color: "text-bright-red", category: "Convertir" },
  { id: "jpg-pdf", name: "JPG en PDF", description: "Assemble des images en PDF, au format A4 ou ajusté.", icon: FileType, color: "text-bright-red", category: "Convertir" },
  { id: "signature-manuscrite", name: "Signature manuscrite", description: "Appose l'image de la signature que vous dessinez.", icon: PenTool, color: "text-bright-red", category: "Signer et protéger" },
  { id: "signer", name: "Mention de signature", description: "Appose « Signé par », un nom et la date sur une page.", icon: FileSignature, color: "text-bright-red", category: "Signer et protéger" },
  { id: "filigrane", name: "Filigrane", description: "Ajoute un texte en filigrane, centré ou répété.", icon: FileSignature, color: "text-slate-text", category: "Modifier" },
  { id: "pivoter", name: "Faire pivoter PDF", description: "Fait pivoter toutes les pages ou celles que vous indiquez.", icon: RotateCw, color: "text-trust-blue", category: "Organiser" },
  { id: "html-pdf", name: "HTML en PDF", description: "Convertit le texte d'un fichier HTML en PDF, sans styles.", icon: FileCode, color: "text-trust-blue", category: "Convertir" },
  { id: "deverrouiller", name: "Déverrouiller PDF", description: "Retire mot de passe et restrictions d'un PDF.", icon: Unlock, color: "text-emerald", category: "Signer et protéger" },
  { id: "proteger", name: "Protéger PDF", description: "Chiffre un PDF en AES-256 avec un mot de passe.", icon: Lock, color: "text-bright-red", category: "Signer et protéger" },
  { id: "signer-certificat", name: "Signature par certificat", description: "Signe un PDF avec votre certificat .p12/.pfx ou de test.", icon: FileKey, color: "text-trust-blue", category: "Signer et protéger" },
  { id: "verifier-signature", name: "Vérifier une signature", description: "Contrôle les signatures numériques d'un PDF.", icon: BadgeCheck, color: "text-emerald", category: "Signer et protéger" },
  { id: "organiser", name: "Organiser PDF", description: "Réordonne les pages selon la liste que vous donnez.", icon: FileArchive, color: "text-trust-blue", category: "Organiser" },
  { id: "reparer", name: "Réparer PDF", description: "Reconstruit la structure d'un PDF endommagé.", icon: FileArchive, color: "text-bright-red", category: "Organiser" },
  { id: "numeros", name: "Numéros de pages", description: "Numérote les pages : position, format et départ au choix.", icon: FileText, color: "text-slate-text", category: "Modifier" },
  { id: "ocr", name: "OCR PDF", description: "Reconnaît le texte d'un scan et le rend cherchable.", icon: ScanText, color: "text-trust-blue", category: "Scanner et images" },
  { id: "image-compresser", name: "Compresser une image", description: "Allège une image en la réenregistrant en JPG.", icon: ImageDown, color: "text-emerald", category: "Scanner et images" },
  { id: "numeriser", name: "Photos en PDF", description: "Réunit des photos de documents en un seul PDF.", icon: Scan, color: "text-trust-blue", category: "Scanner et images" },
  { id: "comparer-visuel", name: "Comparaison visuelle", description: "Surligne les différences de rendu entre deux PDF.", icon: Diff, color: "text-trust-blue", category: "Analyser et extraire" },
  { id: "comparer", name: "Comparer PDF", description: "Liste les lignes de texte ajoutées ou supprimées.", icon: GitCompare, color: "text-trust-blue", category: "Analyser et extraire" },
  { id: "censurer", name: "Censurer PDF", description: "Supprime du texte les mots indiqués et les noircit.", icon: Eraser, color: "text-bright-red", category: "Signer et protéger" },
  { id: "rogner", name: "Rogner PDF", description: "Masque une marge égale sur chaque bord des pages.", icon: Crop, color: "text-trust-blue", category: "Modifier" },
  { id: "purge-adn", name: "Purge des métadonnées", description: "Efface auteur, titre, dates, logiciel et paquet XMP.", icon: Fingerprint, color: "text-bright-red", category: "Signer et protéger" },
  { id: "analyse-structure", name: "Analyse de structure", description: "Compte mots et pages, repère les titres par leur taille.", icon: BrainCircuit, color: "text-trust-blue", category: "Analyser et extraire" },

  // ===== Nouveaux outils =====
  { id: "extraire-pages", name: "Extraire des pages", description: "Crée un PDF avec les seules pages que vous indiquez.", icon: FilePlus, color: "text-trust-blue", category: "Organiser" },
  { id: "supprimer-pages", name: "Supprimer des pages", description: "Retire du PDF les pages que vous indiquez.", icon: FileMinus, color: "text-bright-red", category: "Organiser" },
  { id: "inverser-pages", name: "Inverser l'ordre", description: "Range les pages de la dernière à la première.", icon: ArrowUpDown, color: "text-trust-blue", category: "Organiser" },
  { id: "entrelacer", name: "Entrelacer recto/verso", description: "Alterne les pages de deux scans, rectos et versos.", icon: Layers, color: "text-emerald", category: "Organiser" },
  { id: "n-up", name: "Pages par feuille (N-up)", description: "Place de 2 à 16 pages sur chaque feuille A4.", icon: LayoutGrid, color: "text-trust-blue", category: "Organiser" },
  { id: "redimensionner", name: "Redimensionner", description: "Met les pages au format A4, A3, A5, Letter ou autre.", icon: Maximize2, color: "text-trust-blue", category: "Organiser" },
  { id: "pdf-texte", name: "PDF en texte", description: "Extrait le texte d'un PDF dans un fichier .txt.", icon: FileType2, color: "text-slate-text", category: "Convertir" },
  { id: "texte-pdf", name: "Texte en PDF", description: "Met en page un fichier .txt dans un PDF.", icon: FileText, color: "text-slate-text", category: "Convertir" },
  { id: "markdown-pdf", name: "Markdown en PDF", description: "Met en page titres, paragraphes et listes Markdown.", icon: FileCode, color: "text-trust-blue", category: "Convertir" },
  { id: "csv-pdf", name: "CSV en PDF", description: "Présente un fichier CSV en tableau dans un PDF paysage.", icon: Table2, color: "text-emerald", category: "Convertir" },
  { id: "facture-devis", name: "Créer une facture ou un devis", description: "Mentions françaises, TVA et format Factur-X en option.", icon: ReceiptText, color: "text-trust-blue", category: "Modifier" },
  { id: "signets", name: "Signets", description: "Crée et modifie le plan (signets) d'un PDF.", icon: ListTree, color: "text-trust-blue", category: "Modifier" },
  { id: "publipostage", name: "Publipostage", description: "Un formulaire PDF rempli par ligne d'un tableau CSV.", icon: Mails, color: "text-emerald", category: "Modifier" },
  { id: "aplatir-formulaire", name: "Aplatir un formulaire", description: "Fige les champs remplis : ils ne sont plus modifiables.", icon: ListChecks, color: "text-trust-blue", category: "Modifier" },
  { id: "niveaux-gris", name: "Niveaux de gris", description: "Convertit les pages en images grises, texte non copiable.", icon: Contrast, color: "text-slate-text", category: "Modifier" },
  { id: "entete-pied", name: "En-tête et pied de page", description: "Ajoute un texte en haut ou en bas des pages.", icon: Heading, color: "text-trust-blue", category: "Modifier" },
  { id: "tampon", name: "Tampon", description: "Appose APPROUVÉ, PAYÉ, CONFIDENTIEL ou votre texte.", icon: Stamp, color: "text-bright-red", category: "Modifier" },
  { id: "extraire-liens", name: "Extraire les liens", description: "Liste les liens cliquables du PDF, page par page.", icon: Link2, color: "text-trust-blue", category: "Analyser et extraire" },
  { id: "accessibilite", name: "Contrôle d'accessibilité", description: "Vérifie balisage, langue, titre et textes alternatifs.", icon: Accessibility, color: "text-trust-blue", category: "Analyser et extraire" },
  { id: "infos-pdf", name: "Infos du document", description: "Affiche pages, formats, auteur, dates et protection.", icon: Info, color: "text-slate-text", category: "Analyser et extraire" },
  { id: "empreinte", name: "Empreinte SHA-256", description: "Calcule l'empreinte d'un fichier pour le vérifier.", icon: ShieldCheck, color: "text-emerald", category: "Signer et protéger" },
  { id: "censurer-zones", name: "Censurer des zones", description: "Efface ce que couvrent les zones tracées sur les pages.", icon: SquareDashed, color: "text-bright-red", category: "Signer et protéger" },
  { id: "anonymiser-rgpd", name: "Masquer les données personnelles", description: "Caviarde courriels, téléphones, IBAN et n° de sécu.", icon: UserX, color: "text-bright-red", category: "Signer et protéger" },
  { id: "detecter-langue", name: "Détecter la langue", description: "Estime la langue principale du texte d'un PDF.", icon: Languages, color: "text-trust-blue", category: "Analyser et extraire" },
  { id: "qr-code", name: "Générateur de QR code", description: "Crée un QR code en PNG ou SVG, couleurs au choix.", icon: QrCode, color: "text-trust-blue", category: "Scanner et images" },
  { id: "pdf-test", name: "PDF de test", description: "Génère un PDF factice du nombre de pages voulu.", icon: FlaskConical, color: "text-slate-text", category: "Analyser et extraire" },

  // ===== Vague 2 =====
  { id: "image-convertir", name: "Convertir une image", description: "Convertit une image en JPG, PNG ou WebP.", icon: ImageIcon, color: "text-trust-blue", category: "Scanner et images" },
  { id: "heic-jpg", name: "HEIC en JPG", description: "Convertit une photo HEIC d'iPhone en JPG.", icon: Images, color: "text-bright-red", category: "Scanner et images" },
  { id: "pdf-markdown", name: "PDF en Markdown", description: "Exporte le texte en .md, titres devinés par la taille.", icon: FileDown, color: "text-slate-text", category: "Convertir" },
  { id: "extraire-tableaux", name: "Texte en colonnes (CSV)", description: "Exporte le texte en CSV, colonnes selon la position.", icon: Table, color: "text-emerald", category: "Analyser et extraire" },
  { id: "extraire-images", name: "Extraire les images", description: "Récupère les images du PDF en PNG, dans une archive ZIP.", icon: Images, color: "text-trust-blue", category: "Analyser et extraire" },
  { id: "pieces-jointes", name: "Extraire les pièces jointes", description: "Récupère les fichiers joints au PDF dans un ZIP.", icon: Paperclip, color: "text-slate-text", category: "Analyser et extraire" },
  { id: "lire-qr", name: "Lire un QR code", description: "Décode le QR code d'une image ou des pages d'un PDF.", icon: ScanLine, color: "text-trust-blue", category: "Scanner et images" },
  { id: "redresser", name: "Redresser les scans", description: "Corrige l'inclinaison des pages numérisées de travers.", icon: RotateCcwSquare, color: "text-trust-blue", category: "Scanner et images" },
  { id: "livret", name: "Imposition livret", description: "Ordonne les pages pour imprimer, plier et agrafer.", icon: BookOpen, color: "text-trust-blue", category: "Organiser" },
  { id: "bates", name: "Numérotation Bates", description: "Numérote chaque page avec préfixe et zéros de tête.", icon: Hash, color: "text-bright-red", category: "Modifier" },
  { id: "inverser-couleurs", name: "Mode nuit (inverser)", description: "Inverse les couleurs ; les pages deviennent des images.", icon: Moon, color: "text-slate-text", category: "Modifier" },
  { id: "scanner-camera", name: "Scanner avec la caméra", description: "Photographie des pages et les réunit en PDF.", icon: Camera, color: "text-trust-blue", category: "Scanner et images" },

  // ===== Vague 3 =====
  { id: "epub-pdf", name: "EPUB en PDF", description: "Met en page un livre EPUB, sommaire repris en signets.", icon: BookText, color: "text-trust-blue", category: "Convertir" },
  { id: "pdf-html", name: "PDF en HTML ou EPUB", description: "Texte réagençable : page web, livre EPUB ou JSON.", icon: Globe, color: "text-slate-text", category: "Convertir" },
  { id: "json-pdf", name: "JSON en PDF", description: "Met en page un fichier JSON indenté dans un PDF.", icon: Braces, color: "text-slate-text", category: "Convertir" },
  { id: "page-blanche", name: "Ajouter une page blanche", description: "Insère des pages blanches à l'endroit choisi.", icon: FilePlus2, color: "text-trust-blue", category: "Organiser" },
  { id: "dupliquer-pages", name: "Dupliquer des pages", description: "Répète les pages indiquées, une ou plusieurs fois.", icon: Copy, color: "text-trust-blue", category: "Organiser" },
  { id: "image-pivoter", name: "Pivoter une image", description: "Fait pivoter une image de 90°, 180° ou 270°.", icon: RefreshCw, color: "text-emerald", category: "Scanner et images" },
  { id: "diviser-taille", name: "Diviser par taille", description: "Découpe un PDF en parties d'un poids maximal (ZIP).", icon: SplitSquareHorizontal, color: "text-bright-red", category: "Organiser" },
  { id: "pages-paires-impaires", name: "Pages paires / impaires", description: "Extrait les pages paires ou les pages impaires.", icon: Rows3, color: "text-trust-blue", category: "Organiser" },

  // ===== Vague 4 =====
  { id: "pages-blanches", name: "Retirer les pages vides", description: "Supprime les pages sans contenu (hors scans blancs).", icon: FileX2, color: "text-bright-red", category: "Organiser" },
  { id: "metadonnees", name: "Modifier les métadonnées", description: "Change le titre, l'auteur, le sujet et les mots-clés.", icon: Tags, color: "text-trust-blue", category: "Modifier" },
  { id: "supprimer-annotations", name: "Retirer les annotations", description: "Enlève commentaires, surlignages ou liens cliquables.", icon: MessageSquareOff, color: "text-bright-red", category: "Modifier" },
  { id: "couper-pages", name: "Couper les pages en deux", description: "Sépare chaque double page scannée en deux pages.", icon: Columns2, color: "text-trust-blue", category: "Scanner et images" },
  { id: "filigrane-image", name: "Filigrane image", description: "Appose un logo ou une image sur les pages d'un PDF.", icon: ImagePlus, color: "text-slate-text", category: "Modifier" },
  { id: "ajouter-marges", name: "Ajouter des marges", description: "Agrandit les pages d'une marge blanche, en millimètres.", icon: Frame, color: "text-trust-blue", category: "Modifier" },
];
