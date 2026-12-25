// Code couleur des catégories d'outils : une teinte de la charte par
// famille, appliquée partout (cartes, puces de filtre, fil d'Ariane).
// Les classes sont écrites en toutes lettres pour que Tailwind les conserve,
// et reposent sur les jetons de index.css : le mode sombre suit tout seul.

export interface CategoryStyle {
  /** Couleur du pictogramme et du libellé. */
  text: string;
  /** Fond léger de la pastille d'icône. */
  tint: string;
  /** Petit point de couleur devant le nom de la catégorie. */
  dot: string;
}

const STYLES: Record<string, CategoryStyle> = {
  Organiser: { text: 'text-trust-blue', tint: 'bg-trust-blue/10', dot: 'bg-trust-blue' },
  Convertir: { text: 'text-emerald', tint: 'bg-emerald/10', dot: 'bg-emerald' },
  Modifier: { text: 'text-primary', tint: 'bg-primary/10', dot: 'bg-primary' },
  'Signer et protéger': { text: 'text-navy', tint: 'bg-navy/10', dot: 'bg-navy' },
  'Scanner et images': { text: 'text-famille-scan', tint: 'bg-famille-scan/10', dot: 'bg-famille-scan' },
  'Analyser et extraire': { text: 'text-slate-text', tint: 'bg-slate-text/10', dot: 'bg-slate-text' },
};

const FALLBACK: CategoryStyle = { text: 'text-navy', tint: 'bg-secondary', dot: 'bg-border-strong' };

export function categoryStyle(category: string | undefined): CategoryStyle {
  return (category && STYLES[category]) || FALLBACK;
}
