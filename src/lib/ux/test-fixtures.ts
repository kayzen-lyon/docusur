// Données d'essai des tests de src/lib/ux. Elles sont figées ici pour que
// les tests ne dépendent pas des libellés de la vraie configuration, qui
// évoluent ; chaque fichier de test ajoute une vérification sur les données
// réelles, limitée à ce qui doit rester vrai quoi qu'il arrive.

import type { ToolConfig } from '@/lib/pdf/types';

export const fixtureTools = [
  { id: 'fusionner', name: 'Fusionner PDF', description: 'Combinez vos PDF rapidement.', category: 'Gestion' },
  { id: 'diviser', name: 'Diviser PDF', description: 'Séparez vos pages PDF.', category: 'Gestion' },
  { id: 'compresser', name: 'Compresser PDF', description: 'Réduisez la taille, texte conservé.', category: 'Gestion' },
  { id: 'pdf-word', name: 'PDF en Word', description: 'Convertissez PDF vers Word.', category: 'Conversion' },
  { id: 'word-pdf', name: 'Word en PDF', description: 'Convertissez Word vers PDF.', category: 'Conversion' },
  { id: 'excel-pdf', name: 'Excel en PDF', description: 'Convertissez Excel vers PDF.', category: 'Conversion' },
  { id: 'jpg-pdf', name: 'JPG en PDF', description: 'Convertissez images vers PDF.', category: 'Conversion' },
  { id: 'deverrouiller', name: 'Déverrouiller PDF', description: 'Retirez le mot de passe.', category: 'Sécurité' },
  { id: 'proteger', name: 'Protéger PDF', description: 'Chiffrez vos documents.', category: 'Sécurité' },
  { id: 'comparer', name: 'Comparer PDF', description: 'Comparez vos documents.', category: 'Avancé' },
  { id: 'empreinte', name: 'Empreinte SHA-256', description: "Certificat d'intégrité.", category: 'Sécurité' },
  { id: 'qr-code', name: 'Générateur de QR code', description: 'Créez un QR code (PNG HD).', category: 'Avancé' },
  { id: 'image-compresser', name: 'Compresser une image', description: 'Réduisez le poids (JPG).', category: 'Conversion' },
  { id: 'image-convertir', name: 'Convertir une image', description: 'JPG, PNG, WebP.', category: 'Conversion' },
  { id: 'heic-jpg', name: 'HEIC en JPG', description: 'Photos iPhone en JPG.', category: 'Conversion' },
  { id: 'filigrane', name: 'Filigrane', description: 'Appliquez texte ou image.', category: 'Édition' },
  { id: 'signature-manuscrite', name: 'Signature manuscrite', description: 'Dessinez et apposez votre signature.', category: 'Édition' },
  { id: 'editeur-pdf', name: 'Éditeur PDF visuel', description: 'Ajoutez texte, surlignage, cadres.', category: 'Édition' },
];

export const fixtureConfigs: Record<string, ToolConfig> = {
  fusionner: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 20, available: true },
  diviser: { accept: '.pdf', multiple: false, available: true },
  compresser: {
    accept: '.pdf', multiple: false, available: true,
    options: [{
      type: 'select', key: 'level', label: 'Niveau de compression',
      choices: [{ value: 'sans-perte', label: 'Sans perte' }, { value: 'extreme', label: 'Poids minimal' }],
      defaultValue: 'sans-perte',
    }],
  },
  'pdf-word': { accept: '.pdf', multiple: false, available: true },
  'word-pdf': { accept: '.docx', multiple: false, available: true },
  'excel-pdf': { accept: '.xlsx,.xls,.csv', multiple: false, available: true },
  'jpg-pdf': { accept: '.jpg,.jpeg,.png,.webp,.bmp', multiple: true, minFiles: 1, maxFiles: 50, available: true },
  deverrouiller: {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'password', key: 'password', label: 'Mot de passe', required: true }],
  },
  proteger: {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'password', key: 'password', label: 'Mot de passe', required: true }],
  },
  comparer: { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 2, available: true },
  empreinte: { accept: '', multiple: false, available: true },
  'qr-code': {
    accept: '', multiple: false, available: true, noInput: true,
    options: [{ type: 'text', key: 'text', label: 'Texte ou URL du QR code', required: true }],
  },
  'image-compresser': {
    accept: '.jpg,.jpeg,.png,.webp', multiple: false, available: true,
    options: [{ type: 'number', key: 'quality', label: 'Qualité (%)', min: 10, max: 95, defaultValue: 70 }],
  },
  'image-convertir': { accept: '.jpg,.jpeg,.png,.webp,.bmp', multiple: false, available: true },
  'heic-jpg': { accept: '.heic,.heif', multiple: false, available: true },
  filigrane: {
    accept: '.pdf', multiple: false, available: true,
    options: [
      { type: 'text', key: 'text', label: 'Texte du filigrane', required: true },
      { type: 'number', key: 'opacity', label: 'Opacité (%)', min: 5, max: 80, defaultValue: 30 },
    ],
  },
  'signature-manuscrite': {
    accept: '.pdf', multiple: false, available: true,
    options: [{ type: 'signature', key: 'signature', label: 'Votre signature', required: true }],
  },
  'editeur-pdf': { accept: '.pdf', multiple: false, available: true, noInput: true },
};

/** jsdom ne fournit pas toujours localStorage (selon la version de Node) : version en mémoire. */
export function installMemoryStorage(): Storage {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, String(value)); },
  };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  return storage;
}
