import { FileSpreadsheet, FileText, FileType2, Image as ImageIcon, type LucideIcon } from "lucide-react";
import { Reveal } from "../ui/Reveal";

/**
 * Formats réellement acceptés en entrée par au moins un outil
 * (champ `accept` de lib/pdf/tool-config.ts).
 */
const FORMAT_GROUPS: { label: string; icon: LucideIcon; formats: string[] }[] = [
  { label: "Documents", icon: FileText, formats: ["PDF", "DOCX", "PPTX"] },
  { label: "Images", icon: ImageIcon, formats: ["JPG", "PNG", "WebP", "BMP", "HEIC"] },
  { label: "Tableurs", icon: FileSpreadsheet, formats: ["XLSX", "XLS", "CSV"] },
  { label: "Texte et données", icon: FileType2, formats: ["TXT", "Markdown", "HTML", "JSON"] },
];

/** Bandeau « tous les formats pris en charge », regroupés par nature. */
export function FormatStrip() {
  return (
    <section className="section-y" aria-labelledby="formats">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <Reveal className="card-elevated p-6 md:p-10">
          <div className="mb-8 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="eyebrow mb-3">Formats pris en charge</p>
              <h2 id="formats" className="!text-[length:clamp(1.5rem,1.2rem_+_1.2vw,2.125rem)]">
                Vos fichiers du quotidien, tels quels.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Chaque outil indique les formats qu'il accepte au moment du dépôt.
            </p>
          </div>

          <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FORMAT_GROUPS.map((group) => (
              <div key={group.label}>
                <dt className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-navy">
                  <group.icon className="h-4 w-4 text-primary" aria-hidden="true" /> {group.label}
                </dt>
                <dd className="flex flex-wrap gap-2">
                  {group.formats.map((format) => (
                    <span
                      key={format}
                      className="inline-flex h-9 items-center rounded-full border border-border bg-secondary px-3.5 font-display text-xs font-bold tracking-wide text-foreground"
                    >
                      {format}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
