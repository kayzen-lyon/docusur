import { Link } from "react-router-dom";
import { ArrowRight, FileQuestion } from "lucide-react";

const NotFound = () => {
  return (
    <div className="max-w-2xl mx-auto px-4 md:px-6 py-20 md:py-28 text-center">
      <div className="mx-auto mb-8 w-20 h-20 rounded-3xl bg-primary/10 text-primary flex items-center justify-center">
        <FileQuestion className="w-10 h-10" aria-hidden="true" />
      </div>
      <p className="eyebrow mb-4">Erreur 404</p>
      <h1 className="text-4xl md:text-5xl mb-5">Cette page n'existe pas.</h1>
      <p className="text-lg text-muted-foreground mb-10">
        L'adresse est peut-être incorrecte, ou l'outil a changé de nom. Tous les outils restent accessibles depuis la
        liste complète.
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Link to="/outils" className="btn btn-lg btn-primary">
          Voir tous les outils <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
        <Link to="/" className="btn btn-lg btn-outline">
          Retour à l'accueil
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
