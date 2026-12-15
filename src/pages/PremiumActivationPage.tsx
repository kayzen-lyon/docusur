import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import { isCheckoutSessionId } from "@/lib/premium/licence";
import { activatePremium } from "@/lib/premium/store";
import { PRICES, type BillingPlan } from "@/lib/premium/plans";
import { COMPANY } from "@/lib/site";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { LicenceKeyBox } from "@/components/docusur/premium/LicenceKeyBox";

// Retour du paiement Stripe : /premium/activation?session_id=…
// La page échange l'identifiant de session contre une clé de licence et un
// droit d'usage signé, les enregistre sur l'appareil, puis affiche la clé.

type State =
  | { step: "missing" }
  | { step: "loading" }
  | { step: "done"; licenceKey: string; plan: BillingPlan }
  | { step: "error"; message: string };

export default function PremiumActivationPage() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const valid = isCheckoutSessionId(sessionId);
  const [state, setState] = useState<State>(valid ? { step: "loading" } : { step: "missing" });
  // Une même session n'est échangée qu'une fois, même si l'effet est rejoué.
  const requested = useRef<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const activate = useCallback(async (id: string) => {
    setState({ step: "loading" });
    const result = await activatePremium({ sessionId: id });
    if (result.ok === false) {
      setState({ step: "error", message: result.message });
      return;
    }
    setState({ step: "done", licenceKey: result.licence.licenceKey, plan: result.payload.plan });
  }, []);

  useEffect(() => {
    if (!valid || requested.current === sessionId) return;
    requested.current = sessionId;
    void activate(sessionId);
  }, [valid, sessionId, activate]);

  // L'issue est annoncée et le focus revient au titre.
  useEffect(() => {
    if (state.step === "done" || state.step === "error") titleRef.current?.focus();
  }, [state.step]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-8 md:px-6 md:pb-24 md:pt-10">
      <Breadcrumb current="Activation de Premium" className="mb-8" />

      <div aria-live="polite">
        {state.step === "loading" && (
          <div className="card-surface flex flex-col items-center gap-4 p-10 text-center" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
            <h1 className="!text-2xl">Activation de Premium…</h1>
            <p className="text-sm text-muted-foreground">Vérification du paiement auprès de Stripe. Ne fermez pas cette page.</p>
          </div>
        )}

        {state.step === "done" && (
          <div className="space-y-8">
            <header className="text-center">
              <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-primary" aria-hidden="true" />
              <p className="eyebrow mb-3">Paiement confirmé</p>
              <h1 ref={titleRef} tabIndex={-1} className="mb-4 !text-3xl outline-none">Premium est actif sur cet appareil</h1>
              <p className="text-muted-foreground">
                Formule : {PRICES[state.plan].label}. TVA non applicable, art. L. 233-3 du CIBS. Les plafonds de l'offre
                gratuite sont levés et la reconnaissance de texte est ouverte.
              </p>
            </header>

            <section aria-labelledby="cle-titre" className="card-elevated p-6 md:p-8">
              <h2 id="cle-titre" className="mb-2 !text-xl">Conservez votre clé de licence</h2>
              <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
                Cette clé n'est <strong className="text-foreground">pas envoyée automatiquement par courriel</strong>.
                Copiez-la ou téléchargez-la maintenant : elle sert à activer Premium sur un autre appareil et à gérer
                votre abonnement. En cas de perte, écrivez à{" "}
                <a href={`mailto:${COMPANY.email}`} className="font-semibold text-primary underline">{COMPANY.email}</a>.
              </p>
              <LicenceKeyBox licenceKey={state.licenceKey} />
            </section>

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link to="/outils" className="btn btn-lg btn-primary">
                Ouvrir les outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/premium" className="btn btn-lg btn-outline">Espace Premium</Link>
            </div>
          </div>
        )}

        {state.step === "error" && (
          <div className="card-surface space-y-5 p-8 text-center">
            <TriangleAlert className="mx-auto h-10 w-10 text-destructive" aria-hidden="true" />
            <h1 ref={titleRef} tabIndex={-1} className="!text-2xl outline-none">L'activation n'a pas abouti</h1>
            <p role="alert" className="text-sm leading-relaxed text-foreground">{state.message}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Si vous avez été débité, votre abonnement existe bien : réessayez, ou écrivez à{" "}
              <a href={`mailto:${COMPANY.email}`} className="font-semibold text-primary underline">{COMPANY.email}</a> en
              indiquant l'adresse électronique utilisée lors du paiement.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              {valid && (
                <button type="button" onClick={() => void activate(sessionId)} className="btn btn-md btn-primary">
                  Réessayer
                </button>
              )}
              <Link to="/premium" className="btn btn-md btn-outline">Espace Premium</Link>
            </div>
          </div>
        )}

        {state.step === "missing" && (
          <div className="card-surface space-y-5 p-8 text-center">
            <h1 className="!text-2xl">Aucun paiement à activer</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Cette page s'ouvre au retour du paiement. Si vous avez déjà une clé de licence, saisissez-la dans
              l'espace Premium.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link to="/premium" className="btn btn-md btn-primary">Espace Premium</Link>
              <Link to="/tarifs" className="btn btn-md btn-outline">Voir les tarifs</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
