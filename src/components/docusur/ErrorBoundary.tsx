import { Component, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

// Filet de sécurité : sans lui, la moindre erreur de rendu démonte
// toute l'application et laisse une page blanche.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
          <div className="bg-card border border-border rounded-2xl p-10 text-center max-w-md space-y-4">
            <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8 text-destructive" />
            </div>
            <h1 className="text-lg font-bold text-foreground">Une erreur inattendue est survenue</h1>
            <p className="text-sm text-muted-foreground">
              Vos fichiers n'ont pas quitté votre appareil. Rechargez la page pour continuer.
            </p>
            <button
              onClick={() => { this.setState({ hasError: false }); window.location.href = "/"; }}
              className="bg-primary text-primary-foreground font-display px-6 py-2.5 rounded-full font-semibold hover:shadow-e3 transition text-sm"
            >
              Revenir à l'accueil
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
