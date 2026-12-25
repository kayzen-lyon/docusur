import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { TOOL_CATEGORIES } from "@/components/docusur/sections/categories";
import { TOOLS_PATH } from "@/lib/seo/routes";
import { categoryStyle } from "@/lib/ux/category-style";

const ENTRIES = [
  { name: "Tous les outils", path: TOOLS_PATH, count: tools.length, dot: "bg-border-strong" },
  ...TOOL_CATEGORIES.map(({ name, path, tools: list }) => ({ name, path, count: list.length, dot: categoryStyle(name).dot })),
];

/**
 * Navigation entre familles : colonne fixe sur ordinateur, rangée de
 * pastilles défilante sur téléphone et tablette. Ce sont de vrais liens,
 * vers des pages que l'on peut partager et qu'un moteur peut indexer.
 */
export function FamilyNav({ currentPath }: { currentPath: string }) {
  const currentRef = useRef<HTMLAnchorElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Sur téléphone, la famille ouverte peut être hors de la rangée visible.
  useEffect(() => {
    const list = listRef.current;
    const link = currentRef.current;
    if (list && link) list.scrollLeft = link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2;
  }, [currentPath]);

  return (
    <nav aria-label="Familles d'outils" className="min-w-0 lg:sticky lg:top-28 lg:self-start">
      <ul ref={listRef} className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 md:-mx-6 md:px-6 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:p-0">
        {ENTRIES.map(({ name, path, count, dot }) => {
          const current = path === currentPath;
          return (
            <li key={path} className="shrink-0">
              <Link
                ref={current ? currentRef : undefined}
                to={path}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors lg:rounded-xl lg:border-transparent lg:px-3 ${
                  current
                    ? "border-navy bg-navy text-background"
                    : "border-border bg-card text-foreground hover:text-primary lg:bg-transparent lg:hover:bg-secondary"
                }`}
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${current ? "bg-background" : dot}`} aria-hidden="true" />
                {name}
                <span className={`text-xs tabular-nums lg:ml-auto lg:pl-3 ${current ? "" : "text-muted-foreground"}`}>
                  {count}
                  <span className="sr-only"> outils</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
