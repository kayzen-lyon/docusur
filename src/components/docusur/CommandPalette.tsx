import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Clock, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { tools, type Tool } from "@/constants/tools";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { useFavorites, useRecents } from "@/hooks/use-tool-prefs";
import { categoryStyle } from "@/lib/ux/category-style";
import { buildSearchIndex, searchTools } from "@/lib/ux/search";
import { isPremiumEnabled, isPremiumOnlyTool } from "@/lib/premium/plans";
import { PremiumBadge } from "./premium/PremiumBadge";

const SEARCH_INDEX = buildSearchIndex(
  tools,
  Object.fromEntries(Object.entries(toolConfigs).map(([id, config]) => [id, config.accept])),
);
const PREMIUM_ENABLED = isPremiumEnabled();
const PAGES = [
  { path: "/outils", label: "Tous les outils" },
  { path: "/securite", label: "Sécurité" },
  { path: "/tarifs", label: "Tarifs" },
  ...(PREMIUM_ENABLED ? [{ path: "/premium", label: "Espace Premium" }] : []),
  { path: "/installer", label: "Installer l'application" },
  { path: "/a-propos", label: "À propos" },
];
const MAX_RESULTS = 12;

const KBD = "rounded border border-border bg-secondary px-1.5 py-0.5 font-sans text-[11px] font-semibold text-foreground";

function ToolItem({ tool, prefix, onSelect }: { tool: Tool; prefix: string; onSelect: (path: string) => void }) {
  const style = categoryStyle(tool.category);
  return (
    <CommandItem value={`${prefix}-${tool.id}`} onSelect={() => onSelect(`/outils/${tool.id}`)} className="min-h-11 gap-3 rounded-lg">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.tint} ${style.text}`}>
        <tool.icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        {PREMIUM_ENABLED && isPremiumOnlyTool(tool.id) ? (
          <span className="flex items-center gap-2">
            <span className="min-w-0 truncate font-semibold">{tool.name}</span>
            <PremiumBadge className="shrink-0" srLabel="Outil réservé à l'offre Premium" />
          </span>
        ) : (
          <span className="block truncate font-semibold">{tool.name}</span>
        )}
        <span className="block truncate text-xs text-muted-foreground">{tool.description}</span>
      </span>
      <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{tool.category}</span>
    </CommandItem>
  );
}

// Palette de commandes globale (⌘K / Ctrl+K). Même moteur de recherche que la
// page des outils : accents ignorés, synonymes, formats, fautes de frappe.
export function CommandPalette({ initialOpen = false }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const favoriteIds = useFavorites();
  const recentIds = useRecents();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command-palette", onOpen);
    };
  }, []);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const searching = query.trim().length > 0;
  const results = useMemo(() => (searching ? searchTools(SEARCH_INDEX, query) : []), [query, searching]);
  const byId = (ids: string[]) => ids.map((id) => tools.find((t) => t.id === id)).filter((t): t is Tool => !!t);
  const recents = byId(recentIds).slice(0, 5);
  const favorites = byId(favoriteIds).filter((t) => !recents.includes(t)).slice(0, 8);
  const categories = Array.from(new Set(tools.map((t) => t.category)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden rounded-2xl p-0 shadow-e4">
        {/* Titre et description lus par les lecteurs d'écran, masqués à l'écran */}
        <DialogTitle className="sr-only">Rechercher un outil</DialogTitle>
        <DialogDescription className="sr-only">
          Saisissez un nom, une action ou un format de fichier. Flèches haut et bas pour parcourir, Entrée pour ouvrir.
        </DialogDescription>
        <Command shouldFilter={false} loop className="[&_[cmdk-input-wrapper]]:pr-10">
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Rechercher un outil… (réduire, word, mot de passe)"
            className="h-12"
          />
          <CommandList className="max-h-[min(60vh,420px)]">
            <CommandEmpty>
              Aucun outil trouvé. Essayez un verbe (« fusionner ») ou un format (« docx »).
            </CommandEmpty>

            {searching ? (
              results.length > 0 && (
                <CommandGroup heading={`${results.length} résultat${results.length > 1 ? "s" : ""}`}>
                  {results.slice(0, MAX_RESULTS).map((tool) => (
                    <ToolItem key={tool.id} tool={tool} prefix="resultat" onSelect={go} />
                  ))}
                  {results.length > MAX_RESULTS && (
                    <CommandItem
                      value="tous-les-resultats"
                      onSelect={() => go(`/outils?q=${encodeURIComponent(query.trim())}`)}
                      className="min-h-11 gap-2 rounded-lg font-semibold text-primary"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      Voir les {results.length} résultats
                    </CommandItem>
                  )}
                </CommandGroup>
              )
            ) : (
              <>
                {recents.length > 0 && (
                  <CommandGroup heading={<span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> Récemment utilisés</span>}>
                    {recents.map((tool) => (
                      <ToolItem key={tool.id} tool={tool} prefix="recent" onSelect={go} />
                    ))}
                  </CommandGroup>
                )}
                {favorites.length > 0 && (
                  <CommandGroup heading={<span className="inline-flex items-center gap-1.5"><Star className="h-3.5 w-3.5" aria-hidden="true" /> Favoris</span>}>
                    {favorites.map((tool) => (
                      <ToolItem key={tool.id} tool={tool} prefix="favori" onSelect={go} />
                    ))}
                  </CommandGroup>
                )}
                <CommandGroup heading="Pages">
                  {PAGES.map((page) => (
                    <CommandItem key={page.path} value={`page-${page.path}`} onSelect={() => go(page.path)} className="min-h-11 rounded-lg">
                      {page.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
                {categories.map((category) => (
                  <CommandGroup key={category} heading={category}>
                    {tools
                      .filter((t) => t.category === category)
                      .map((tool) => (
                        <ToolItem key={tool.id} tool={tool} prefix="outil" onSelect={go} />
                      ))}
                  </CommandGroup>
                ))}
              </>
            )}
          </CommandList>
          <div className="hidden items-center gap-4 border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:flex" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5"><kbd className={KBD}>↑</kbd><kbd className={KBD}>↓</kbd> parcourir</span>
            <span className="inline-flex items-center gap-1.5"><kbd className={KBD}>Entrée</kbd> ouvrir</span>
            <span className="inline-flex items-center gap-1.5"><kbd className={KBD}>Échap</kbd> fermer</span>
            <span className="ml-auto inline-flex items-center gap-1.5"><kbd className={KBD}>Ctrl</kbd><kbd className={KBD}>K</kbd> ouvrir / fermer</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
