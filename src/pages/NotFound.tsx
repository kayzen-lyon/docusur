import { Link } from "react-router-dom";
import { ArrowRight, FileQuestion, Search } from "lucide-react";
import { POPULAR_TOOLS } from "@/components/docusur/sections/categories";
import { useNewerVersionCheck } from "@/hooks/use-newer-version-check";

const NotFound = () => {
  // Une page ajoutée depuis la version en cache : on passe à la version récente.
  const checking = useNewerVersionCheck();
  if (checking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center" role="status">
        <p className="text-muted-foreground">Recherche de la dernière version du site…</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-16 md:py-24 text-center">
      <div className="fade-up relative mx-auto mb-8 flex h-28 w-28 items-center justify-center" aria-hidden="true">
        <span className="illu-ring absolute inset-2 rounded-[28px] border-2 border-primary" />
        <span className="illu-float relative flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/10 text-primary">
          <FileQuestion className="w-10 h-10" />
        </span>
      </div>
      <p className="fade-up eyebrow mb-4">Erreur 404</p>
      <h1 className="fade-up fade-up-1 mb-5">Cette page n'existe pas.</h1>
      <p className="fade-up fade-up-2 text-lg text-muted-foreground mb-10 max-w-xl mx-auto leading-relaxed">
        L'adresse est peut-être incorrecte, ou l'outil a changé de nom. Tous les outils restent accessibles depuis la
        liste complète.
      </p>
      <div className="fade-up fade-up-2 flex flex-col sm:flex-row gap-4 justify-center">
        <Link to="/outils" className="btn btn-lg btn-primary">
          Voir tous les outils <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
        <Link to="/" className="btn btn-lg btn-outline">
          Retour à l'accueil
        </Link>
      </div>

      <section className="fade-up fade-up-3 mt-14 border-t border-border pt-10" aria-labelledby="outils-populaires">
        <h2 id="outils-populaires" className="mb-6 !text-xl">
          Vous cherchiez peut-être l'un de ces outils ?
        </h2>
        <ul className="grid grid-cols-1 gap-3 text-left sm:grid-cols-2 md:grid-cols-3">
          {POPULAR_TOOLS.map((tool) => (
            <li key={tool.id}>
              <Link
                to={`/outils/${tool.id}`}
                className="group flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card px-4 shadow-e1 transition-all duration-300 ease-apple hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-e3 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <tool.icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-display text-sm font-bold text-navy group-hover:text-primary">{tool.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
          className="btn btn-md btn-soft mt-8"
        >
          <Search className="h-4 w-4" aria-hidden="true" /> Rechercher un outil par son nom
        </button>
      </section>
    </div>
  );
};

export default NotFound;
