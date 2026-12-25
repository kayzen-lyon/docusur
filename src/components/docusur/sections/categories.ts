import { ArrowLeftRight, FileSearch, FolderOpen, Layers, PencilLine, ScanText, ShieldCheck, type LucideIcon } from "lucide-react";
import { tools, type Tool } from "@/constants/tools";
import { FAMILIES } from "@/lib/seo/families";

export interface ToolCategory {
  name: string;
  icon: LucideIcon;
  blurb: string;
  path: string;
  tools: Tool[];
}

const ICONS: Record<string, LucideIcon> = {
  Organiser: Layers,
  Convertir: ArrowLeftRight,
  Modifier: PencilLine,
  "Signer et protéger": ShieldCheck,
  "Scanner et images": ScanText,
  "Analyser et extraire": FileSearch,
};

/** Familles dans l'ordre du catalogue ; textes et adresses viennent de lib/seo/families.ts. */
export const TOOL_CATEGORIES: ToolCategory[] = FAMILIES.map(({ name, blurb, path }) => ({
  name,
  blurb,
  path,
  icon: ICONS[name] ?? FolderOpen,
  tools: tools.filter((tool) => tool.category === name),
}));

/** Outils mis en avant (accueil, pied de page, page 404, menus). */
const POPULAR_IDS = ["editeur-pdf", "fusionner", "compresser", "pdf-word", "ocr", "signer"];

export const POPULAR_TOOLS: Tool[] = POPULAR_IDS.map((id) => tools.find((tool) => tool.id === id)).filter(
  (tool): tool is Tool => tool !== undefined,
);
