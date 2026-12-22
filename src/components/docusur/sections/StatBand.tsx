import { tools } from "@/constants/tools";
import { formatFileSize } from "@/lib/pdf/download";
import { TECHNICAL_LIMITS } from "@/lib/limits";
import { NumberTicker } from "../ui/NumberTicker";
import { TOOL_CATEGORIES } from "./categories";

/** Chiffres tirés du code : nombre d'outils, de familles, limites, prix. */
const STATS = [
  { value: String(tools.length), label: "outils gratuits" },
  { value: String(TOOL_CATEGORIES.length), label: "familles d'outils" },
  { value: "0", label: "fichier téléversé" },
  { value: formatFileSize(TECHNICAL_LIMITS.maxFileBytes), label: "acceptés par fichier" },
];

export function StatBand() {
  return (
    <section className="border-y border-border bg-surface-sunken" aria-label="DocuSûr en chiffres">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 px-4 md:grid-cols-4 md:px-6">
        {STATS.map((stat, index) => (
          <div
            key={stat.label}
            className={`flex flex-col-reverse items-center gap-1 px-2 py-6 text-center md:py-8 ${
              index > 0 ? "md:border-l md:border-border" : ""
            } ${index % 2 === 1 ? "border-l border-border" : ""} ${index > 1 ? "border-t border-border md:border-t-0" : ""}`}
          >
            <dt className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground md:text-xs">
              {stat.label}
            </dt>
            <dd className="font-display text-3xl font-extrabold tracking-tight text-navy md:text-4xl">
              <NumberTicker value={stat.value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
