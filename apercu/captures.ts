/* Captures prises sur le site en ligne par `node apercu/capturer.mjs`. */
import { tools, type Tool } from "@/constants/tools";

const wallFiles = import.meta.glob("./captures/mur/*.webp", { eager: true, import: "default" }) as Record<string, string>;
const familyFiles = import.meta.glob("./captures/familles/*.webp", { eager: true, import: "default" }) as Record<string, string>;

const sorted = (files: Record<string, string>) =>
  Object.keys(files)
    .sort()
    .map((file) => ({ file, src: files[file] }));

/** Vignettes de 480 px : pages principales et pages d'outils. */
export const WALL: string[] = sorted(wallFiles).map((entry) => entry.src);

/** Catalogue filtré par famille, dans l'ordre des familles de constants/tools.ts. */
export const FAMILY_SHOTS: string[] = sorted(familyFiles).map((entry) => entry.src);

/** Outils dont la page a été capturée (nom de fichier : `NN-<identifiant>.webp`). */
export const TOOL_SHOTS: { tool: Tool; src: string }[] = sorted(wallFiles).flatMap(({ file, src }) => {
  const id = file.replace(/^.*\/\d+-/, "").replace(/\.webp$/, "");
  const tool = tools.find((candidate) => candidate.id === id);
  return tool ? [{ tool, src }] : [];
});
