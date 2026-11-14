// Fabrication de l'image de signature (PNG transparent, data URL) à partir
// d'un nom saisi au clavier ou d'une image importée. Tout se passe dans un
// <canvas> de l'onglet : rien n'est enregistré ni transmis.

/** Encre de la signature : couleur du tracé dans le PDF, pas de l'interface. */
export const SIGNATURE_INK = '#0b2447';

/** Polices cursives déjà présentes sur Windows, macOS, iOS et Android : aucune n'est téléchargée. */
const SCRIPT_FONT_STACK =
  '"Segoe Script", "Lucida Handwriting", "Apple Chancery", "Snell Roundhand", "Brush Script MT", "Dancing Script", cursive';

export const SIGNATURE_PREVIEW_FONT = SCRIPT_FONT_STACK;

const TYPED_WIDTH = 800;
const TYPED_HEIGHT = 240;
export const MAX_SIGNATURE_IMAGE_BYTES = 5 * 1024 * 1024;

/** Dessine le nom dans une police cursive, ajustée pour tenir dans la largeur. */
export function renderTypedSignature(name: string): string {
  const text = name.trim();
  if (!text) return '';
  const canvas = document.createElement('canvas');
  canvas.width = TYPED_WIDTH;
  canvas.height = TYPED_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  let size = 110;
  const setFont = () => { ctx.font = `italic ${size}px ${SCRIPT_FONT_STACK}`; };
  setFont();
  while (size > 28 && ctx.measureText(text).width > TYPED_WIDTH - 60) {
    size -= 4;
    setFont();
  }
  ctx.fillStyle = SIGNATURE_INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, TYPED_WIDTH / 2, TYPED_HEIGHT / 2);
  return canvas.toDataURL('image/png');
}

/** Convertit une image importée en PNG, réduite à 800 px de large au plus. */
export async function imageFileToSignature(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error('Choisissez une image PNG, JPG ou WebP.');
  }
  if (file.size > MAX_SIGNATURE_IMAGE_BYTES) {
    throw new Error('Cette image dépasse 5 Mo. Choisissez une image plus légère.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Cette image est illisible.'));
      element.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Cette image est illisible.');
    const scale = Math.min(1, 800 / image.naturalWidth, 400 / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Le navigateur ne peut pas préparer cette image.');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
