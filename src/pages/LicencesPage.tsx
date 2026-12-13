import { Link } from "react-router-dom";
import { ArrowRight, Scale } from "lucide-react";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { OPEN_SOURCE_LIBS } from "@/components/docusur/sections/engines";
import { COMPANY } from "@/lib/site";

const TH = "px-5 py-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy";

export default function LicencesPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 pt-8 pb-16 md:pt-10 md:pb-24">
      <Breadcrumb current="Licences open source" className="mb-6" />

      <header className="fade-up mb-10">
        <p className="eyebrow mb-3">Transparence</p>
        <h1 className="mb-4 !text-[length:clamp(2rem,1.4rem_+_2.4vw,3.25rem)]">Licences open source</h1>
        <p className="measure text-muted-foreground leading-relaxed">
          DocuSûr est construit sur des logiciels libres qui s'exécutent entièrement dans votre navigateur.
          Aucun de vos fichiers n'est envoyé à un serveur. Nous remercions ces projets et publions ici leurs licences.
        </p>
        <p className="mt-4 font-display text-sm font-bold text-navy">{OPEN_SOURCE_LIBS.length} composants référencés</p>
      </header>

      {/* Grand écran : tableau */}
      <div className="fade-up fade-up-1 hidden overflow-hidden rounded-3xl border border-border bg-card shadow-e2 md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Bibliothèques open source utilisées par DocuSûr et leurs licences</caption>
          <thead>
            <tr className="bg-secondary">
              <th scope="col" className={TH}>Bibliothèque</th>
              <th scope="col" className={TH}>Licence</th>
              <th scope="col" className={TH}>Usage</th>
            </tr>
          </thead>
          <tbody>
            {OPEN_SOURCE_LIBS.map((lib) => (
              <tr key={lib.name} className="border-t border-border transition-colors hover:bg-secondary/60">
                <th scope="row" className="px-5 py-3.5 font-display font-bold text-navy whitespace-nowrap">{lib.name}</th>
                <td className="px-5 py-3.5 text-trust-blue font-medium">{lib.license}</td>
                <td className="px-5 py-3.5 text-muted-foreground">{lib.use}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile : une carte par bibliothèque, sans défilement horizontal */}
      <ul className="fade-up fade-up-1 space-y-3 md:hidden">
        {OPEN_SOURCE_LIBS.map((lib) => (
          <li key={lib.name} className="rounded-2xl border border-border bg-card p-4 shadow-e1">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-display font-bold text-navy">{lib.name}</span>
              <span className="text-xs font-medium text-trust-blue">{lib.license}</span>
            </div>
            <p className="text-sm text-muted-foreground">{lib.use}</p>
          </li>
        ))}
      </ul>

      <div className="card-surface mt-8 flex items-start gap-4 p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Scale className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-sm leading-relaxed text-muted-foreground">
          DocuSûr est un logiciel libre, publié sous licence AGPL-3.0, comme MuPDF qu'il intègre. Son code source
          complet est public :{" "}
          <a href={COMPANY.sourceCode} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">
            {COMPANY.sourceCode.replace("https://", "")}
          </a>
          . Vous pouvez le lire, le vérifier, le modifier et le redistribuer aux conditions de cette licence. Les autres
          composants sont sous licences permissives (MIT, Apache-2.0, BSD, ISC).
        </p>
      </div>

      <Link
        to="/securite"
        className="no-print mt-6 inline-flex min-h-11 items-center gap-1 font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
      >
        Voir comment ces moteurs sont utilisés <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
