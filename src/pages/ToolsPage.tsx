import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Clock, Search, Star, X } from "lucide-react";
import { tools, type Tool } from "@/constants/tools";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { ToolCard } from "@/components/docusur/ToolCard";
import { useFavorites, useRecents } from "@/hooks/use-tool-prefs";
import { categoryStyle } from "@/lib/ux/category-style";
import { buildSearchIndex, searchTools } from "@/lib/ux/search";
import { clearRecents } from "@/lib/ux/tool-prefs";

const ALL = "Tous";
const CATEGORIES = Array.from(new Set(tools.map((t) => t.category)));
const SEARCH_INDEX = buildSearchIndex(
  tools,
  Object.fromEntries(Object.entries(toolConfigs).map(([id, config]) => [id, config.accept])),
);
const SUGGESTIONS = ["fusionner", "compresser", "word", "signature", "image", "mot de passe"];
const GRID = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6";

const plural = (count: number) => `${count} outil${count > 1 ? "s" : ""}`;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function Section({ id, title, count, icon, action, list }: {
  id: string;
  title: string;
  count?: number;
  icon?: ReactNode;
  action?: ReactNode;
  list: Tool[];
}) {
  return (
    <section aria-labelledby={id} className="mb-12">
      <div className="mb-5 flex items-center gap-3">
        {icon}
        <h2 id={id} className="text-lg sm:text-xl">{title}</h2>
        {count !== undefined && <span className="text-xs font-semibold text-muted-foreground">{plural(count)}</span>}
        <div className="h-px flex-1 bg-border" aria-hidden="true" />
        {action}
      </div>
      <div className={GRID}>
        {list.map((tool) => (
          <ToolCard key={tool.id} {...tool} />
        ))}
      </div>
    </section>
  );
}

const ToolsPage = () => {
  // La recherche et la catégorie vivent dans l'adresse (?q=&categorie=) :
  // un lien copié rouvre exactement la même liste.
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const requested = params.get("categorie");
  const activeCategory = requested && CATEGORIES.includes(requested) ? requested : ALL;
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const favoriteIds = useFavorites();
  const recentIds = useRecents();

  const update = (next: { q?: string; categorie?: string }) => {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current);
        if (next.q !== undefined) {
          if (next.q) merged.set("q", next.q);
          else merged.delete("q");
        }
        if (next.categorie !== undefined) {
          if (next.categorie && next.categorie !== ALL) merged.set("categorie", next.categorie);
          else merged.delete("categorie");
        }
        return merged;
      },
      { replace: true },
    );
  };

  // « / » place le curseur dans la recherche, comme sur la plupart des sites d'outils.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const searching = query.trim().length > 0;
  const matches = useMemo(() => searchTools(SEARCH_INDEX, query), [query]);
  const counts = useMemo(() => {
    const byCategory: Record<string, number> = {};
    for (const tool of matches) byCategory[tool.category] = (byCategory[tool.category] ?? 0) + 1;
    return byCategory;
  }, [matches]);
  const visible = activeCategory === ALL ? matches : matches.filter((t) => t.category === activeCategory);

  const byId = (ids: string[]) => ids.map((id) => tools.find((t) => t.id === id)).filter((t): t is Tool => !!t);
  const showPersonal = !searching && activeCategory === ALL;
  const favorites = showPersonal ? byId(favoriteIds) : [];
  const recents = showPersonal ? byId(recentIds).slice(0, 6) : [];

  const grouped = CATEGORIES.map((cat) => ({ cat, list: visible.filter((t) => t.category === cat) })).filter((g) => g.list.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-20">
        <div className="fade-up mb-4 text-center">
          <p className="eyebrow mb-3">Tous les outils</p>
          <h1 className="mb-4 text-4xl md:text-5xl">La Suite DocuSûr</h1>
          <p className="mx-auto max-w-3xl text-lg text-muted-foreground">
            {tools.length} outils pour gérer, convertir et protéger vos PDF, images et documents Office, exécutés dans votre navigateur.
          </p>
        </div>

        <div className="sticky top-[72px] z-30 -mx-4 my-8 space-y-3 bg-background/95 px-4 py-3 backdrop-blur-md md:top-20 md:mx-0 md:rounded-2xl md:px-3">
          <div role="search" className="relative mx-auto w-full max-w-xl">
            <label htmlFor={inputId} className="sr-only">Rechercher un outil par nom, action ou format de fichier</label>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              id={inputId}
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Rechercher : « réduire », « word », « mot de passe »…"
              value={query}
              onChange={(event) => update({ q: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  update({ q: "" });
                }
              }}
              aria-keyshortcuts="/"
              className="h-12 w-full rounded-full border border-border-strong bg-card pl-11 pr-24 text-sm text-foreground placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => { update({ q: "" }); inputRef.current?.focus(); }}
                aria-label="Effacer la recherche"
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground sm:block"
              >
                /
              </kbd>
            )}
          </div>

          <div role="group" aria-label="Filtrer par catégorie" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:justify-center md:px-0">
            {[ALL, ...CATEGORIES].map((category) => {
              const active = activeCategory === category;
              const count = category === ALL ? matches.length : counts[category] ?? 0;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ categorie: category })}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-200 ${
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-e2"
                      : "border-border bg-card text-foreground hover:border-primary hover:text-primary"
                  }`}
                >
                  {category !== ALL && !active && (
                    <span className={`h-2 w-2 rounded-full ${categoryStyle(category).dot}`} aria-hidden="true" />
                  )}
                  {category}
                  <span className={`text-xs tabular-nums ${active ? "text-primary-foreground/85" : "text-muted-foreground"}`}>
                    {count}
                    <span className="sr-only"> {count > 1 ? "outils" : "outil"}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {searching || activeCategory !== ALL ? `${plural(visible.length)} ${visible.length > 1 ? "affichés" : "affiché"}.` : ""}
        </p>

        {favorites.length > 0 && (
          <Section
            id="section-favoris"
            title="Favoris"
            count={favorites.length}
            icon={<Star className="h-5 w-5 fill-current text-primary" aria-hidden="true" />}
            list={favorites}
          />
        )}

        {recents.length > 0 && (
          <Section
            id="section-recents"
            title="Récemment utilisés"
            icon={<Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
            action={
              <button
                type="button"
                onClick={clearRecents}
                className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-destructive"
              >
                Effacer
              </button>
            }
            list={recents}
          />
        )}

        {showPersonal && favorites.length === 0 && (
          <p className="mb-10 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
            Marquez un outil d'une étoile pour le retrouver ici. Vos favoris restent sur cet appareil.
          </p>
        )}

        {searching && visible.length > 0 && (
          <Section id="section-resultats" title={`Résultats pour « ${query.trim()} »`} count={visible.length} list={visible} />
        )}

        {!searching &&
          grouped.map(({ cat, list }) => (
            <Section
              key={cat}
              id={`section-${cat}`}
              title={cat}
              count={list.length}
              icon={<span className={`h-2.5 w-2.5 rounded-full ${categoryStyle(cat).dot}`} aria-hidden="true" />}
              list={list}
            />
          ))}

        {visible.length === 0 && (
          <div className="mx-auto max-w-xl py-16 text-center">
            <h2 className="mb-3 text-2xl">Aucun outil ne correspond</h2>
            {matches.length > 0 ? (
              <>
                <p className="mb-6 text-muted-foreground">
                  Rien dans « {activeCategory} », mais {plural(matches.length)} {matches.length > 1 ? "correspondent" : "correspond"} dans les autres
                  catégories.
                </p>
                <button type="button" onClick={() => update({ categorie: ALL })} className="btn btn-md btn-primary">
                  Chercher dans toutes les catégories
                </button>
              </>
            ) : (
              <>
                <p className="mb-6 text-muted-foreground">
                  Essayez un verbe (« fusionner »), un format (« docx », « jpg ») ou l'une de ces recherches :
                </p>
                <ul className="mb-6 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <li key={suggestion}>
                      <button
                        type="button"
                        onClick={() => update({ q: suggestion, categorie: ALL })}
                        className="inline-flex min-h-11 items-center rounded-full border border-border-strong/60 bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                      >
                        {suggestion}
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => { update({ q: "", categorie: ALL }); inputRef.current?.focus(); }}
                  className="btn btn-md btn-outline"
                >
                  Afficher tous les outils
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolsPage;
