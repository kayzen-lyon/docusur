import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Building2, Check, Crown, Loader2, Mail, ShieldCheck, Zap } from "lucide-react";
import { tools } from "@/constants/tools";
import { usePremium } from "@/hooks/use-premium";
import { formatFileSize } from "@/lib/pdf/download";
import { errorCodeOf, premiumErrorMessage, startCheckout } from "@/lib/premium/api";
import { yearlySavingPercent } from "@/lib/premium/limits";
import { PLAN_LIMITS, PREMIUM_ONLY_TOOLS, PRICES, TECHNICAL_LIMITS, type BillingPlan } from "@/lib/premium/plans";
import { CONTACT_MAILTO } from "@/lib/site";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { Faq } from "@/components/docusur/ui/Faq";
import { Reveal } from "@/components/docusur/ui/Reveal";
import { SectionHeading } from "@/components/docusur/ui/SectionHeading";
import { PRICING_FAQ } from "@/components/docusur/sections/faq-content";

// Page « Tarifs » quand l'offre Premium est ouverte (VITE_PREMIUM_ENABLED).
// Tous les chiffres — prix, plafonds, nombre d'outils — sont lus dans
// plans.ts et dans la liste des outils : aucun n'est écrit en dur ici.

const free = PLAN_LIMITS.free;
const full = TECHNICAL_LIMITS;
const freeToolCount = tools.length - PREMIUM_ONLY_TOOLS.length;
const saving = yearlySavingPercent(PRICES.monthly.amount, PRICES.yearly.amount);

const FREE_FEATURES = [
  `${freeToolCount} outils sur ${tools.length} : PDF, images, Office`,
  `Jusqu'à ${formatFileSize(free.maxFileBytes)} par fichier`,
  `Jusqu'à ${formatFileSize(free.maxTotalBytes)} et ${free.maxFilesPerTask} fichiers par opération`,
  "Traitement 100 % local, sans compte",
  "Ni publicité, ni traceur tiers",
];

const PREMIUM_FEATURES = [
  `Les ${tools.length} outils, reconnaissance de texte (OCR) comprise`,
  `Jusqu'à ${formatFileSize(full.maxFileBytes)} par fichier`,
  `Jusqu'à ${formatFileSize(full.maxTotalBytes)} par opération, et autant de fichiers que l'outil en accepte`,
  "Traitement 100 % local : vos fichiers ne sont jamais envoyés",
  "Sans compte : une clé de licence, à saisir aussi sur vos autres appareils",
];

const PLAN_CHOICES: { id: BillingPlan; label: string }[] = [
  { id: "monthly", label: "Mensuel" },
  { id: "yearly", label: "Annuel" },
];

const PRO_FEATURES = ["Instance à vos couleurs, sous votre domaine", "Accompagnement au déploiement", "Assistance par courriel"];

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="mb-8 flex-1 space-y-3.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-3 text-[15px] text-foreground">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function PlanToggle({ plan, onChange }: { plan: BillingPlan; onChange: (plan: BillingPlan) => void }) {
  return (
    <div role="group" aria-label="Rythme de facturation" className="mx-auto mb-10 flex w-fit rounded-full border border-border bg-card p-1 shadow-e1">
      {PLAN_CHOICES.map((choice) => {
        const selected = choice.id === plan;
        return (
          <button
            key={choice.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(choice.id)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-display text-sm font-bold transition-colors ${
              selected ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-primary"
            }`}
          >
            {choice.label}
            {choice.id === "yearly" && saving > 0 && (
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${selected ? "bg-white/20" : "bg-primary/10 text-primary"}`}>
                −{saving} %
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function PremiumPrice({ plan }: { plan: BillingPlan }) {
  const price = PRICES[plan];
  return (
    <div className="mb-6" aria-live="polite">
      <p className="flex items-baseline gap-2">
        <span className="font-display text-5xl font-extrabold tracking-tight text-navy">{price.amount} €</span>
        <span className="text-sm text-muted-foreground">{plan === "yearly" ? "par an" : "par mois"}</span>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {plan === "yearly"
          ? `Soit ${price.perMonth} € par mois, réglés en une fois chaque année.`
          : `Ou ${PRICES.yearly.label}, soit ${PRICES.yearly.perMonth} € par mois.`}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        TVA non applicable, art. L. 233-3 du CIBS. Abonnement reconduit automatiquement, résiliable à tout moment depuis
        l'<Link to="/premium" className="font-semibold text-primary underline">espace Premium</Link>.
      </p>
    </div>
  );
}

function CheckoutBox({ plan }: { plan: BillingPlan }) {
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [nudge, setNudge] = useState(false);
  const consentId = useId();
  const errorId = useId();

  const checkout = async () => {
    if (pending) return;
    if (!consent) {
      setNudge(true);
      return;
    }
    setPending(true);
    setError("");
    try {
      // Le paiement a lieu chez Stripe : seule la formule choisie est transmise.
      window.location.assign(await startCheckout(plan));
    } catch (failure) {
      setError(premiumErrorMessage(errorCodeOf(failure)));
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <label htmlFor={consentId} className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-relaxed text-foreground">
        <input
          id={consentId}
          type="checkbox"
          checked={consent}
          onChange={(event) => {
            setConsent(event.target.checked);
            setNudge(false);
          }}
          className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
        />
        <span>
          J'accepte les <Link to="/cgv" className="font-semibold text-primary underline">conditions générales</Link> et je
          demande que l'abonnement commence dès le paiement, avant la fin du délai de rétractation de 14 jours.
        </span>
      </label>
      <button
        type="button"
        onClick={checkout}
        aria-disabled={!consent || pending ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`btn btn-lg btn-primary w-full ${!consent || pending ? "cursor-not-allowed opacity-60 shadow-none" : ""}`}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Crown className="h-4 w-4" aria-hidden="true" />}
        {pending ? "Ouverture du paiement…" : "Passer à Premium"}
      </button>
      <div role="status" aria-live="polite" className="min-h-5 text-sm">
        {nudge && !consent && <p className="font-semibold text-destructive">Cochez la case ci-dessus pour continuer.</p>}
        {error && <p id={errorId} className="font-semibold text-destructive">{error}</p>}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Paiement sécurisé sur la page de Stripe. Après le paiement, votre clé de licence s'affiche : conservez-la,
        elle n'est pas envoyée automatiquement par courriel.
      </p>
    </div>
  );
}

function ActiveBox() {
  return (
    <div className="space-y-4" role="status">
      <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm font-semibold text-primary">
        Premium est actif sur cet appareil.
      </p>
      <Link to="/premium" className="btn btn-lg btn-outline w-full">
        Ouvrir l'espace Premium <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

export default function TarifsPremiumPage() {
  const [plan, setPlan] = useState<BillingPlan>("yearly");
  const { premium } = usePremium();

  return (
    <div className="mx-auto max-w-5xl px-4 pb-14 pt-8 md:px-6 md:pb-24 md:pt-10">
      <Breadcrumb current="Tarifs" className="mb-8" />

      <div className="fade-up mb-10 text-center">
        <p className="eyebrow mb-4">Tarifs</p>
        <h1 className="mb-5">
          Gratuit avec des plafonds, <span className="text-primary">Premium sans compte.</span>
        </h1>
        <p className="mx-auto max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
          Les outils restent utilisables gratuitement, dans la limite de plafonds. Premium lève ces plafonds et ouvre
          la reconnaissance de texte. Dans les deux cas, vos fichiers ne quittent pas votre appareil.
        </p>
      </div>

      <PlanToggle plan={plan} onChange={setPlan} />

      <div className="grid gap-8 md:grid-cols-2 md:gap-6 lg:gap-8">
        <section aria-labelledby="offre-gratuite" className="fade-up fade-up-1 relative flex flex-col rounded-3xl border border-border bg-card p-8 shadow-e2 md:p-10">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-navy">
            <Zap className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 id="offre-gratuite" className="mb-1 !text-2xl">Gratuit</h2>
          <p className="mb-6 text-sm leading-relaxed text-muted-foreground">Pour les documents du quotidien.</p>
          <p className="mb-6 flex items-baseline gap-2">
            <span className="font-display text-5xl font-extrabold tracking-tight text-navy">0 €</span>
            <span className="text-sm text-muted-foreground">sans engagement</span>
          </p>
          <FeatureList items={FREE_FEATURES} />
          <Link to="/outils" className="btn btn-lg btn-outline">
            Ouvrir les outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>

        <section aria-labelledby="offre-premium" className="fade-up fade-up-2 card-elevated relative flex flex-col border-primary p-8 md:p-10">
          <span className="absolute -top-3.5 left-8 rounded-full bg-primary px-4 py-1.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-primary-foreground shadow-e2">
            Plafonds levés
          </span>
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Crown className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 id="offre-premium" className="mb-1 !text-2xl">Premium</h2>
          <p className="mb-6 text-sm leading-relaxed text-muted-foreground">Pour les gros fichiers, les lots et l'OCR.</p>
          <PremiumPrice plan={plan} />
          <FeatureList items={PREMIUM_FEATURES} />
          {premium ? <ActiveBox /> : <CheckoutBox plan={plan} />}
        </section>
      </div>

      <p className="fade-up fade-up-3 mx-auto mt-10 flex max-w-2xl items-start justify-center gap-2.5 text-center text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Gratuit ou Premium, tous les traitements sont effectués localement dans votre navigateur. Seuls le paiement
          (chez Stripe) et la vérification de la licence passent par Internet.{" "}
          <Link to="/premium" className="font-semibold text-primary underline">Déjà abonné ? Saisir ma clé de licence</Link>
        </span>
      </p>

      <section aria-labelledby="offre-pro" className="card-surface mx-auto mt-12 flex max-w-3xl flex-col gap-5 p-6 sm:flex-row sm:items-center md:p-8">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-navy">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <h2 id="offre-pro" className="!text-xl">
            Professionnel <span className="text-sm font-semibold text-muted-foreground">— en préparation, sur devis</span>
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{PRO_FEATURES.join(" · ")}.</p>
        </div>
        <a href={CONTACT_MAILTO} className="btn btn-md btn-outline shrink-0">
          <Mail className="h-4 w-4" aria-hidden="true" /> Nous écrire
        </a>
      </section>

      <section className="mx-auto mt-16 max-w-3xl md:mt-24" aria-labelledby="faq-tarifs">
        <Reveal>
          <SectionHeading id="faq-tarifs" eyebrow="Questions fréquentes" title="Gratuit ou Premium ?" className="mb-8" />
          <Faq items={PRICING_FAQ} />
        </Reveal>
      </section>
    </div>
  );
}
