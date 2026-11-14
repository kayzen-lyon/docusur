import { Check, CloudOff, Cpu, Lock, UserX, WifiOff } from "lucide-react";
import { SITE_URL } from "@/lib/site";

function Sheet({ done = false }: { done?: boolean }) {
  return (
    <div className="relative aspect-[3/4] w-16 shrink-0 rounded-lg border border-border bg-card p-2 shadow-e2 sm:w-20 sm:p-2.5">
      <span className="mb-2 inline-block rounded bg-primary/10 px-1.5 py-0.5 font-display text-[9px] font-bold leading-none text-primary">
        PDF
      </span>
      <span className="mb-1.5 block h-1 w-full rounded-full bg-secondary" />
      <span className="mb-1.5 block h-1 w-4/5 rounded-full bg-secondary" />
      <span className="mb-1.5 block h-1 w-full rounded-full bg-secondary" />
      <span className="block h-1 w-3/5 rounded-full bg-secondary" />
      {done && (
        <span className="illu-check absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald text-background shadow-e2">
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      )}
    </div>
  );
}

const CHIP =
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 font-display text-[11px] font-bold text-navy shadow-e3";

/**
 * Illustration du héros, en HTML et CSS seuls : un PDF entre dans le
 * navigateur, y est traité, et ressort — sans passer par un serveur.
 * Les animations sont coupées par `prefers-reduced-motion`.
 */
export function HeroIllustration() {
  const host = SITE_URL.replace("https://", "");

  return (
    <div
      role="img"
      aria-label="Illustration : un fichier PDF est traité dans le navigateur, sans être envoyé à un serveur."
      className="relative isolate mx-auto w-full max-w-[520px] select-none"
    >
      <div aria-hidden="true">
        <div className="pointer-events-none absolute -inset-8 -z-10 rounded-[48px] bg-[radial-gradient(60%_60%_at_50%_40%,hsl(var(--primary)/0.14),transparent_70%)]" />

        <div className="card-elevated overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border bg-secondary px-4 py-3">
            <span className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-border-strong/50" />
              <span className="h-2.5 w-2.5 rounded-full bg-border-strong/50" />
              <span className="h-2.5 w-2.5 rounded-full bg-border-strong/50" />
            </span>
            <span className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[11px] font-semibold text-muted-foreground">
              <Lock className="h-3 w-3 shrink-0 text-emerald" />
              <span className="truncate">{host}</span>
            </span>
          </div>

          <div className="p-5 sm:p-8">
            <div className="flex items-center gap-2 sm:gap-3">
              <Sheet />
              <span className="illu-flow h-0.5 min-w-3 flex-1" />
              <span className="relative shrink-0">
                <span className="illu-ring absolute inset-0 rounded-2xl border-2 border-primary" />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-deep shadow-e3 sm:h-16 sm:w-16">
                  <Cpu className="h-7 w-7 text-gold-bright sm:h-8 sm:w-8" />
                </span>
              </span>
              <span className="illu-flow h-0.5 min-w-3 flex-1" />
              <Sheet done />
            </div>

            <div className="mt-7">
              <div className="mb-2 flex items-center justify-between gap-3 font-display text-xs font-bold text-navy">
                <span>Traitement sur votre appareil</span>
                <span className="text-muted-foreground">mémoire du navigateur</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-secondary">
                <span className="illu-progress block h-full w-full rounded-full bg-primary" />
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-xl bg-secondary px-4 py-3 text-xs font-semibold text-muted-foreground">
              <CloudOff className="h-4 w-4 shrink-0 text-primary" />
              <span>Aucun fichier envoyé sur Internet</span>
            </div>
          </div>
        </div>

        <span className={`${CHIP} illu-float absolute -top-4 right-2 sm:-right-3`}>
          <WifiOff className="h-3.5 w-3.5 text-primary" /> Hors ligne après chargement
        </span>
        <span className={`${CHIP} illu-float-slow absolute -bottom-4 left-2 sm:-left-3`}>
          <UserX className="h-3.5 w-3.5 text-primary" /> Sans compte
        </span>
      </div>
    </div>
  );
}
