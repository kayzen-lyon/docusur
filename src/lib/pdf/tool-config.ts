import type { ToolConfig, ToolOption } from './types';

// ───────────── Options réutilisées par plusieurs outils ─────────────

/** Sélection de pages facultative : vide = toutes les pages. */
const pagesOption = (label = 'Pages concernées'): ToolOption => ({
  type: 'text', key: 'pages', label,
  placeholder: 'Toutes les pages',
  hint: 'Laissez vide pour toutes les pages, ou écrivez par exemple « 1, 3, 5-9 » (« 4- » : de la page 4 à la fin).',
});

const CORNERS = [
  { value: 'bottom-center', label: 'Bas, centré' }, { value: 'bottom-right', label: 'Bas, à droite' },
  { value: 'bottom-left', label: 'Bas, à gauche' }, { value: 'top-center', label: 'Haut, centré' },
  { value: 'top-right', label: 'Haut, à droite' }, { value: 'top-left', label: 'Haut, à gauche' },
];
const CORNERS_AND_CENTER = [{ value: 'center', label: 'Centre de la page' }, ...CORNERS];

const PAPER_CHOICES = [
  { value: 'a4', label: 'A4 (210 × 297 mm)' }, { value: 'a3', label: 'A3 (297 × 420 mm)' },
  { value: 'a5', label: 'A5 (148 × 210 mm)' }, { value: 'a6', label: 'A6 (105 × 148 mm)' },
  { value: 'b5', label: 'B5 (176 × 250 mm)' }, { value: 'letter', label: 'Letter US (216 × 279 mm)' },
  { value: 'legal', label: 'Legal US (216 × 356 mm)' }, { value: 'tabloid', label: 'Tabloid US (279 × 432 mm)' },
];

const ORIENTATION_CHOICES = [
  { value: 'auto', label: 'Automatique (selon le contenu)' },
  { value: 'portrait', label: 'Portrait' }, { value: 'paysage', label: 'Paysage' },
];

export const toolConfigs: Record<string, ToolConfig> = {
  fusionner: {
    accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 20, available: true,
    options: [
      { type: 'checkbox', key: 'bookmarks', label: 'Créer un signet par fichier', defaultValue: 'non',
        hint: 'Chaque document fusionné devient une entrée du volet des signets, à son nom.' },
      { type: 'select', key: 'separator', label: 'Entre deux documents', choices: [
        { value: 'aucune', label: 'Rien : les pages s\'enchaînent' },
        { value: 'blanche', label: 'Insérer une page blanche' },
        { value: 'recto-verso', label: 'Recto verso : chaque document commence sur une page impaire' },
      ], defaultValue: 'aucune' },
    ],
  },
  diviser: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'mode', label: 'Découpage', choices: [
        { value: 'pages', label: 'Un fichier par page' },
        { value: 'every', label: 'Un fichier toutes les N pages' },
        { value: 'ranges', label: 'Un fichier par plage de pages' },
      ], defaultValue: 'pages' },
      { type: 'number', key: 'every', label: 'Nombre de pages par fichier', min: 1, max: 9999, defaultValue: 2,
        showIf: { key: 'mode', equals: ['every'] } },
      { type: 'text', key: 'ranges', label: 'Plages de pages', placeholder: 'Ex. : 1-3, 4-10, 11-',
        hint: 'Chaque élément séparé par une virgule devient un fichier.',
        showIf: { key: 'mode', equals: ['ranges'] } },
    ],
  },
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
    options: [
      { type: 'select', key: 'angle', label: 'Angle de rotation', choices: [
        { value: '90', label: '90° horaire' }, { value: '180', label: '180°' }, { value: '270', label: '270° (90° anti-horaire)' }
      ], defaultValue: '90' },
      pagesOption('Pages à pivoter'),
    ]
  },
  organiser: { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'order', label: 'Nouvel ordre des pages', placeholder: 'Ex. : 3, 1, 2, 5-8', required: true,
      hint: 'Les pages non citées sont retirées. « 5-1 » inverse les pages 1 à 5 ; une page peut être citée deux fois.' }]
  },
  reparer: { accept: '.pdf', multiple: false, available: true },
  numeros: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'position', label: 'Position', choices: CORNERS, defaultValue: 'bottom-center' },
      { type: 'select', key: 'format', label: 'Format', choices: [
        { value: 'n-total', label: '1 / 12' }, { value: 'page-n-sur-total', label: 'Page 1 sur 12' },
        { value: 'page-n', label: 'Page 1' }, { value: 'n', label: '1' }, { value: 'tirets', label: '- 1 -' },
      ], defaultValue: 'n-total' },
      { type: 'number', key: 'start', label: 'Premier numéro', min: 0, max: 999999, defaultValue: 1 },
      { type: 'number', key: 'size', label: 'Taille du texte (pt)', min: 6, max: 36, defaultValue: 10 },
      { type: 'number', key: 'margin', label: 'Distance au bord (pt)', min: 5, max: 200, defaultValue: 30 },
      pagesOption('Pages à numéroter'),
    ]
  },
  filigrane: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'text', label: 'Texte du filigrane', placeholder: 'CONFIDENTIEL', required: true },
      { type: 'select', key: 'repeat', label: 'Disposition', choices: [
        { value: 'centre', label: 'Une fois, au centre' }, { value: 'mosaique', label: 'Répété sur toute la page' },
      ], defaultValue: 'centre' },
      { type: 'range', key: 'opacity', label: 'Opacité', min: 5, max: 80, step: 5, unit: '%', defaultValue: 30 },
      { type: 'range', key: 'angle', label: 'Inclinaison', min: -90, max: 90, step: 5, unit: '°', defaultValue: 45 },
      { type: 'number', key: 'size', label: 'Taille du texte (pt)', min: 0, max: 300, defaultValue: 0,
        hint: '0 : taille ajustée automatiquement à la page.' },
      { type: 'color', key: 'color', label: 'Couleur', defaultValue: '#b3b3b3' },
      pagesOption(),
    ]
  },
  modifier: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'text', label: 'Texte à ajouter', placeholder: 'Votre texte ici', required: true, sensitive: true },
      { type: 'number', key: 'page', label: 'Page (1 = première)', min: 1, max: 9999, defaultValue: 1 },
      { type: 'number', key: 'x', label: 'Distance depuis le bord gauche (pt)', min: 0, max: 5000, defaultValue: 50 },
      { type: 'number', key: 'y', label: 'Distance depuis le haut (pt)', min: 0, max: 5000, defaultValue: 50,
        hint: '72 pt = 2,54 cm. Une page A4 mesure 595 × 842 pt.' },
      { type: 'number', key: 'size', label: 'Taille du texte (pt)', min: 6, max: 96, defaultValue: 14 },
      { type: 'color', key: 'color', label: 'Couleur du texte', defaultValue: '#000000' },
    ]
  },
  signer: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'name', label: 'Nom du signataire', placeholder: 'Jean Dupont', required: true, sensitive: true },
      { type: 'number', key: 'page', label: 'Page', min: 1, max: 9999, defaultValue: 1 }
    ]
  },
  rogner: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'number', key: 'margin', label: 'Marge à rogner sur chaque bord (pt)', min: 0, max: 2000, defaultValue: 50,
        hint: '72 pt = 2,54 cm.' },
      pagesOption('Pages à rogner'),
    ]
  },
  censurer: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'searchText', label: 'Texte(s) à censurer', placeholder: 'Séparez plusieurs termes par des virgules', required: true, sensitive: true,
        hint: 'Chaque occurrence est supprimée du texte et remplacée par un bloc noir. Ne fonctionne pas sur un PDF numérisé.' }
    ]
  },
  'censurer-zones': { accept: '.pdf', multiple: false, available: true, noInput: true, opensFile: true },
  'verifier-signature': { accept: '.pdf', multiple: false, available: true },
  'signer-certificat': {
    accept: '.pdf,.p12,.pfx', multiple: true, minFiles: 1, maxFiles: 2, available: true,
    options: [
      { type: 'select', key: 'certSource', label: 'Certificat', defaultValue: 'fichier',
        choices: [{ value: 'fichier', label: 'Mon certificat (.p12 / .pfx)' }, { value: 'auto', label: 'Certificat de test auto-signé' }],
        hint: 'Déposez le PDF et, avec votre certificat, le fichier .p12 ou .pfx. Rien n\'est envoyé : la signature est calculée sur votre appareil.' },
      { type: 'password', key: 'password', label: 'Mot de passe du certificat', showIf: { key: 'certSource', equals: ['fichier'] } },
      { type: 'text', key: 'commonName', label: 'Nom du signataire', placeholder: 'Jean Dupont', required: true, sensitive: true,
        showIf: { key: 'certSource', equals: ['auto'] },
        hint: 'Pour essayer : Acrobat affichera « identité inconnue » et ce certificat n\'a pas de valeur juridique.' },
      { type: 'text', key: 'reason', label: 'Motif (facultatif)', placeholder: 'Bon pour accord', sensitive: true },
      { type: 'text', key: 'location', label: 'Lieu (facultatif)', placeholder: 'Lyon', sensitive: true },
      { type: 'text', key: 'contact', label: 'Contact (facultatif)', placeholder: 'adresse e-mail ou téléphone', sensitive: true },
      { type: 'checkbox', key: 'visible', label: 'Afficher la signature sur une page', defaultValue: 'non' },
      { type: 'number', key: 'page', label: 'Page', min: 1, max: 9999, defaultValue: 1, showIf: { key: 'visible', equals: ['oui'] } },
      { type: 'select', key: 'position', label: 'Position', choices: CORNERS_AND_CENTER, defaultValue: 'bottom-right',
        showIf: { key: 'visible', equals: ['oui'] } },
    ] },
  proteger: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'password', key: 'password', label: 'Mot de passe d\'ouverture', placeholder: 'Demandé pour ouvrir le PDF', required: true, strength: true },
      { type: 'password', key: 'ownerPassword', label: 'Mot de passe propriétaire (facultatif)', placeholder: 'Différent du mot de passe d\'ouverture',
        hint: 'Nécessaire uniquement pour interdire l\'impression, la copie ou la modification ci-dessous.' },
      { type: 'checkbox', key: 'allowPrint', label: 'Autoriser l\'impression', defaultValue: 'oui' },
      { type: 'checkbox', key: 'allowCopy', label: 'Autoriser la copie du texte', defaultValue: 'oui' },
      { type: 'checkbox', key: 'allowModify', label: 'Autoriser la modification', defaultValue: 'oui',
        hint: 'Le respect de ces restrictions dépend du lecteur PDF : seul le mot de passe d\'ouverture protège réellement le contenu.' },
    ]
  },
  deverrouiller: {
    accept: '.pdf,.enc', multiple: false, available: true,
    options: [
      { type: 'password', key: 'password', label: 'Mot de passe', placeholder: 'Mot de passe du fichier',
        hint: 'Laissez vide si le PDF s\'ouvre sans mot de passe mais interdit l\'impression ou la copie.' }
    ]
  },
  'purge-adn': { accept: '.pdf', multiple: false, available: true },
  'pdf-jpg': {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'format', label: 'Format d\'image', choices: [
        { value: 'jpg', label: 'JPG — léger, idéal pour les photos' }, { value: 'png', label: 'PNG — sans perte, idéal pour le texte' },
      ], defaultValue: 'jpg' },
      { type: 'select', key: 'dpi', label: 'Résolution', choices: [
        { value: '72', label: '72 ppp — écran, fichiers légers' }, { value: '150', label: '150 ppp — bon compromis' },
        { value: '300', label: '300 ppp — impression' },
      ], defaultValue: '150' },
      { type: 'range', key: 'quality', label: 'Qualité JPG', min: 30, max: 100, step: 5, unit: '%', defaultValue: 90,
        showIf: { key: 'format', equals: ['jpg'] } },
      pagesOption('Pages à convertir'),
    ]
  },
  'jpg-pdf': {
    accept: '.jpg,.jpeg,.png,.webp,.bmp', multiple: true, minFiles: 1, maxFiles: 50, available: true,
    options: [
      { type: 'select', key: 'format', label: 'Format des pages', choices: [
        { value: 'fit', label: 'Ajusté à chaque image' }, ...PAPER_CHOICES.slice(0, 3), PAPER_CHOICES[5],
      ], defaultValue: 'fit' },
      { type: 'select', key: 'orientation', label: 'Orientation', choices: ORIENTATION_CHOICES, defaultValue: 'auto',
        showIf: { key: 'format', equals: ['a4', 'a3', 'a5', 'letter'] } },
      { type: 'number', key: 'margin', label: 'Marge autour de l\'image (pt)', min: 0, max: 200, defaultValue: 0 },
    ]
  },
  'pdf-word': {
    accept: '.pdf',
    multiple: false,
    available: true,
    limitation:
      "Conservés : le texte complet dans l'ordre de lecture, les paragraphes, les titres (styles Titre 1 à 3), les polices (famille, taille, gras, italique, couleur), les alignements et retraits, les colonnes simples (deux colonnes), les tableaux reconnus par l'alignement du texte (avec leurs bordures si le PDF en trace), les images incorporées, les en-têtes et pieds de page répétés, le format de chaque page et ses sauts de page. Non conservés : les fonds, formes et dessins vectoriels (graphiques, icônes, encadrés colorés ; un texte clair posé sur un fond sombre passe donc en noir), les cellules fusionnées, les mises en page à plus de deux colonnes, les zones de texte superposées et les formulaires. Les polices absentes de votre poste sont remplacées par une police proche : une page très remplie peut alors déborder sur la suivante. Un PDF numérisé doit d'abord passer par l'OCR.",
  },
  'pdf-ppt': { accept: '.pdf', multiple: false, available: true },
  'pdf-excel': { accept: '.pdf', multiple: false, available: true },
  'word-pdf': { accept: '.docx', multiple: false, available: true },
  'ppt-pdf': { accept: '.pptx', multiple: false, available: true },
  'excel-pdf': { accept: '.xlsx,.xls,.csv', multiple: false, available: true },
  'html-pdf': { accept: '.html,.htm', multiple: false, available: true },
  ocr: { accept: '.pdf,.jpg,.jpeg,.png', multiple: false, available: true,
    options: [{ ...pagesOption('Pages à analyser (PDF uniquement)'),
      hint: 'Laissez vide pour tout le document. La reconnaissance prend plusieurs secondes par page.' }] },
  comparer: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 2, available: true },
  'comparer-visuel': {
    accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 2, available: true,
    options: [
      { type: 'select', key: 'sensitivity', label: 'Sensibilité', defaultValue: 'normale', choices: [
        { value: 'elevee', label: 'Élevée (moindre nuance de couleur)' }, { value: 'normale', label: 'Normale' },
        { value: 'faible', label: 'Faible (changements nets seulement)' },
      ], hint: 'Déposez d\'abord la version d\'origine, puis la version modifiée.' },
      { type: 'select', key: 'pages', label: 'Pages du résultat', defaultValue: 'differences', choices: [
        { value: 'differences', label: 'Seulement les pages qui diffèrent' }, { value: 'toutes', label: 'Toutes les pages' },
      ] },
    ] },
  numeriser: { accept: '.jpg,.jpeg,.png,.webp', multiple: true, minFiles: 1, maxFiles: 20, available: true },
  'analyse-structure': { accept: '.pdf', multiple: false, available: true },

  // ===== Nouveaux outils =====
  'extraire-pages': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'pages', label: 'Pages à extraire', placeholder: 'Ex. : 1, 3, 5-9', required: true }] },
  'supprimer-pages': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'text', key: 'pages', label: 'Pages à supprimer', placeholder: 'Ex. : 2, 5-6', required: true }] },
  'inverser-pages': { accept: '.pdf', multiple: false, available: true },
  entrelacer: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 2, available: true,
    options: [{ type: 'select', key: 'verso', label: 'Ordre des versos (second fichier)', choices: [
      { value: 'inverse', label: 'De la dernière page à la première (pile retournée dans le chargeur)' },
      { value: 'normal', label: 'Dans l\'ordre du fichier' },
    ], defaultValue: 'inverse' }] },
  'n-up': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'per', label: 'Pages par feuille', choices: [
      { value: '2', label: '2 pages (feuille paysage)' }, { value: '4', label: '4 pages (feuille portrait)' },
      { value: '6', label: '6 pages (feuille paysage)' }, { value: '8', label: '8 pages (feuille paysage)' },
      { value: '9', label: '9 pages (feuille portrait)' }, { value: '16', label: '16 pages (feuille portrait)' },
    ], defaultValue: '2' }] },
  redimensionner: { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'format', label: 'Format cible', choices: PAPER_CHOICES, defaultValue: 'a4' },
      { type: 'select', key: 'orientation', label: 'Orientation', choices: ORIENTATION_CHOICES, defaultValue: 'auto' },
    ] },
  'pdf-texte': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'checkbox', key: 'pageMarks', label: 'Indiquer le numéro de page avant chaque page', defaultValue: 'non' }] },
  'texte-pdf': { accept: '.txt', multiple: false, available: true,
    options: [
      { type: 'number', key: 'size', label: 'Taille du texte (pt)', min: 6, max: 36, defaultValue: 11 },
      { type: 'select', key: 'format', label: 'Format des pages', choices: [PAPER_CHOICES[0], PAPER_CHOICES[2], PAPER_CHOICES[5]], defaultValue: 'a4' },
    ] },
  'markdown-pdf': { accept: '.md,.markdown,.txt', multiple: false, available: true },
  'csv-pdf': { accept: '.csv', multiple: false, available: true },
  'aplatir-formulaire': { accept: '.pdf', multiple: false, available: true },
  'niveaux-gris': { accept: '.pdf', multiple: false, available: true },
  'entete-pied': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'header', label: 'En-tête (haut de page)', placeholder: 'Facultatif' },
      { type: 'text', key: 'footer', label: 'Pied de page (bas de page)', placeholder: 'Ex. : {fichier} — page {page} sur {total}',
        hint: 'Variables disponibles : {page}, {total}, {date}, {fichier}.' },
      { type: 'select', key: 'align', label: 'Alignement', choices: [
        { value: 'left', label: 'À gauche' }, { value: 'center', label: 'Centré' }, { value: 'right', label: 'À droite' },
      ], defaultValue: 'left' },
      { type: 'number', key: 'size', label: 'Taille du texte (pt)', min: 6, max: 24, defaultValue: 9 },
      pagesOption(),
    ] },
  tampon: { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'preset', label: 'Tampon', choices: [
        { value: 'APPROUVÉ', label: 'APPROUVÉ' }, { value: 'REFUSÉ', label: 'REFUSÉ' },
        { value: 'CONFIDENTIEL', label: 'CONFIDENTIEL' }, { value: 'PAYÉ', label: 'PAYÉ' },
        { value: 'BROUILLON', label: 'BROUILLON' }, { value: 'COPIE', label: 'COPIE' },
        { value: 'custom', label: 'Texte personnalisé…' },
      ], defaultValue: 'APPROUVÉ' },
      { type: 'text', key: 'text', label: 'Texte personnalisé', placeholder: 'Votre texte',
        showIf: { key: 'preset', equals: ['custom'] } },
      { type: 'select', key: 'position', label: 'Position', choices: CORNERS_AND_CENTER, defaultValue: 'center' },
      pagesOption('Pages à tamponner'),
    ] },
  'extraire-liens': { accept: '.pdf', multiple: false, available: true },
  'infos-pdf': { accept: '.pdf', multiple: false, available: true },
  empreinte: { accept: '', multiple: false, available: true,
    options: [{ type: 'text', key: 'expected', label: 'Empreinte attendue (facultatif)', placeholder: '64 caractères hexadécimaux', sensitive: true,
      hint: 'Si vous la renseignez, l\'outil indique si le fichier lui correspond.' }] },
  'anonymiser-rgpd': { accept: '.pdf', multiple: false, available: true },
  'detecter-langue': { accept: '.pdf', multiple: false, available: true },
  'qr-code': { accept: '', multiple: false, available: true, noInput: true,
    options: [
      { type: 'text', key: 'text', label: 'Texte ou adresse à encoder', placeholder: 'https://…', required: true, sensitive: true },
      { type: 'select', key: 'format', label: 'Format', choices: [
        { value: 'png', label: 'PNG (image)' }, { value: 'svg', label: 'SVG (vectoriel, pour l\'impression)' },
      ], defaultValue: 'png' },
      { type: 'number', key: 'size', label: 'Largeur (px)', min: 128, max: 2048, defaultValue: 800 },
      { type: 'select', key: 'level', label: 'Correction d\'erreur', choices: [
        { value: 'L', label: 'Faible (7 %) — code le moins dense' }, { value: 'M', label: 'Moyenne (15 %)' },
        { value: 'Q', label: 'Élevée (25 %)' }, { value: 'H', label: 'Maximale (30 %) — résiste aux salissures' },
      ], defaultValue: 'M' },
      { type: 'color', key: 'dark', label: 'Couleur du code', defaultValue: '#000000' },
      { type: 'color', key: 'light', label: 'Couleur du fond', defaultValue: '#ffffff',
        hint: 'Gardez un code foncé sur un fond clair pour qu\'il reste lisible.' },
    ] },
  'pdf-test': { accept: '', multiple: false, available: true, noInput: true,
    options: [{ type: 'number', key: 'pages', label: 'Nombre de pages', min: 1, max: 500, defaultValue: 5 }] },

  // ===== Vague 2 =====
  'image-compresser': { accept: '.jpg,.jpeg,.png,.webp', multiple: false, available: true,
    options: [
      { type: 'range', key: 'quality', label: 'Qualité', min: 10, max: 95, step: 5, unit: '%', defaultValue: 70 },
      { type: 'number', key: 'maxWidth', label: 'Largeur maximale (px)', min: 0, max: 20000, defaultValue: 0,
        hint: '0 : dimensions conservées. Le résultat est toujours un JPG (la transparence devient blanche).' },
    ] },
  'image-convertir': { accept: '.jpg,.jpeg,.png,.webp,.bmp', multiple: false, available: true,
    options: [
      { type: 'select', key: 'format', label: 'Format de sortie', choices: [
        { value: 'webp', label: 'WebP (léger)' }, { value: 'jpg', label: 'JPG' }, { value: 'png', label: 'PNG (sans perte)' }
      ], defaultValue: 'webp' },
      { type: 'range', key: 'quality', label: 'Qualité', min: 10, max: 100, step: 2, unit: '%', defaultValue: 92,
        showIf: { key: 'format', equals: ['webp', 'jpg'] } },
    ] },
  'heic-jpg': { accept: '.heic,.heif', multiple: false, available: true,
    options: [{ type: 'range', key: 'quality', label: 'Qualité JPG', min: 10, max: 100, step: 2, unit: '%', defaultValue: 92 }] },
  'pdf-markdown': { accept: '.pdf', multiple: false, available: true },
  accessibilite: { accept: '.pdf', multiple: false, available: true },
  redresser: { accept: '.pdf', multiple: false, available: true },
  'pdf-html': {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'format', label: 'Format', defaultValue: 'html', choices: [
      { value: 'html', label: 'Page web HTML (lisible sur mobile)' }, { value: 'epub', label: 'Livre EPUB (liseuse)' },
      { value: 'json', label: 'JSON (titres et paragraphes, pour un programme)' },
    ], hint: 'Le texte est réagencé : titres devinés d\'après la taille, paragraphes recollés. Les images et tableaux ne sont pas repris.' }],
  },
  'epub-pdf': {
    accept: '.epub', multiple: false, available: true,
    options: [
      { type: 'select', key: 'pageSize', label: 'Format de page', defaultValue: 'a5', choices: [
        { value: 'a5', label: 'A5 (148 × 210 mm)' }, { value: 'a4', label: 'A4 (210 × 297 mm)' },
        { value: 'lettre', label: 'Lettre US' }, { value: 'poche', label: 'Poche (110 × 176 mm)' },
      ] },
      { type: 'range', key: 'fontSize', label: 'Taille du texte', min: 7, max: 24, step: 1, unit: ' pt', defaultValue: 11 },
    ],
  },
  'extraire-tableaux': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'separator', label: 'Séparateur de colonnes', choices: [
      { value: ';', label: 'Point-virgule (Excel en français)' }, { value: ',', label: 'Virgule (standard international)' },
    ], defaultValue: ';' }] },
  'extraire-images': { accept: '.pdf', multiple: false, available: true },
  'pieces-jointes': { accept: '.pdf', multiple: false, available: true },
  'lire-qr': { accept: '.pdf,.jpg,.jpeg,.png,.webp', multiple: false, available: true },
  livret: { accept: '.pdf', multiple: false, available: true },
  bates: { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'prefix', label: 'Préfixe', placeholder: 'Ex. : DOC-', sensitive: true },
      { type: 'number', key: 'start', label: 'Numéro de départ', min: 0, max: 999999, defaultValue: 1 },
      { type: 'number', key: 'pad', label: 'Nombre de chiffres', min: 1, max: 10, defaultValue: 6 },
      { type: 'select', key: 'position', label: 'Position', choices: CORNERS, defaultValue: 'bottom-right' },
    ] },
  'inverser-couleurs': { accept: '.pdf', multiple: false, available: true },
  'signature-manuscrite': {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'signature', key: 'signature', label: 'Votre signature', required: true },
      { type: 'select', key: 'position', label: 'Position', choices: CORNERS_AND_CENTER, defaultValue: 'bottom-right' },
      { type: 'number', key: 'page', label: 'Page', min: 1, max: 9999, defaultValue: 1 },
      { type: 'number', key: 'width', label: 'Largeur (pt)', min: 60, max: 400, defaultValue: 180 },
    ]
  },
  // Le scanner caméra a un flux personnalisé (composant CameraScanner) : pas de config d'upload standard.
  'scanner-camera': { accept: '.jpg,.jpeg,.png', multiple: true, available: true, noInput: true },

  // ===== Vague 3 =====
  'json-pdf': { accept: '.json', multiple: false, available: true },
  'page-blanche': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'number', key: 'position', label: 'Insérer après la page (0 = au début)', min: 0, max: 9999, defaultValue: 0 },
      { type: 'number', key: 'count', label: 'Nombre de pages blanches', min: 1, max: 50, defaultValue: 1 },
    ] },
  'dupliquer-pages': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'pages', label: 'Pages à dupliquer', placeholder: 'Ex. : 1, 3', required: true },
      { type: 'number', key: 'copies', label: 'Copies supplémentaires de chaque page', min: 1, max: 20, defaultValue: 1 },
    ] },
  'image-pivoter': { accept: '.jpg,.jpeg,.png,.webp', multiple: false, available: true,
    options: [{ type: 'select', key: 'angle', label: 'Rotation', choices: [
      { value: '90', label: '90° horaire' }, { value: '180', label: '180°' }, { value: '270', label: '270° (90° anti-horaire)' }
    ], defaultValue: '90' }] },
  'diviser-taille': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'number', key: 'maxMb', label: 'Taille maximale par partie (Mo)', min: 1, max: 100, defaultValue: 5 }] },
  'pages-paires-impaires': { accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'select', key: 'which', label: 'Extraire les pages', choices: [
      { value: 'impaires', label: 'Impaires (1, 3, 5…)' }, { value: 'paires', label: 'Paires (2, 4, 6…)' }
    ], defaultValue: 'impaires' }] },
  // Flux personnalisé (composant PdfEditor)
  'editeur-pdf': { accept: '.pdf', multiple: false, available: true, noInput: true, opensFile: true },
  'remplir-formulaire': { accept: '.pdf', multiple: false, available: true, noInput: true, opensFile: true },
  publipostage: {
    accept: '.pdf,.csv', multiple: true, minFiles: 2, maxFiles: 2, available: true,
    options: [
      { type: 'select', key: 'output', label: 'Résultat', defaultValue: 'zip',
        choices: [{ value: 'zip', label: 'Un PDF par ligne (archive ZIP)' }, { value: 'fusion', label: 'Un seul PDF, documents à la suite' }],
        hint: 'Déposez le formulaire PDF et le CSV : la première ligne du CSV porte le nom des champs à remplir.' },
      { type: 'checkbox', key: 'flatten', label: 'Aplatir les PDF (champs non modifiables)', defaultValue: 'oui',
        showIf: { key: 'output', equals: ['zip'] } },
      { type: 'text', key: 'nameColumn', label: 'Colonne pour nommer les fichiers (facultatif)', placeholder: 'Nom',
        showIf: { key: 'output', equals: ['zip'] }, hint: 'Sinon, les fichiers sont numérotés : 1.pdf, 2.pdf…' },
    ] },
  signets: { accept: '.pdf', multiple: false, available: true, noInput: true, opensFile: true },
  // Flux personnalisé (composant FactureEditor), sans fichier à ouvrir
  'facture-devis': { accept: '', multiple: false, available: true, noInput: true,
    limitation: "La facture électronique (Factur-X) est réservée aux clients professionnels établis en France, avec leur SIREN. DocuSûr n'est pas une plateforme agréée et ne transmet rien : vous déposez le fichier sur la vôtre. L'outil ne tient pas votre numérotation et ne crée pas d'avoir. Relisez les mentions : certains métiers en ont de particulières." },

  // ===== Vague 4 =====
  'pages-blanches': { accept: '.pdf', multiple: false, available: true },
  metadonnees: { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'title', label: 'Titre', placeholder: 'Inchangé si vide', sensitive: true },
      { type: 'text', key: 'author', label: 'Auteur', placeholder: 'Inchangé si vide', sensitive: true },
      { type: 'text', key: 'subject', label: 'Sujet', placeholder: 'Inchangé si vide', sensitive: true },
      { type: 'text', key: 'keywords', label: 'Mots-clés', placeholder: 'Séparés par des virgules', sensitive: true,
        hint: 'Seuls les champs renseignés sont modifiés. Pour tout effacer, utilisez l\'outil « Purge des métadonnées ».' },
    ] },
  'supprimer-annotations': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'what', label: 'Éléments à retirer', choices: [
        { value: 'commentaires', label: 'Commentaires, surlignages et notes' },
        { value: 'liens', label: 'Liens cliquables uniquement' },
        { value: 'tout', label: 'Tout : commentaires, liens et champs de formulaire' },
      ], defaultValue: 'commentaires' },
      pagesOption(),
    ] },
  'couper-pages': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'select', key: 'direction', label: 'Sens de la coupe', choices: [
        { value: 'vertical', label: 'Verticale : moitié gauche, moitié droite' },
        { value: 'horizontal', label: 'Horizontale : moitié haute, moitié basse' },
      ], defaultValue: 'vertical' },
      { type: 'select', key: 'order', label: 'Ordre des moitiés', choices: [
        { value: 'normal', label: 'Gauche puis droite (ou haut puis bas)' },
        { value: 'inverse', label: 'Droite puis gauche (ou bas puis haut)' },
      ], defaultValue: 'normal' },
      pagesOption('Pages à couper'),
    ] },
  'filigrane-image': { accept: '.pdf,.png,.jpg,.jpeg,.webp', multiple: true, minFiles: 2, maxFiles: 2, available: true,
    options: [
      { type: 'range', key: 'opacity', label: 'Opacité', min: 5, max: 100, step: 5, unit: '%', defaultValue: 25 },
      { type: 'range', key: 'width', label: 'Largeur de l\'image', min: 5, max: 100, step: 5, unit: '%', defaultValue: 40,
        hint: 'En pourcentage de la largeur de la page. Déposez un PDF et une image (PNG, JPG ou WebP).' },
      { type: 'select', key: 'position', label: 'Position', choices: CORNERS_AND_CENTER, defaultValue: 'center' },
      pagesOption(),
    ] },
  'ajouter-marges': { accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'number', key: 'margin', label: 'Marge ajoutée sur chaque bord (mm)', min: 1, max: 200, defaultValue: 10 },
      pagesOption(),
    ] },
};
