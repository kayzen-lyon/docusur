import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { Tool } from "@/constants/tools";
import { ToolCard } from "@/components/docusur/ToolCard";

interface ToolSectionProps {
  id: string;
  title: string;
  /** Page de la famille : le titre devient un lien. */
  to?: string;
  lead?: string;
  icon?: ReactNode;
  action?: ReactNode;
  list: readonly Tool[];
  showCategory?: boolean;
  onOpen?: (toolId: string) => void;
}

/** Un groupe d'outils du catalogue : titre, effectif, phrase d'aide et cartes. */
export function ToolSection({ id, title, to, lead, icon, action, list, showCategory, onOpen }: ToolSectionProps) {
  return (
    <section aria-labelledby={id} className="mb-12">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            {icon}
            <h2 id={id} className="text-xl sm:text-2xl">
              {to ? (
                <Link to={to} className="group inline-flex items-center gap-1 transition-colors hover:text-primary">
                  {title}
                  <ChevronRight className="h-5 w-5 text-primary transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                </Link>
              ) : (
                title
              )}
            </h2>
            <span className="text-sm text-muted-foreground">
              {list.length} {list.length > 1 ? "outils" : "outil"}
            </span>
          </div>
          {lead && <p className="mt-1 text-sm text-muted-foreground sm:text-base">{lead}</p>}
        </div>
        {action}
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((tool) => (
          <li key={tool.id}>
            <ToolCard tool={tool} showCategory={showCategory} onOpen={onOpen ? () => onOpen(tool.id) : undefined} />
          </li>
        ))}
      </ul>
    </section>
  );
}
