import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight } from "lucide-react";
import { tools } from "@/constants/tools";
import { Reveal } from "../ui/Reveal";
import { SectionHeading } from "../ui/SectionHeading";
import { TOOL_CATEGORIES } from "./categories";

const SHOWN_PER_CATEGORY = 4;

/** Grille des familles d'outils : effectifs et liens tirés de constants/tools.ts. */
export function CategoryGrid() {
  return (
    <section className="section-y surface-sunken" aria-labelledby="familles-outils">
      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <Reveal>
          <SectionHeading
            id="familles-outils"
            eyebrow="Les familles d'outils"
            title={
              <>
                {tools.length} outils, <span className="text-primary">{TOOL_CATEGORIES.length} familles.</span>
              </>
            }
            lead="Chaque famille répond à un besoin précis. Voici, pour chacune, quelques outils parmi les plus utiles."
          />
        </Reveal>

        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TOOL_CATEGORIES.map((category, index) => {
            const remaining = category.tools.length - SHOWN_PER_CATEGORY;
            return (
              <li key={category.name}>
                <Reveal
                  delay={(index % 3) * 80}
                  className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-e2 transition-shadow duration-300 ease-apple hover:shadow-e4 md:p-7"
                >
                  <div className="mb-4 flex items-center gap-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <category.icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <div>
                      <h3>{category.name}</h3>
                      <p className="font-display text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        {category.tools.length} outils
                      </p>
                    </div>
                  </div>
                  {category.blurb && <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{category.blurb}</p>}
                  <ul className="-mx-2 mt-auto">
                    {category.tools.slice(0, SHOWN_PER_CATEGORY).map((tool) => (
                      <li key={tool.id}>
                        <Link
                          to={`/outils/${tool.id}`}
                          className="group flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary hover:text-primary"
                        >
                          <tool.icon className={`h-4 w-4 shrink-0 ${tool.color} group-hover:text-primary`} aria-hidden="true" />
                          <span className="flex-1">{tool.name}</span>
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-all duration-300 ease-apple group-hover:translate-x-0.5 group-hover:opacity-100 motion-reduce:transition-none"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {remaining > 0 && (
                    <p className="mt-3 border-t border-border pt-3 text-xs font-semibold text-muted-foreground">
                      et {remaining} {remaining > 1 ? "autres outils" : "autre outil"} dans cette famille
                    </p>
                  )}
                </Reveal>
              </li>
            );
          })}

          <li>
            <Reveal delay={160} className="h-full">
              <Link
                to="/outils"
                className="band-navy group flex h-full min-h-[220px] flex-col justify-between overflow-hidden rounded-2xl p-6 shadow-e3 transition-shadow duration-300 ease-apple hover:shadow-e4 md:p-7"
              >
                <span>
                  <span className="mb-3 block font-display text-xs font-bold uppercase tracking-[0.1em] text-gold-bright">
                    Catalogue complet
                  </span>
                  <span className="block font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
                    Voir les {tools.length} outils
                  </span>
                  <span className="mt-3 block text-sm leading-relaxed text-white/75">
                    Recherche instantanée et filtre par famille.
                  </span>
                </span>
                <span className="mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-300 ease-apple group-hover:translate-x-1 motion-reduce:transition-none">
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </span>
              </Link>
            </Reveal>
          </li>
        </ul>
      </div>
    </section>
  );
}
