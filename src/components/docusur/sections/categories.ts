import { ArrowLeftRight, FolderOpen, Layers, PencilLine, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { tools, type Tool } from "@/constants/tools";

export interface ToolCategory {
  name: string;
  icon: LucideIcon;
  blurb: string;
  tools: Tool[];
}

/** Habillage des catégories ; les noms et les effectifs viennent de constants/tools.ts. */
const CATEGORY_META: Record<string, { icon: LucideIcon; blurb: string }> = {
  Gestion: { icon: Layers, blurb: "Fusionner, diviser, organiser, compresser et numériser vos PDF." },
  Conversion: { icon: ArrowLeftRight, blurb: "Passer du PDF à Word, Excel, PowerPoint, aux images, et inversement." },
  Édition: { icon: PencilLine, blurb: "Annoter, numéroter, tamponner, apposer un filigrane ou une mention." },
  Sécurité: { icon: ShieldCheck, blurb: "Protéger par mot de passe, caviarder, anonymiser, purger les métadonnées." },
  Avancé: { icon: Sparkles, blurb: "OCR, comparaison, extraction de tableaux et d'images, QR codes." },
};

const FALLBACK = { icon: FolderOpen, blurb: "" };

/** Catégories dans l'ordre de leur première apparition, avec leurs outils. */
export const TOOL_CATEGORIES: ToolCategory[] = Array.from(new Set(tools.map((tool) => tool.category))).map((name) => ({
  name,
  ...(CATEGORY_META[name] ?? FALLBACK),
  tools: tools.filter((tool) => tool.category === name),
}));

/** Outils mis en avant (accueil, pied de page, page 404, menus). */
const POPULAR_IDS = ["editeur-pdf", "fusionner", "compresser", "pdf-word", "ocr", "signer"];

export const POPULAR_TOOLS: Tool[] = POPULAR_IDS.map((id) => tools.find((tool) => tool.id === id)).filter(
  (tool): tool is Tool => tool !== undefined,
);
