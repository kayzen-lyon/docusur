import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Crown, ExternalLink, KeyRound, Loader2, Trash2, WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { usePremium } from "@/hooks/use-premium";
import { errorCodeOf, openPortal, premiumErrorMessage } from "@/lib/premium/api";
import { looksLikeLicenceKey, normalizeLicenceKey } from "@/lib/premium/licence";
import { PRICES } from "@/lib/premium/plans";
import { activatePremium, removePremiumLicence, type PremiumSnapshot } from "@/lib/premium/store";
import { COMPANY } from "@/lib/site";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { LicenceKeyBox } from "@/components/docusur/premium/LicenceKeyBox";

// Espace Premium : pas de compte, donc pas de connexion. Tout repose sur la
// clé de licence enregistrée sur l'appareil.

const CARD = "card-surface p-6 md:p-8";
const FIELD =
  "block w-full rounded-xl border border-border bg-card px-4 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground";

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function StatusCard({ state }: { state: PremiumSnapshot }) {
  if (state.loading) {
    return (
      <p className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Vérification de la licence…
      </p>
    );
  }
  if (state.premium) {
    return (
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Crown className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-display text-lg font-bold text-navy">Premium est actif sur cet appareil</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {state.plan ? `Formule : ${PRICES[state.plan].label}. ` : ""}
            {state.expiresAt
              ? `Droit d'usage vérifié jusqu'au ${formatDate(state.expiresAt)} : il est renouvelé automatiquement quand l'appareil est en ligne, tant que l'abonnement est actif. Hors connexion, Premium reste utilisable jusqu'à cette date.`
              : ""}
          </p>
        </div>
      </div>
    );
  }
  if (state.licenceKey) {
    return (
      <div>
        <p className="font-display text-lg font-bold text-navy">Licence à revérifier</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Une clé est enregistrée sur cet appareil, mais son droit d'usage a expiré ou n'a pas pu être vérifié.
          Connectez l'appareil à Internet : la vérification reprend d'elle-même. Si l'abonnement a été résilié,
          l'offre gratuite s'applique.
        </p>
      </div>
    );
  }
  return (
    <div>
      <p className="font-display text-lg font-bold text-navy">Aucune licence sur cet appareil</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        L'offre gratuite s'applique. Si vous êtes déjà abonné, saisissez votre clé ci-dessous ; sinon, découvrez
        l'offre sur la page <Link to="/tarifs" className="font-semibold text-primary underline">Tarifs</Link>.
      </p>
    </div>
  );
}

function ActivationForm({ hasLicence }: { hasLicence: boolean }) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const fieldId = useId();
  const messageId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const licenceKey = normalizeLicenceKey(value);
    if (!looksLikeLicenceKey(licenceKey)) {
      setMessage({ tone: "error", text: "Cette saisie ne ressemble pas à une clé de licence DocuSûr. Collez la clé entière, telle qu'elle vous a été remise." });
      return;
    }
    setPending(true);
    setMessage(null);
    const result = await activatePremium({ licenceKey });
    setPending(false);
    if (result.ok === false) {
      setMessage({ tone: "error", text: result.message });
      return;
    }
    setValue("");
    setMessage({ tone: "ok", text: "Licence activée : Premium est actif sur cet appareil." });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <label htmlFor={fieldId} className="block font-display text-sm font-bold text-navy">
        {hasLicence ? "Remplacer par une autre clé de licence" : "Clé de licence"}
      </label>
      <textarea
        id={fieldId}
        rows={3}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-describedby={messageId}
        autoComplete="off"
        spellCheck={false}
        placeholder="DS1.…"
        className={`${FIELD} resize-y break-all`}
      />
      <button type="submit" aria-disabled={pending ? true : undefined} className={`btn btn-md btn-primary ${pending ? "cursor-not-allowed opacity-60" : ""}`}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
        {pending ? "Vérification…" : "Activer sur cet appareil"}
      </button>
      <p id={messageId} role="status" aria-live="polite" className={`min-h-5 text-sm ${message?.tone === "error" ? "font-semibold text-destructive" : "font-semibold text-primary"}`}>
        {message?.text}
      </p>
    </form>
  );
}

function ManageSubscription({ licenceKey }: { licenceKey: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const open = async () => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      window.location.assign(await openPortal(licenceKey));
    } catch (failure) {
      setError(premiumErrorMessage(errorCodeOf(failure)));
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Le portail client de Stripe permet de changer de moyen de paiement, de télécharger vos factures et de résilier
        à tout moment, sans frais : la résiliation prend effet à la fin de la période déjà payée.
      </p>
      <button type="button" onClick={open} aria-disabled={pending ? true : undefined} className={`btn btn-md btn-outline ${pending ? "cursor-not-allowed opacity-60" : ""}`}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ExternalLink className="h-4 w-4" aria-hidden="true" />}
        Gérer mon abonnement
      </button>
      <p role="status" aria-live="polite" className="min-h-5 text-sm font-semibold text-destructive">{error}</p>
    </div>
  );
}

function RemoveLicence() {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);

  const remove = async () => {
    await removePremiumLicence();
    setConfirming(false);
    setDone(true);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Retirer la licence efface la clé de cet appareil uniquement. Cela ne résilie pas l'abonnement et ne le
        retire pas de vos autres appareils. Assurez-vous d'avoir conservé votre clé.
      </p>
      {confirming ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void remove()} className="btn btn-md btn-primary">Oui, retirer la licence</button>
          <button type="button" onClick={() => setConfirming(false)} className="btn btn-md btn-soft">Annuler</button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="btn btn-md btn-soft">
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Retirer la licence de cet appareil
        </button>
      )}
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {done ? "Licence retirée de cet appareil." : ""}
      </p>
    </div>
  );
}

export default function PremiumPage() {
  const state = usePremium();
  const online = useOnlineStatus();

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 md:px-6 md:pb-24 md:pt-10">
      <Breadcrumb current="Espace Premium" className="mb-8" />

      <header className="fade-up mb-10">
        <p className="eyebrow mb-3">Premium</p>
        <h1 className="mb-4">Espace Premium</h1>
        <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
          Pas de compte, pas de mot de passe : votre abonnement est rattaché à une clé de licence, enregistrée sur
          cet appareil. Vos fichiers, eux, restent traités dans votre navigateur.
        </p>
      </header>

      {!online && (
        <p role="status" className="mb-6 flex items-start gap-3 rounded-xl bg-secondary px-4 py-3 text-sm text-foreground">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          Vous êtes hors connexion : l'activation d'une clé et la gestion de l'abonnement demandent Internet. Une
          licence déjà vérifiée reste utilisable.
        </p>
      )}

      <div className="space-y-6">
        <section aria-labelledby="etat-titre" className="card-elevated p-6 md:p-8">
          <h2 id="etat-titre" className="sr-only">État de la licence</h2>
          <div aria-live="polite">
            <StatusCard state={state} />
          </div>
        </section>

        {state.licenceKey && (
          <section aria-labelledby="cle-titre" className={CARD}>
            <h2 id="cle-titre" className="mb-2 !text-xl">Conservez votre clé</h2>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              La clé n'est pas envoyée automatiquement par courriel. Gardez-en une copie en lieu sûr : elle seule
              permet d'activer Premium sur un autre appareil. En cas de perte, écrivez à{" "}
              <a href={`mailto:${COMPANY.email}`} className="font-semibold text-primary underline">{COMPANY.email}</a>{" "}
              avec l'adresse électronique utilisée lors du paiement.
            </p>
            <LicenceKeyBox licenceKey={state.licenceKey} />
          </section>
        )}

        <section aria-labelledby="activer-titre" className={CARD}>
          <h2 id="activer-titre" className="mb-2 !text-xl">Activer Premium avec une clé</h2>
          <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
            Sur un nouvel appareil ou un autre navigateur, collez la clé reçue après votre paiement.
          </p>
          <ActivationForm hasLicence={!!state.licenceKey} />
        </section>

        {state.licenceKey && (
          <>
            <section aria-labelledby="abonnement-titre" className={CARD}>
              <h2 id="abonnement-titre" className="mb-3 !text-xl">Abonnement</h2>
              <ManageSubscription licenceKey={state.licenceKey} />
            </section>
            <section aria-labelledby="retirer-titre" className={CARD}>
              <h2 id="retirer-titre" className="mb-3 !text-xl">Retirer la licence</h2>
              <RemoveLicence />
            </section>
          </>
        )}

        {!state.premium && !state.loading && (
          <Link to="/tarifs" className="btn btn-lg btn-primary w-full sm:w-auto">
            Voir l'offre Premium <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}
