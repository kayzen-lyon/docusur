import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  /** Vrai quand un morceau de l'application n'a pas pu être chargé (mise à jour publiée, réseau coupé). */
  chunkError: boolean;
}

const CHUNK_ERROR = /Loading chunk|dynamically imported module|Importing a module script failed|error loading dynamically/i;

// Filet de sécurité : sans lui, la moindre erreur de rendu démonte
// toute l'application et laisse une page blanche.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, chunkError: false };

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    return { hasError: true, chunkError: CHUNK_ERROR.test(message) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Trace locale uniquement (console du navigateur) : rien n'est transmis.
    console.error("Erreur d'affichage interceptée :", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const { chunkError } = this.state;

    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
        <div role="alert" className="card-elevated w-full max-w-lg space-y-5 p-8 text-center sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="h-8 w-8 text-destructive" aria-hidden="true" />
          </div>
          <div className="space-y-3">
            <p className="eyebrow">Incident d'affichage</p>
            <h1 className="text-2xl sm:text-3xl">
              {chunkError ? "Cette page n'a pas pu être chargée" : "Une erreur inattendue est survenue"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {chunkError
                ? "Une nouvelle version du site a peut-être été publiée, ou la connexion a été coupée. Rechargez la page pour repartir sur une base à jour."
                : "L'affichage a rencontré un problème. Rechargez la page pour reprendre ; si l'erreur revient, repassez par l'accueil."}
            </p>
            <p className="text-sm text-muted-foreground">Vos fichiers n'ont pas quitté votre appareil.</p>
          </div>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={() => window.location.reload()} className="btn btn-md btn-primary">
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Recharger
            </button>
            {/* Lien classique, pas un lien du routeur : il recharge l'application en entier. */}
            <a href="/" className="btn btn-md btn-outline">
              <Home className="h-4 w-4" aria-hidden="true" /> Retour à l'accueil
            </a>
          </div>
        </div>
      </div>
    );
  }
}
