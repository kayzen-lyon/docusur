/* Captures du site en ligne, prises par `node scripts/capture-site.mjs`. */
const sorted = (files: Record<string, string>) =>
  Object.keys(files)
    .sort()
    .map((file) => files[file]);

/** Vignettes de 480 px : pages principales et pages d'outils. */
export const WALL: string[] = sorted(
  import.meta.glob("@/assets/captures/mur/*.webp", { eager: true, import: "default" }) as Record<string, string>,
);

/** Catalogue filtré par famille, dans l'ordre des familles de constants/tools.ts. */
export const FAMILY_SHOTS: string[] = sorted(
  import.meta.glob("@/assets/captures/familles/*.webp", { eager: true, import: "default" }) as Record<string, string>,
);
