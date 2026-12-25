import { ShieldCheck, Cpu, EyeOff, Lock, Code2, Database, Mail, Scale, ArrowRight, FileInput, FileOutput } from "lucide-react";
import { Link } from "react-router-dom";
import { CONTACT_MAILTO, HOST } from "@/lib/site";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { Faq } from "@/components/docusur/ui/Faq";
import { Reveal } from "@/components/docusur/ui/Reveal";
import { SectionHeading } from "@/components/docusur/ui/SectionHeading";
import { EngineTable } from "@/components/docusur/sections/EngineTable";
import { SECURITY_FAQ } from "@/components/docusur/sections/faq-content";

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Aucun téléversement",
    description:
      "Vos fichiers ne quittent jamais votre appareil : tout le traitement s'exécute dans votre navigateur, sans envoi à un serveur.",
  },
  {
    icon: Cpu,
    title: "Traitement en mémoire",
    description:
      "Les moteurs PDF tournent en WebAssembly dans l'onglet. Fermez-le : le document en cours de traitement disparaît de la mémoire.",
  },
  {
    icon: EyeOff,
    title: "Ni compte, ni publicité",
    description:
      "Aucune inscription, aucun cookie publicitaire, aucun traceur tiers. Les visites du site sont comptées sans adresse IP.",
  },
];

const TECH = [
  {
    icon: Lock,
    title: "Chiffrement AES-256",
    desc: "L'outil « Protéger » chiffre le PDF sur votre appareil, au format standard lisible par tout lecteur.",
  },
  {
    icon: Code2,
    title: "Moteurs open source",
    desc: "pdf-lib, pdf.js, MuPDF, qpdf et Tesseract : la liste et les licences sont publiées.",
  },
  {
    icon: Database,
    title: "Stockage local minimal",
    desc: "Seuls votre thème et l'historique des noms de fichiers (une heure) restent dans votre navigateur.",
  },
];

/** Parcours d'un fichier, étape par étape — tout se passe sur l'appareil. */
const JOURNEY = [
  { icon: FileInput, title: "Vous déposez un fichier", desc: "Le navigateur l'ouvre depuis votre disque. Aucune requête réseau ne le transporte." },
  { icon: Cpu, title: "Le moteur le traite", desc: "Le calcul s'exécute en WebAssembly, dans la mémoire de l'onglet." },
  { icon: FileOutput, title: "Vous enregistrez le résultat", desc: "Le fichier produit est proposé au téléchargement depuis la mémoire, pas depuis un serveur." },
];

const LIMITS = [
  `Le site lui-même est servi par ${HOST.name} (États-Unis), qui traite les données techniques de connexion (adresse IP, journaux). Vos documents, eux, ne lui sont jamais transmis.`,
  "L'outil « Mention de signature » appose un texte visible : ce n'est pas une signature électronique au sens du règlement eIDAS.",
  "La première utilisation d'un outil télécharge son moteur depuis notre site ; il fonctionne ensuite hors ligne.",
];

const SecurityPage = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-14 md:pt-10 md:pb-20">
      <Breadcrumb current="Sécurité" className="mb-8" />

      <div className="text-center mb-14 md:mb-16 fade-up">
        <p className="eyebrow mb-4">Sécurité</p>
        <h1 className="mb-5 mx-auto max-w-4xl">
          Votre confidentialité n'est pas une option. <span className="text-primary">C'est notre architecture.</span>
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
          DocuSûr protège vos documents par un principe simple : ils sont traités sur votre appareil et ne sont
          envoyés nulle part.
        </p>
      </div>

      <ul className="grid md:grid-cols-3 gap-6 mb-16 md:mb-24 fade-up fade-up-1">
        {PILLARS.map((pillar) => (
          <li
            key={pillar.title}
            className="group rounded-2xl border border-border bg-card p-8 shadow-e2 transition-all duration-300 ease-apple hover:-translate-y-1 hover:shadow-e4 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mb-6 transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground">
              <pillar.icon className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="!text-xl mb-3">{pillar.title}</h2>
            <p className="text-muted-foreground leading-relaxed text-[15px]">{pillar.description}</p>
          </li>
        ))}
      </ul>

      {/* Parcours d'un fichier */}
      <section className="mb-16 md:mb-24" aria-labelledby="parcours">
        <Reveal>
          <SectionHeading
            id="parcours"
            eyebrow="Le parcours d'un fichier"
            title="De votre disque à votre disque."
            lead="Entre le dépôt et le téléchargement, votre document ne passe par aucun serveur."
          />
        </Reveal>
        <ol className="mt-10 grid gap-4 md:grid-cols-3 md:gap-6">
          {JOURNEY.map((step, index) => (
            <li key={step.title}>
              <Reveal delay={index * 90} className="card-surface relative h-full p-6 md:p-7">
                <span className="mb-4 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-deep shadow-e2">
                    <step.icon className="h-5 w-5 text-gold-bright" aria-hidden="true" />
                  </span>
                  <span className="font-display text-xs font-bold uppercase tracking-[0.1em] text-primary">
                    Étape {index + 1}
                  </span>
                </span>
                <h3 className="mb-2 !text-lg">{step.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{step.desc}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <Reveal>
        <section className="band-navy p-8 md:p-12 rounded-3xl mb-16 md:mb-24 overflow-hidden" aria-labelledby="dans-le-navigateur">
          <h2 id="dans-le-navigateur" className="mb-10 text-center !text-[length:clamp(1.5rem,1.2rem_+_1.2vw,2.125rem)]">
            Ce qui se passe réellement dans votre navigateur.
          </h2>
          <div className="grid md:grid-cols-3 gap-10">
            {TECH.map((tech) => (
              <div key={tech.title} className="flex flex-col items-center text-center">
                <div className="w-14 h-14 bg-white/10 border border-white/15 rounded-xl flex items-center justify-center mb-4">
                  <tech.icon className="w-7 h-7 text-gold-bright" aria-hidden="true" />
                </div>
                <h3 className="!text-lg mb-1">{tech.title}</h3>
                <p className="text-white/75 text-sm leading-relaxed">{tech.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      {/* Moteurs utilisés */}
      <section className="mb-16 md:mb-24" aria-labelledby="moteurs">
        <Reveal className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            id="moteurs"
            align="left"
            eyebrow="Transparence"
            title="Les moteurs utilisés."
            lead="Chaque traitement repose sur une bibliothèque open source identifiée. Toutes s'exécutent dans votre navigateur."
          />
          <Link
            to="/licences"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
          >
            Toutes les licences <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Reveal>
        <Reveal>
          <EngineTable />
        </Reveal>
      </section>

      <section className="mb-16 md:mb-24" aria-labelledby="limites">
        <Reveal>
          <div className="flex items-center gap-3 mb-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Scale className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 id="limites" className="!text-[length:clamp(1.5rem,1.2rem_+_1.2vw,2.125rem)]">
              Ce que nous ne prétendons pas
            </h2>
          </div>
          <ul className="space-y-3">
            {LIMITS.map((limit) => (
              <li
                key={limit}
                className="card-surface border-l-4 border-primary/40 p-5 text-[15px] text-muted-foreground leading-relaxed"
              >
                {limit}
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      {/* Questions fréquentes */}
      <section className="mx-auto mb-16 max-w-3xl md:mb-24" aria-labelledby="faq-securite">
        <Reveal>
          <SectionHeading id="faq-securite" eyebrow="Questions fréquentes" title="Vérifiez par vous-même." className="mb-8" />
          <Faq items={SECURITY_FAQ} />
        </Reveal>
      </section>

      <Reveal>
        <section className="text-center card-surface p-8 md:p-12" aria-labelledby="contact-securite">
          <h2 id="contact-securite" className="mb-4 !text-[length:clamp(1.5rem,1.2rem_+_1.2vw,2.125rem)]">
            Une question sur la sécurité ?
          </h2>
          <p className="text-muted-foreground mb-8 max-w-xl mx-auto">
            Écrivez-nous : nous répondons précisément sur le fonctionnement des outils et sur ce qui est, ou non, conservé.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a href={CONTACT_MAILTO} className="btn btn-md btn-primary">
              <Mail className="w-4 h-4" aria-hidden="true" /> Nous écrire
            </a>
            <Link to="/licences" className="btn btn-md btn-outline">
              Voir les licences open source
            </Link>
          </div>
        </section>
      </Reveal>
    </div>
  );
};

export default SecurityPage;
