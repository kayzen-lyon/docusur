/* Vignettes du mur (480 px), prises sur le site en ligne par
   `node scripts/capture-site.mjs`. Module chargé à la demande par HeroWall :
   la liste ne pèse pas sur le script de démarrage. `?no-inline` interdit à
   Vite d'incorporer les plus petites images dans le JavaScript. */
const files = import.meta.glob("@/assets/captures/mur/*.webp", { eager: true, query: "?no-inline", import: "default" }) as Record<string, string>;

export const WALL: string[] = Object.keys(files)
  .sort()
  .map((file) => files[file]);
