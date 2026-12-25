import { LIEU_TRAITEMENT } from "@/lib/native";
import { useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Clock, Star } from "lucide-react";
import { tools, type Tool } from "@/constants/tools";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { CatalogueSearch } from "@/components/docusur/catalogue/CatalogueSearch";
import { FamilyNav } from "@/components/docusur/catalogue/FamilyNav";
import { FileStart } from "@/components/docusur/catalogue/FileStart";
import { ToolSection } from "@/components/docusur/catalogue/ToolSection";
import { POPULAR_TOOLS, TOOL_CATEGORIES } from "@/components/docusur/sections/categories";
import { Breadcrumb } from "@/components/docusur/tool/Breadcrumb";
import { Faq } from "@/components/docusur/ui/Faq";
import { useFavorites, useRecents } from "@/hooks/use-tool-prefs";
import { findFamily, type ToolFamily } from "@/lib/seo/families";
import { TOOLS_PATH } from "@/lib/seo/routes";
import { categoryStyle } from "@/lib/ux/category-style";
import { toolsForFiles } from "@/lib/ux/file-intake";
import { setHandoff } from "@/lib/ux/handoff";
import { buildSearchIndex, searchTools } from "@/lib/ux/search";
import { clearRecents } from "@/lib/ux/tool-prefs";

const SEARCH_INDEX = buildSearchIndex(
  tools,
  Object.fromEntries(Object.entries(toolConfigs).map(([id, config]) => [id, config.accept])),
);
const SUGGESTIONS = ["fusionner", "compresser", "word", "signature", "image", "mot de passe"];
const SHORTLIST = 6;

const byId = (ids: readonly string[]) => ids.map((id) => tools.find((t) => t.id === id)).filter((t): t is Tool => !!t);

const dot = (category: string) => (
  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${categoryStyle(category).dot}`} aria-hidden="true" />
);

/** Outils regroupés par famille, dans l'ordre du catalogue. */
function FamilyGroups({ list, onOpen }: { list: readonly Tool[]; onOpen?: (toolId: string) => void }) {
  return (
    <>
      {TOOL_CATEGORIES.map(({ name, path, blurb }) => {
        const own = list.filter((tool) => tool.category === name);
        if (own.length === 0) return null;
        // Avec un fichier en main, un titre cliquable ferait quitter la page et perdre le fichier.
        return (
          <ToolSection key={name} id={`famille${path.replace("/", "-")}`} title={name} to={onOpen ? undefined : path} lead={blurb} icon={dot(name)} list={own} onOpen={onOpen} />
        );
      })}
    </>
  );
}

function PersonalSections() {
  const favorites = byId(useFavorites());
  const recents = byId(useRecents()).slice(0, SHORTLIST);
  return (
    <>
      {favorites.length > 0 && (
        <ToolSection
          id="section-favoris"
          title="Vos favoris"
          icon={<Star className="h-5 w-5 fill-current text-primary" aria-hidden="true" />}
          list={favorites}
          showCategory
        />
      )}
      {recents.length > 0 && (
        <ToolSection
          id="section-recents"
          title="Récemment utilisés"
          icon={<Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          list={recents}
          showCategory
          action={
            <button
              type="button"
              onClick={clearRecents}
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-destructive"
            >
              Effacer
            </button>
          }
        />
      )}
      {favorites.length === 0 && recents.length === 0 && (
        <ToolSection
          id="section-essentiels"
          title="Pour commencer"
          lead="Les six besoins de tous les jours. L'étoile garde un outil en tête de cette page."
          list={POPULAR_TOOLS}
          showCategory
        />
      )}
    </>
  );
}

function NoResult({ onSearch }: { onSearch: (value: string) => void }) {
  return (
    <div className="max-w-xl py-10">
      <h2 className="mb-3 text-2xl">Aucun outil ne correspond</h2>
      <p className="mb-5 text-muted-foreground">
        Essayez un verbe (« fusionner »), un format (« docx », « jpg ») ou l'une de ces recherches :
      </p>
      <ul className="mb-6 flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <li key={suggestion}>
            <button
              type="button"
              onClick={() => onSearch(suggestion)}
              className="inline-flex min-h-11 items-center rounded-full border border-border-strong/60 bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
            >
              {suggestion}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onSearch("")} className="btn btn-md btn-outline">
        Effacer la recherche
      </button>
    </div>
  );
}

/** Catalogue complet, ou page d'une famille quand `family` est donnée. */
const ToolsPage = ({ family }: { family?: ToolFamily }) => {
  // La recherche vit dans l'adresse (?q=) : un lien copié rouvre la même liste.
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const [files, setFiles] = useState<File[]>([]);

  const compatible = useMemo(() => toolsForFiles(files, tools, toolConfigs), [files]);
  const matches = useMemo(() => searchTools(SEARCH_INDEX, query), [query]);

  // Ancienne adresse d'une famille (?categorie=…) : redirigée vers sa page.
  const legacy = findFamily(params.get("categorie"));
  if (!family && legacy) return <Navigate to={{ pathname: legacy.path, search: query ? `?q=${encodeURIComponent(query)}` : "" }} replace />;

  const setQuery = (value: string) => setParams(value ? { q: value } : {}, { replace: true });
  const searching = query.trim().length > 0;
  const withFiles = files.length > 0;
  const results = withFiles ? matches.filter((tool) => compatible.includes(tool)) : matches;
  const open = withFiles ? (toolId: string) => setHandoff(toolId, files) : undefined;
  const heading = family?.heading ?? "Tous les outils PDF, images et Office";

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 md:px-6 md:pb-24 md:pt-8">
      <Breadcrumb
        items={[
          { label: "Accueil", to: "/" },
          ...(family ? [{ label: "Outils", to: TOOLS_PATH }, { label: family.name }] : [{ label: "Outils" }]),
        ]}
      />
      <header className="mb-6 md:mb-8">
        <h1 className="mb-3 text-3xl md:text-5xl">{heading}</h1>
        <p className="measure text-base text-muted-foreground md:text-lg">
          {family
            ? `${family.blurb} Tout se passe ${LIEU_TRAITEMENT}\u00a0: vos fichiers ne sont pas téléversés.`
            : `${tools.length} outils pour organiser, convertir, modifier et protéger vos documents. Tout se passe ${LIEU_TRAITEMENT}\u00a0: vos fichiers ne sont pas téléversés.`}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-[14.5rem_minmax(0,1fr)]">
        <FamilyNav currentPath={family?.path ?? TOOLS_PATH} />

        <div className="min-w-0">
          <div className="mb-10 space-y-3">
            <FileStart files={files} compatibleCount={compatible.length} onFiles={setFiles} />
            <CatalogueSearch value={query} onChange={setQuery} />
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {searching ? `${results.length} ${results.length > 1 ? "outils affichés" : "outil affiché"}.` : ""}
          </p>

          {searching && results.length > 0 && (
            <ToolSection id="section-resultats" title={`Résultats pour « ${query.trim()} »`} list={results} showCategory onOpen={open} />
          )}
          {searching && results.length === 0 && <NoResult onSearch={setQuery} />}

          {!searching && withFiles && compatible.length > 0 && (
            <>
              <ToolSection id="section-suggestions" title="Suggestions" list={compatible.slice(0, SHORTLIST)} showCategory onOpen={open} />
              <FamilyGroups list={compatible.slice(SHORTLIST)} onOpen={open} />
            </>
          )}

          {!searching && !withFiles && !family && (
            <>
              <PersonalSections />
              <FamilyGroups list={tools} />
            </>
          )}
          {!searching && !withFiles && family && (
            <>
              <ToolSection id="section-famille" title="Les outils" list={tools.filter((tool) => tool.category === family.name)} />
              <section aria-labelledby="faq-famille" className="max-w-3xl">
                <h2 id="faq-famille" className="mb-4 text-xl sm:text-2xl">Questions fréquentes</h2>
                <Faq items={family.faq} openFirst />
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ToolsPage;
