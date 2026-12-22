import { Link, useParams } from "react-router-dom";
import { ArrowRight, ShieldCheck, TriangleAlert } from "lucide-react";
import { tools } from "@/constants/tools";
import { METIERS, findMetier, metierPath } from "@/lib/seo/metiers";
import { categoryStyle } from "@/lib/ux/category-style";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { Faq } from "@/components/docusur/ui/Faq";
import NotFound from "./NotFound";

const toolsById = new Map(tools.map((tool) => [tool.id, tool]));

/** Page d'atterrissage d'un métier : outils utiles, limites écrites, questions fréquentes. */
const MetierPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const metier = findMetier(slug);
  if (!metier) return <NotFound />;
  const others = METIERS.filter((m) => m.slug !== metier.slug);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-14 pt-8 md:px-6 md:pb-20 md:pt-10">
      <Breadcrumb current={metier.label} className="mb-8" />

      <header className="mb-12">
        <p className="eyebrow mb-4">
          <Link to="/metiers" className="hover:text-primary">Par métier</Link>
        </p>
        <h1 className="mb-5">{metier.heading}</h1>
        <p className="measure text-lg leading-relaxed text-muted-foreground">{metier.intro}</p>
        <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          Traitement dans votre navigateur, sans téléversement.{" "}
          <Link to="/securite" className="font-semibold text-primary underline-offset-4 hover:underline">Comment c'est vérifiable</Link>
        </p>
      </header>

      <div className="space-y-12">
        {metier.sections.map((section) => (
          <section key={section.title} aria-labelledby={`s-${section.title}`}>
            <h2 id={`s-${section.title}`} className="mb-3 text-2xl">{section.title}</h2>
            <p className="measure mb-5 leading-relaxed text-muted-foreground">{section.text}</p>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {section.tools.map((id) => {
                const tool = toolsById.get(id);
                if (!tool) return null;
                const style = categoryStyle(tool.category);
                return (
                  <li key={id}>
                    <Link
                      to={`/outils/${id}`}
                      className="flex h-full min-h-14 items-center gap-3 rounded-xl border border-border bg-card p-3 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-e2"
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.tint} ${style.text}`}>
                        <tool.icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-display text-sm font-bold text-navy">{tool.name}</span>
                        <span className="block text-xs text-muted-foreground">{tool.description}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <section aria-labelledby="limites" className="mt-14 rounded-2xl border border-border bg-card p-6">
        <h2 id="limites" className="mb-4 flex items-center gap-2 text-xl">
          <TriangleAlert className="h-5 w-5 text-primary" aria-hidden="true" />
          Ce que DocuSûr ne fait pas
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
          {metier.limits.map((limit) => <li key={limit}>{limit}</li>)}
        </ul>
      </section>

      <section aria-labelledby="faq-metier" className="mt-14">
        <h2 id="faq-metier" className="mb-4 text-2xl">Questions fréquentes</h2>
        <Faq items={metier.faq} />
      </section>

      <nav aria-labelledby="autres-metiers" className="mt-14 border-t border-border pt-10">
        <h2 id="autres-metiers" className="mb-5 text-2xl">Autres métiers</h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {others.map((m) => (
            <li key={m.slug}>
              <Link to={metierPath(m.slug)} className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 font-display text-sm font-bold text-navy hover:border-primary/40">
                {m.label}
                <ArrowRight className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
};

export default MetierPage;
