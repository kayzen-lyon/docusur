/* Familles d'outils en scène fixe : une capture entière du catalogue filtré
   sur la famille reste à l'écran pendant que la liste défile à côté.
   Effectifs et liens tirés de constants/tools.ts. Sous 1024 px, la scène
   laisse place à une carte par famille, avec sa capture. */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight } from "lucide-react";
import { tools } from "@/constants/tools";
import { SITE_URL } from "@/lib/site";
import { SectionHeading } from "@/components/docusur/ui/SectionHeading";
import { TOOL_CATEGORIES } from "@/components/docusur/sections/categories";
import "./family-stage.css";

/* Catalogue filtré par famille, dans l'ordre des familles de constants/tools.ts
   (captures prises sur le site en ligne par `node scripts/capture-site.mjs`). */
const shots = import.meta.glob("@/assets/captures/familles/*.webp", { eager: true, query: "?no-inline", import: "default" }) as Record<string, string>;
const FAMILY_SHOTS = Object.keys(shots)
  .sort()
  .map((file) => shots[file]);

const SHOWN_PER_CATEGORY = 4;
const HOST = SITE_URL.replace("https://", "");
const two = (n: number) => String(n).padStart(2, "0");
const catalogue = (name: string) => `/outils?categorie=${encodeURIComponent(name)}`;

export function FamilyStage() {
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);

  /* La famille active est celle dont le bloc est le plus proche du milieu de
     l'écran ; la position réelle est mesurée à chaque défilement. Le survol et
     le focus clavier la sélectionnent aussi. */
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const list = listRef.current;
      if (!list) return;
      const bounds = list.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight) return;
      const mid = window.innerHeight * 0.5;
      let best = 0;
      let distance = Infinity;
      list.querySelectorAll<HTMLElement>("[data-family]").forEach((el, index) => {
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - mid);
        if (d < distance) {
          distance = d;
          best = index;
        }
      });
      setActive(best);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const current = TOOL_CATEGORIES[active];

  return (
    <section className="ap-apps" aria-labelledby="familles-outils">
      <div className="ap-wrap">
        <SectionHeading
          id="familles-outils"
          align="left"
          eyebrow="Les familles d'outils"
          title={
            <>
              {tools.length} outils, <span className="text-primary">{TOOL_CATEGORIES.length} familles.</span>
            </>
          }
          lead="Chaque famille répond à un besoin précis. Voici, pour chacune, quelques outils parmi les plus utiles."
        />

        <div className="ap-apps-grid">
          <div className="ap-stage">
            <div className="ap-stage-frame">
              <div className="ap-browser" aria-hidden="true">
                <i />
                <i />
                <i />
                <span>
                  {HOST}/outils?categorie={current.name}
                </span>
              </div>
              <div className="ap-stage-media">
                <img
                  key={active}
                  src={FAMILY_SHOTS[active]}
                  alt={`Capture du catalogue DocuSûr filtré sur la famille ${current.name}`}
                  width={1440}
                  height={810}
                />
              </div>
            </div>
            <p className="ap-stage-foot">
              <b>{two(active + 1)}</b> / {two(TOOL_CATEGORIES.length)} · {current.name}
            </p>
          </div>

          <ol className="ap-apps-list" ref={listRef}>
            {TOOL_CATEGORIES.map((category, index) => {
              const remaining = category.tools.length - SHOWN_PER_CATEGORY;
              return (
                <li
                  key={category.name}
                  data-family={category.name}
                  className={index === active ? "ap-app on" : "ap-app"}
                  onMouseEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                >
                  <img className="ap-app-thumb" src={FAMILY_SHOTS[index]} alt="" width={1440} height={810} loading="lazy" decoding="async" />
                  <p className="ap-kind">
                    <category.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                    {category.tools.length} outils
                  </p>
                  <h3>{category.name}</h3>
                  {category.blurb && <p className="ap-app-desc">{category.blurb}</p>}
                  <ul className="ap-app-tools">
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
                    <p className="text-xs font-semibold text-muted-foreground">
                      et {remaining} {remaining > 1 ? "autres outils" : "autre outil"} dans cette famille
                    </p>
                  )}
                  <Link className="ap-link" to={catalogue(category.name)}>
                    Voir les {category.tools.length} outils<span className="sr-only"> de la famille {category.name}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>

        <Link to="/outils" className="ap-all band-navy group">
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
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-300 ease-apple group-hover:translate-x-1 motion-reduce:transition-none">
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </span>
        </Link>
      </div>
    </section>
  );
}
