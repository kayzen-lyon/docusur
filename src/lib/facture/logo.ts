const COTE_MAX = 800;

/**
 * Redessine l'image choisie en PNG de taille raisonnable. Cela allège le PDF
 * et retire les données cachées de la photo (lieu, appareil).
 */
export async function preparerLogo(fichier: File): Promise<string> {
  const image = await createImageBitmap(fichier).catch(() => {
    throw new Error("Cette image est illisible : choisissez un fichier PNG, JPEG ou WebP.");
  });
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const canevas = document.createElement("canvas");
  canevas.width = Math.max(1, Math.round(image.width * echelle));
  canevas.height = Math.max(1, Math.round(image.height * echelle));
  const dessin = canevas.getContext("2d");
  if (!dessin) throw new Error("Le navigateur ne peut pas préparer cette image.");
  dessin.drawImage(image, 0, 0, canevas.width, canevas.height);
  image.close();
  return canevas.toDataURL("image/png");
}
