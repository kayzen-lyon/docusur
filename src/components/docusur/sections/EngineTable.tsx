import { MonitorSmartphone } from "lucide-react";
import { PROCESSING_ENGINES } from "./engines";

const RUNS_IN = "Dans votre navigateur";

/** Tableau transparent des moteurs : lequel, pour quoi faire, exécuté où. */
export function EngineTable() {
  return (
    <>
      {/* Grand écran : tableau */}
      <div className="hidden overflow-hidden rounded-3xl border border-border bg-card shadow-e2 md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Moteurs de traitement utilisés par DocuSûr</caption>
          <thead>
            <tr className="bg-secondary">
              <th scope="col" className="px-6 py-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy">Moteur</th>
              <th scope="col" className="px-6 py-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy">Ce qu'il fait</th>
              <th scope="col" className="px-6 py-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy">Licence</th>
              <th scope="col" className="px-6 py-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy">S'exécute</th>
            </tr>
          </thead>
          <tbody>
            {PROCESSING_ENGINES.map((engine) => (
              <tr key={engine.name} className="border-t border-border transition-colors hover:bg-secondary/60">
                <th scope="row" className="whitespace-nowrap px-6 py-3.5 font-display font-bold text-navy">{engine.name}</th>
                <td className="px-6 py-3.5 text-muted-foreground">{engine.use}</td>
                <td className="whitespace-nowrap px-6 py-3.5 font-medium text-trust-blue">{engine.license}</td>
                <td className="whitespace-nowrap px-6 py-3.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 font-display text-xs font-bold text-primary">
                    <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" /> {RUNS_IN}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile : liste */}
      <ul className="space-y-3 md:hidden">
        {PROCESSING_ENGINES.map((engine) => (
          <li key={engine.name} className="rounded-2xl border border-border bg-card p-4 shadow-e1">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-display font-bold text-navy">{engine.name}</span>
              <span className="text-xs font-medium text-trust-blue">{engine.license}</span>
            </div>
            <p className="mb-2 text-sm text-muted-foreground">{engine.use}</p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 font-display text-xs font-bold text-primary">
              <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" /> {RUNS_IN}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
