import { useEffect, useState, type ReactNode } from "react";
import { Link as LinkIcon, List, Printer } from "lucide-react";
import { Breadcrumb } from "./Breadcrumb";

export interface LegalSection {
  /** Identifiant d'ancre, stable : il figure dans les liens partagés. */
  id: string;
  title: string;
  content: ReactNode;
}

interface LegalLayoutProps {
  title: string;
  /** Date de dernière mise à jour, déjà formatée. */
  updated: string;
  intro?: ReactNode;
  sections: LegalSection[];
}

/** Suit la section en cours de lecture pour la signaler dans le sommaire. */
function useActiveSection(ids: string[]): string {
  const [active, setActive] = useState(ids[0] ?? "");
  const key = ids.join("|");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const nodes = key
      .split("|")
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [key]);

  return active;
}

function TocList({ sections, active, onNavigate }: { sections: LegalSection[]; active: string; onNavigate?: () => void }) {
  return (
    <ol className="space-y-0.5">
      {sections.map((section) => {
        const isActive = section.id === active;
        return (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              onClick={onNavigate}
              aria-current={isActive ? "location" : undefined}
              className={`flex min-h-11 items-center border-l-2 py-2 pl-4 pr-2 text-sm leading-snug transition-colors hover:text-primary lg:min-h-0 ${
                isActive ? "border-primary font-semibold text-primary" : "border-border text-muted-foreground"
              }`}
            >
              {section.title}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Gabarit commun aux pages légales : fil d'Ariane, date de mise à jour,
 * sommaire collant sur grand écran (repliable sur mobile), mesure de
 * lecture de 68 caractères, ancre par section et bouton d'impression.
 */
export function LegalLayout({ title, updated, intro, sections }: LegalLayoutProps) {
  const active = useActiveSection(sections.map((section) => section.id));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-16">
      <Breadcrumb current={title} className="mb-6" />

      <header className="fade-up mb-10 border-b border-border pb-8 md:mb-14">
        <p className="eyebrow mb-3">Informations légales</p>
        <h1 className="mb-4 !text-[length:clamp(2rem,1.4rem_+_2.4vw,3.25rem)]">{title}</h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <p className="text-sm text-muted-foreground">
            Dernière mise à jour : <time>{updated}</time>.
          </p>
          <button type="button" onClick={() => window.print()} className="btn btn-sm btn-soft no-print h-11">
            <Printer className="h-4 w-4" aria-hidden="true" /> Imprimer
          </button>
        </div>
        {intro && <div className="measure mt-5 text-[15px] leading-relaxed text-muted-foreground">{intro}</div>}
      </header>

      <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-14">
        <aside className="legal-toc no-print">
          <details className="faq-item group mb-8 rounded-2xl border border-border bg-card lg:hidden">
            <summary className="flex min-h-12 items-center gap-2 px-4 font-display text-sm font-bold text-navy">
              <List className="h-4 w-4 text-primary" aria-hidden="true" /> Sommaire
              <span className="ml-auto text-xs font-semibold text-muted-foreground">{sections.length} sections</span>
            </summary>
            <nav aria-label="Sommaire" className="px-4 pb-4">
              <TocList sections={sections} active={active} />
            </nav>
          </details>

          <nav aria-label="Sommaire" className="sticky top-[calc(var(--topbanner-h)+var(--header-h)+24px)] hidden lg:block">
            <p className="mb-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy">Sommaire</p>
            <TocList sections={sections} active={active} />
          </nav>
        </aside>

        <div className="legal-body measure space-y-12">
          {sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-titre`} className="legal-section group/sec scroll-mt-28">
              <h2
                id={`${section.id}-titre`}
                className="mb-4 flex items-start gap-2 border-b border-border pb-3 !text-xl md:!text-2xl"
              >
                <span className="flex-1">{section.title}</span>
                <a
                  href={`#${section.id}`}
                  aria-label={`Lien direct vers la section « ${section.title} »`}
                  className="no-print flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-60 transition hover:bg-secondary hover:text-primary focus-visible:opacity-100 lg:opacity-0 lg:group-hover/sec:opacity-100"
                >
                  <LinkIcon className="h-4 w-4" aria-hidden="true" />
                </a>
              </h2>
              {section.content}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
