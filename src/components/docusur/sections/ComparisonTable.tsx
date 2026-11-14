import { Info } from "lucide-react";
import { Reveal } from "../ui/Reveal";
import { SectionHeading } from "../ui/SectionHeading";
import { formatFileSize } from "@/lib/pdf/download";
import { PLAN_LIMITS, PRICES, TECHNICAL_LIMITS, isPremiumEnabled } from "@/lib/premium/plans";

// Offre Premium ouverte : prix et plafonds lus dans plans.ts. Drapeau absent : lignes d'origine.
const PREMIUM_ENABLED = isPremiumEnabled();

/**
 * Comparaison limitée à des faits vérifiables sur le fonctionnement :
 * un service « classique » désigne ici tout outil qui traite le fichier
 * sur son serveur. Aucun concurrent n'est nommé.
 */
const ROWS: { criterion: string; docusur: string; classic: string }[] = [
  {
    criterion: "Lieu du traitement",
    docusur: "Votre navigateur, sur votre appareil",
    classic: "Le serveur du service",
  },
  {
    criterion: "Téléversement du document",
    docusur: "Aucun",
    classic: "Nécessaire au traitement",
  },
  {
    criterion: "Compte utilisateur",
    docusur: "Aucun",
    classic: "Variable selon le service",
  },
  {
    criterion: "Hors ligne",
    docusur: "Oui, une fois l'outil chargé",
    classic: "Non : une connexion à chaque traitement",
  },
  {
    criterion: "Prix",
    docusur: PREMIUM_ENABLED ? `Gratuit avec des plafonds ; Premium à ${PRICES.monthly.label}` : "Gratuit",
    classic: "Variable selon le service",
  },
  {
    criterion: "Taille des fichiers",
    docusur: PREMIUM_ENABLED
      ? `${formatFileSize(PLAN_LIMITS.free.maxFileBytes)} par fichier en gratuit, ${formatFileSize(TECHNICAL_LIMITS.maxFileBytes)} avec Premium`
      : "300 Mo par fichier, 600 Mo au total",
    classic: "Variable selon l'offre",
  },
  {
    criterion: "Puissance de calcul",
    docusur: "Celle de votre appareil",
    classic: "Celle du serveur",
  },
];

const COL_DOCUSUR = "DocuSûr";
const COL_CLASSIC = "Service en ligne classique";

export function ComparisonTable() {
  return (
    <section className="section-y surface-sunken" aria-labelledby="comparaison">
      <div className="mx-auto max-w-5xl px-4 md:px-6">
        <Reveal>
          <SectionHeading
            id="comparaison"
            eyebrow="Ce qui change"
            title="Traité chez vous, plutôt que chez quelqu'un d'autre."
            lead="La différence tient à l'architecture : où le fichier est-il ouvert, et par qui ?"
          />
        </Reveal>

        {/* Grand écran : tableau */}
        <Reveal className="mt-12 hidden overflow-hidden rounded-3xl border border-border bg-card shadow-e3 md:block">
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">Comparaison entre DocuSûr et un service en ligne qui traite les fichiers sur son serveur</caption>
            <thead>
              <tr>
                <th scope="col" className="w-[28%] px-6 py-5 font-display text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  Critère
                </th>
                <th scope="col" className="w-[36%] border-x border-primary/25 bg-primary/5 px-6 py-5 font-display text-base font-extrabold text-primary">
                  {COL_DOCUSUR}
                </th>
                <th scope="col" className="px-6 py-5 font-display text-base font-bold text-navy">
                  {COL_CLASSIC}
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.criterion} className="border-t border-border">
                  <th scope="row" className="px-6 py-4 font-display font-bold text-navy">
                    {row.criterion}
                  </th>
                  <td className="border-x border-primary/25 bg-primary/5 px-6 py-4 font-semibold text-foreground">{row.docusur}</td>
                  <td className="px-6 py-4 text-muted-foreground">{row.classic}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>

        {/* Mobile : une carte par critère */}
        <ul className="mt-10 space-y-3 md:hidden">
          {ROWS.map((row) => (
            <li key={row.criterion} className="rounded-2xl border border-border bg-card p-5 shadow-e1">
              <h3 className="mb-3 !text-base">{row.criterion}</h3>
              <dl className="space-y-2 text-sm">
                <div className="rounded-xl bg-primary/5 px-3 py-2.5">
                  <dt className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-primary">{COL_DOCUSUR}</dt>
                  <dd className="font-semibold text-foreground">{row.docusur}</dd>
                </div>
                <div className="px-3 py-1">
                  <dt className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{COL_CLASSIC}</dt>
                  <dd className="text-muted-foreground">{row.classic}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>

        <Reveal className="mx-auto mt-6 flex max-w-3xl items-start gap-3 text-sm leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Le revers de ce choix : sur un appareil ancien ou avec un très gros document, le traitement local peut être
            plus lent qu'un serveur, et la mémoire du navigateur impose les limites de taille indiquées.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
