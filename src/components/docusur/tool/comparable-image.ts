/** Formats qu'un navigateur affiche sans conversion. */
const DISPLAYABLE = /^image\/(jpeg|png|webp|gif|bmp|avif)$/;

export function isComparableImage(blob: Blob | undefined): blob is Blob {
  return !!blob && DISPLAYABLE.test(blob.type);
}
