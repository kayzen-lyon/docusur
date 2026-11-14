import { Download, MousePointerClick, Upload } from "lucide-react";
import { tools } from "@/constants/tools";
import { Reveal } from "../ui/Reveal";
import { SectionHeading } from "../ui/SectionHeading";

const STEPS = [
  {
    icon: MousePointerClick,
    title: "Choisissez un outil",
    text: `Parcourez les ${tools.length} outils classés par famille, ou cherchez-en un par son nom.`,
  },
  {
    icon: Upload,
    title: "Déposez votre fichier",
    text: "Il est ouvert par votre navigateur et traité dans sa mémoire. Rien n'est téléversé.",
  },
  {
    icon: Download,
    title: "Récupérez le résultat",
    text: "Le fichier produit s'enregistre directement depuis votre appareil. Votre original n'est pas modifié.",
  },
];

/** « Comment ça marche » : trois étapes reliées par un filet sur grand écran. */
export function HowItWorks() {
  return (
    <section className="section-y" aria-labelledby="comment-ca-marche">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <Reveal>
          <SectionHeading
            id="comment-ca-marche"
            eyebrow="Comment ça marche"
            title="Trois gestes, aucun envoi."
            lead="Pas de compte à créer, pas de logiciel à installer : ouvrez un outil et travaillez."
          />
        </Reveal>

        <div className="relative mt-12 md:mt-16">
          <span
            className="pointer-events-none absolute left-[16.6%] right-[16.6%] top-8 hidden border-t-2 border-dashed border-border md:block"
            aria-hidden="true"
          />
        <ol className="relative grid gap-6 md:grid-cols-3 md:gap-8">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Reveal delay={index * 90} className="relative flex gap-5 md:flex-col md:items-center md:gap-0 md:text-center">
                <span className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-navy-deep shadow-e3 md:mb-6">
                  <step.icon className="h-7 w-7 text-gold-bright" aria-hidden="true" />
                  <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary font-display text-xs font-bold text-primary-foreground shadow-e2">
                    <span className="sr-only">Étape </span>
                    {index + 1}
                  </span>
                </span>
                <div>
                  <h3 className="mb-2">{step.title}</h3>
                  <p className="text-[15px] leading-relaxed text-muted-foreground md:mx-auto md:max-w-xs">{step.text}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
        </div>
      </div>
    </section>
  );
}
