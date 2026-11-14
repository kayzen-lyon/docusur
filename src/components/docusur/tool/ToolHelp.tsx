import { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import type { ToolConfig } from "@/lib/pdf/types";
import { usePremium } from "@/hooks/use-premium";
import { isFreePlan } from "@/lib/premium/limits";
import { effectiveLimits, isPremiumOnlyTool } from "@/lib/premium/plans";
import { buildFaq, buildHowItWorks, type FaqEntry, type HelpPlan } from "@/lib/ux/tool-help";

const PREMIUM_TOOL_FAQ: FaqEntry = {
  question: "Cet outil est-il gratuit ?",
  answer:
    "Non : il fait partie de l'offre Premium. Tous les autres outils restent utilisables gratuitement, dans la limite des plafonds de l'offre gratuite. Dans les deux cas, le traitement a lieu dans votre navigateur.",
};

/**
 * « Comment ça marche » et questions fréquentes, déduits de la configuration
 * de l'outil (formats, nombre de fichiers, plafonds, options) et de l'offre
 * en cours quand Premium est proposé.
 */
export function ToolHelp({ config, toolId }: { config: ToolConfig; toolId?: string }) {
  const { enabled, premium } = usePremium();
  const plan = useMemo<HelpPlan>(
    () => ({ limits: effectiveLimits({ enabled, premium }), free: isFreePlan({ enabled, premium }) }),
    [enabled, premium],
  );
  const steps = useMemo(() => buildHowItWorks(config, plan), [config, plan]);
  const faq = useMemo(() => {
    const entries = buildFaq(config, plan);
    return enabled && toolId && isPremiumOnlyTool(toolId) ? [PREMIUM_TOOL_FAQ, ...entries] : entries;
  }, [config, plan, enabled, toolId]);

  return (
    <section aria-labelledby="aide-outil" className="mt-14 border-t border-border pt-10">
      <p className="eyebrow mb-2">Mode d'emploi</p>
      <h2 id="aide-outil" className="mb-6 text-2xl">Comment ça marche</h2>
      <ol className="space-y-3">
        {steps.map((step, index) => (
          <li key={step} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-sm font-bold text-navy"
            >
              {index + 1}
            </span>
            <span className="pt-0.5 text-sm leading-relaxed text-foreground">{step}</span>
          </li>
        ))}
      </ol>

      <h3 className="mb-3 mt-10 text-lg">Questions fréquentes</h3>
      <div className="divide-y divide-border rounded-2xl border border-border bg-card">
        {faq.map((entry) => (
          <details key={entry.question} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              {entry.question}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <p className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground">{entry.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
