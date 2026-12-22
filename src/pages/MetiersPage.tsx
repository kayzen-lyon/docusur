import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { METIERS, metierPath } from "@/lib/seo/metiers";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";

/** Index des pages métier. */
const MetiersPage = () => (
  <div className="mx-auto max-w-5xl px-4 pb-14 pt-8 md:px-6 md:pb-20 md:pt-10">
    <Breadcrumb current="Par métier" className="mb-8" />
    <header className="mb-10">
      <p className="eyebrow mb-4">Par métier</p>
      <h1 className="mb-5">DocuSûr par métier</h1>
      <p className="measure text-lg leading-relaxed text-muted-foreground">
        Les outils utiles à chaque métier, avec ce qu'ils font et ce qu'ils ne font pas. Tous s'exécutent dans votre
        navigateur : vos documents ne sont pas téléversés.
      </p>
    </header>
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {METIERS.map((m) => (
        <li key={m.slug}>
          <Link
            to={metierPath(m.slug)}
            className="group flex h-full flex-col gap-2 rounded-2xl border border-border bg-card p-6 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-e2"
          >
            <span className="flex items-center justify-between font-display text-lg font-bold text-navy">
              {m.label}
              <ArrowRight className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </span>
            <span className="text-sm text-muted-foreground">{m.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  </div>
);

export default MetiersPage;
