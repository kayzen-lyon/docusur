import type { ToolConfig } from './types';

export const toolConfigs: Record<string, ToolConfig> = {
  fusionner: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 20, available: true },
  diviser: { accept: '.pdf', multiple: false, available: true },
  compresser: {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'level', label: 'Niveau de compression', choices: [
      { value: 'sans-perte', label: 'Sans perte — texte et liens conservés (recommandé)' },
      { value: 'leger', label: 'Image, haute qualité — le texte devient une image' },
      { value: 'recommande', label: 'Image, équilibré — le texte devient une image' },
      { value: 'extreme', label: 'Image, poids minimal — le texte devient une image' },
    ], defaultValue: 'sans-perte' }]
  },
  pivoter: {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'angle', label: 'Angle de rotation', choices: [
      { value: '90', label: '90° horaire' }, { value: '180', label: '180°' }, { value: '270', label: '270° (90° anti-horaire)' }
    ], defaultValue: '90' }]
  },
  organiser: { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'order', label: 'Ordre des pages', placeholder: 'Ex: 3,1,2,5,4 (numéros séparés par des virgules)' }]
  },
  reparer: { accept: '.pdf', multiple: false, available: true },
  numeros: {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'position', label: 'Position', choices: [
      { value: 'bottom-center', label: 'Bas centre' }, { value: 'bottom-right', label: 'Bas droite' }, { value: 'bottom-left', label: 'Bas gauche' }
    ], defaultValue: 'bottom-center' }]
  },
  filigrane: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'text', label: 'Texte du filigrane', placeholder: 'CONFIDENTIEL', required: true },
      { type: 'number', key: 'opacity', label: 'Opacité (%)', min: 5, max: 80, defaultValue: 30 }
    ]
  },
  modifier: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'text', label: 'Texte à ajouter', placeholder: 'Votre texte ici', required: true },
      { type: 'number', key: 'page', label: 'Page (1 = première)', min: 1, max: 9999, defaultValue: 1 },
      { type: 'number', key: 'x', label: 'Position X (pt)', min: 0, max: 1000, defaultValue: 50 },
      { type: 'number', key: 'y', label: 'Position Y (pt)', min: 0, max: 1000, defaultValue: 50 }
    ]
  },
  signer: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'name', label: 'Nom du signataire', placeholder: 'Jean Dupont', required: true },
      { type: 'number', key: 'page', label: 'Page', min: 1, max: 9999, defaultValue: 1 }
    ]
  },
  rogner: {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'number', key: 'margin', label: 'Marge à rogner (pt)', min: 0, max: 200, defaultValue: 50 }]
  },
  censurer: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'searchText', label: 'Texte(s) à censurer', placeholder: 'Séparez plusieurs termes par des virgules', required: true }
    ]
  },
  proteger: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'password', key: 'password', label: 'Mot de passe', placeholder: 'Mot de passe de protection', required: true }
    ]
  },
  deverrouiller: {
    accept: '.pdf,.enc', multiple: false, available: true,
    options: [
      { type: 'password', key: 'password', label: 'Mot de passe', placeholder: 'Mot de passe du fichier', required: true }
    ]
  },
  'purge-adn': { accept: '.pdf', multiple: false, available: true },
  'pdf-jpg': { accept: '.pdf', multiple: false, available: true },
  'jpg-pdf': { accept: '.jpg,.jpeg,.png,.webp,.bmp', multiple: true, minFiles: 1, maxFiles: 50, available: true },
  'pdf-word': { accept: '.pdf', multiple: false, available: true },
  'pdf-ppt': { accept: '.pdf', multiple: false, available: true },
  'pdf-excel': { accept: '.pdf', multiple: false, available: true },
  'word-pdf': { accept: '.docx', multiple: false, available: true },
  'ppt-pdf': { accept: '.pptx', multiple: false, available: true },
  'excel-pdf': { accept: '.xlsx,.xls,.csv', multiple: false, available: true },
  'html-pdf': { accept: '.html,.htm', multiple: false, available: true },
  ocr: { accept: '.pdf,.jpg,.jpeg,.png', multiple: false, available: true },
  comparer: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 2, available: true },
  numeriser: { accept: '.jpg,.jpeg,.png,.webp', multiple: true, minFiles: 1, maxFiles: 20, available: true },
  'analyse-structure': { accept: '.pdf', multiple: false, available: true },

  // ===== Nouveaux outils =====
  'extraire-pages': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'pages', label: 'Pages à extraire', placeholder: 'Ex: 1, 3, 5-9', required: true }] },
  'supprimer-pages': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'pages', label: 'Pages à supprimer', placeholder: 'Ex: 2, 5-6', required: true }] },
  'inverser-pages': { accept: '.pdf', multiple: false, available: true },
  entrelacer: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 2, available: true },
  'n-up': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'per', label: 'Pages par feuille', choices: [
      { value: '2', label: '2 pages (paysage)' }, { value: '4', label: '4 pages (portrait)' }
    ], defaultValue: '2' }] },
  redimensionner: { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'format', label: 'Format cible', choices: [
      { value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter (US)' }, { value: 'a3', label: 'A3' }, { value: 'a5', label: 'A5' }
    ], defaultValue: 'a4' }] },
  'pdf-texte': { accept: '.pdf', multiple: false, available: true },
  'texte-pdf': { accept: '.txt', multiple: false, available: true },
  'markdown-pdf': { accept: '.md,.markdown,.txt', multiple: false, available: true },
  'csv-pdf': { accept: '.csv', multiple: false, available: true },
  'aplatir-formulaire': { accept: '.pdf', multiple: false, available: true },
  'niveaux-gris': { accept: '.pdf', multiple: false, available: true },
  'entete-pied': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'header', label: 'En-tête (haut de page)', placeholder: 'Optionnel' },
      { type: 'text', key: 'footer', label: 'Pied de page (bas de page)', placeholder: 'Optionnel' },
    ] },
  tampon: { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'preset', label: 'Tampon prédéfini', choices: [
        { value: 'APPROUVÉ', label: 'APPROUVÉ' }, { value: 'REFUSÉ', label: 'REFUSÉ' },
        { value: 'CONFIDENTIEL', label: 'CONFIDENTIEL' }, { value: 'PAYÉ', label: 'PAYÉ' },
        { value: 'BROUILLON', label: 'BROUILLON' }, { value: 'custom', label: 'Personnalisé…' },
      ], defaultValue: 'APPROUVÉ' },
      { type: 'text', key: 'text', label: 'Texte personnalisé (si « Personnalisé »)', placeholder: 'Votre texte' },
    ] },
  'extraire-liens': { accept: '.pdf', multiple: false, available: true },
  'infos-pdf': { accept: '.pdf', multiple: false, available: true },
  empreinte: { accept: '', multiple: false, available: true },
  'anonymiser-rgpd': { accept: '.pdf', multiple: false, available: true },
  'detecter-langue': { accept: '.pdf', multiple: false, available: true },
  'qr-code': { accept: '', multiple: false, available: true, noInput: true,
    options: [{ type: 'text', key: 'text', label: 'Texte ou URL du QR code', placeholder: 'https://…', required: true }] },
  'pdf-test': { accept: '', multiple: false, available: true, noInput: true,
    options: [{ type: 'number', key: 'pages', label: 'Nombre de pages', min: 1, max: 500, defaultValue: 5 }] },

  // ===== Vague 2 =====
  'image-compresser': { accept: '.jpg,.jpeg,.png,.webp', multiple: false, available: true,
    options: [{ type: 'number', key: 'quality', label: 'Qualité (%)', min: 10, max: 95, defaultValue: 70 }] },
  'image-convertir': { accept: '.jpg,.jpeg,.png,.webp,.bmp', multiple: false, available: true,
    options: [{ type: 'select', key: 'format', label: 'Format de sortie', choices: [
      { value: 'webp', label: 'WebP (léger)' }, { value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG' }
    ], defaultValue: 'webp' }] },
  'heic-jpg': { accept: '.heic,.heif', multiple: false, available: true },
  'pdf-markdown': { accept: '.pdf', multiple: false, available: true },
  'extraire-tableaux': { accept: '.pdf', multiple: false, available: true },
  'extraire-images': { accept: '.pdf', multiple: false, available: true },
  'pieces-jointes': { accept: '.pdf', multiple: false, available: true },
  'lire-qr': { accept: '.pdf,.jpg,.jpeg,.png,.webp', multiple: false, available: true },
  livret: { accept: '.pdf', multiple: false, available: true },
  bates: { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'prefix', label: 'Préfixe', placeholder: 'Ex: DOC-' },
      { type: 'number', key: 'start', label: 'Numéro de départ', min: 0, max: 999999, defaultValue: 1 },
      { type: 'number', key: 'pad', label: 'Chiffres (remplissage)', min: 1, max: 10, defaultValue: 6 },
    ] },
  'inverser-couleurs': { accept: '.pdf', multiple: false, available: true },
  'signature-manuscrite': {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'signature', key: 'signature', label: 'Votre signature', required: true },
      { type: 'select', key: 'position', label: 'Position', choices: [
        { value: 'bottom-right', label: 'Bas droite' }, { value: 'bottom-center', label: 'Bas centre' },
        { value: 'bottom-left', label: 'Bas gauche' }, { value: 'top-right', label: 'Haut droite' }, { value: 'top-left', label: 'Haut gauche' },
      ], defaultValue: 'bottom-right' },
      { type: 'number', key: 'page', label: 'Page', min: 1, max: 9999, defaultValue: 1 },
      { type: 'number', key: 'width', label: 'Largeur (pt)', min: 60, max: 400, defaultValue: 180 },
    ]
  },
  // Le scanner caméra a un flux personnalisé (composant CameraScanner) : pas de config d'upload standard.
  'scanner-camera': { accept: '.jpg,.jpeg,.png', multiple: true, available: true, noInput: true },

  // ===== Vague 3 =====
  'json-pdf': { accept: '.json', multiple: false, available: true },
  'page-blanche': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'number', key: 'position', label: 'Insérer après la page (0 = au début)', min: 0, max: 9999, defaultValue: 0 }] },
  'dupliquer-pages': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'pages', label: 'Pages à dupliquer', placeholder: 'Ex: 1, 3', required: true }] },
  'image-pivoter': { accept: '.jpg,.jpeg,.png,.webp', multiple: false, available: true,
    options: [{ type: 'select', key: 'angle', label: 'Rotation', choices: [
      { value: '90', label: '90° horaire' }, { value: '180', label: '180°' }, { value: '270', label: '270°' }
    ], defaultValue: '90' }] },
  'diviser-taille': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'number', key: 'maxMb', label: 'Taille max par partie (Mo)', min: 1, max: 100, defaultValue: 5 }] },
  'pages-paires-impaires': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'which', label: 'Extraire les pages', choices: [
      { value: 'impaires', label: 'Impaires (1, 3, 5…)' }, { value: 'paires', label: 'Paires (2, 4, 6…)' }
    ], defaultValue: 'impaires' }] },
  // Flux personnalisé (composant PdfEditor)
  'editeur-pdf': { accept: '.pdf', multiple: false, available: true, noInput: true },
};
