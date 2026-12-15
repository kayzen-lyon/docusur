import { Shield, Code2, Zap, MapPin, ArrowUpRight, FileText, Building, Hash } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { COMPANY } from "@/lib/site";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { Reveal } from "@/components/docusur/ui/Reveal";
import { FinalCta } from "@/components/docusur/sections/FinalCta";
import { TOOL_CATEGORIES } from "@/components/docusur/sections/categories";

const PILLARS = [
  {
    icon: Shield,
    title: "Vos fichiers restent chez vous",
    desc: "Chaque traitement s'exécute dans votre navigateur. Aucun document n'est envoyé à un serveur, ni au nôtre ni à un autre.",
  },
  {
    icon: Zap,
    title: "Rapide, sans attente d'envoi",
    desc: "Pas de téléversement, donc pas de file d'attente : la puissance utilisée est celle de votre appareil.",
  },
  {
    icon: Code2,
    title: "Bâti sur des moteurs ouverts",
    desc: "DocuSûr s'appuie sur des bibliothèques open source reconnues, dont nous publions la liste et les licences.",
  },
];

const STEPS = [
  { num: "1", title: "Traitement en mémoire", desc: "Le document est lu et transformé dans l'onglet du navigateur." },
  { num: "2", title: "Aucun téléversement", desc: "Vos fichiers ne sont envoyés à aucun serveur." },
  { num: "3", title: "Aucun entraînement", desc: "Vos documents ne servent à entraîner aucun modèle." },
];

const FACT_LABEL = "block text-[10px] uppercase tracking-[0.12em] font-display font-bold text-muted-foreground mb-1";

const AboutPage = () => {
  return (
    <div>
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-14 md:pt-10 md:pb-20">
        <Breadcrumb current="À propos" className="mb-8" />

        <div className="text-center mb-14 md:mb-16">
          <p className="fade-up eyebrow mb-4">À propos</p>
          <h1 className="fade-up fade-up-1 mb-6">
            Plus qu'un outil,
            <br />
            <span className="text-primary">un principe : rien ne sort.</span>
          </h1>
          <p className="fade-up fade-up-2 text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            DocuSûr est né d'une conviction : manipuler un PDF ne devrait pas obliger à le confier à un inconnu.
            C'est un service de {COMPANY.name}, agence web pour la France et l'Europe.
          </p>
          <dl className="fade-up fade-up-3 mx-auto mt-10 grid max-w-xl grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-card shadow-e2">
            <div className="flex flex-col-reverse px-2 py-5">
              <dt className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">outils</dt>
              <dd className="font-display text-3xl font-extrabold tracking-tight text-navy">{tools.length}</dd>
            </div>
            <div className="flex flex-col-reverse px-2 py-5">
              <dt className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">familles</dt>
              <dd className="font-display text-3xl font-extrabold tracking-tight text-navy">{TOOL_CATEGORIES.length}</dd>
            </div>
            <div className="flex flex-col-reverse px-2 py-5">
              <dt className="font-display text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">fichier envoyé</dt>
              <dd className="font-display text-3xl font-extrabold tracking-tight text-primary">0</dd>
            </div>
          </dl>
        </div>

        <ul className="grid md:grid-cols-3 gap-6 mb-16 md:mb-24">
          {PILLARS.map((pillar, i) => (
            <li key={pillar.title}>
              <Reveal
                delay={i * 80}
                className="group card-surface h-full p-8 transition-shadow duration-300 ease-apple hover:shadow-e3"
              >
                <div className="w-12 h-12 bg-navy-deep rounded-xl flex items-center justify-center mb-6 shadow-e3">
                  <pillar.icon className="text-gold-bright w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="!text-xl mb-3">{pillar.title}</h2>
                <p className="text-muted-foreground leading-relaxed text-[15px]">{pillar.desc}</p>
              </Reveal>
            </li>
          ))}
        </ul>

        <div className="grid md:grid-cols-2 gap-12 md:gap-16 items-center mb-16 md:mb-24">
          <Reveal>
            <p className="eyebrow mb-3">L'atelier</p>
            <h2 className="mb-6">
              Conçu par KAYZEN,
              <br />
              <span className="text-primary">exécuté sur votre appareil.</span>
            </h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>
                Nous concevons DocuSûr avec les mêmes exigences que pour les sites et applications de nos clients,
                en France et en Europe.
              </p>
              <p>
                Vos documents, eux, ne voyagent pas : chaque traitement s'exécute dans votre navigateur,
                sans téléversement ni copie sur un serveur.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <span className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-primary/10 text-primary font-display font-bold text-xs">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> France et Europe
                </span>
                <a
                  href={COMPANY.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex min-h-11 items-center gap-1.5 font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
                >
                  Découvrir l'agence {COMPANY.name}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">(nouvel onglet)</span>
                </a>
              </div>
            </div>
          </Reveal>
          <Reveal delay={100} className="band-navy overflow-hidden p-8 md:p-10 rounded-3xl shadow-e4">
            <ol className="space-y-7">
              {STEPS.map((step, index) => (
                <li key={step.num} className="relative flex items-start gap-4">
                  {index < STEPS.length - 1 && (
                    <span className="absolute -bottom-7 left-[17px] top-9 w-px bg-white/15" aria-hidden="true" />
                  )}
                  <span className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-display font-bold text-sm shrink-0">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="!text-base text-white font-bold mb-1">{step.title}</h3>
                    <p className="text-white/75 text-sm leading-relaxed">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>

        <Reveal>
          <section className="card-surface p-8 md:p-12 text-center" aria-labelledby="editeur">
            <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Building className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 id="editeur" className="!text-2xl mb-4">Qui édite DocuSûr ?</h2>
            <p className="text-muted-foreground mb-8 max-w-2xl mx-auto">
              DocuSûr est édité par {COMPANY.legalName}. L'identité complète de l'éditeur et de l'hébergeur figure dans
              les mentions légales.
            </p>
            <dl className="flex flex-wrap justify-center gap-4 mb-8">
              <div className="px-6 py-3 bg-card rounded-xl border border-border shadow-e1 text-left">
                <dt className={FACT_LABEL}>
                  <Hash className="mr-1 inline h-3 w-3 text-primary" aria-hidden="true" />
                  SIRET
                </dt>
                <dd className="text-navy font-bold text-sm">{COMPANY.siret}</dd>
              </div>
              <div className="px-6 py-3 bg-card rounded-xl border border-border shadow-e1 text-left">
                <dt className={FACT_LABEL}>
                  <MapPin className="mr-1 inline h-3 w-3 text-primary" aria-hidden="true" />
                  Siège
                </dt>
                <dd className="text-navy font-bold text-sm">{COMPANY.registeredOffice}</dd>
              </div>
            </dl>
            <Link to="/mentions-legales" className="btn btn-md btn-outline">
              <FileText className="h-4 w-4" aria-hidden="true" /> Lire les mentions légales
            </Link>
          </section>
        </Reveal>
      </div>

      <FinalCta
        title="Essayez, sans rien nous confier."
        text="Aucun compte, aucun téléversement : ouvrez un outil et jugez par vous-même."
        secondary={{ to: "/securite", label: "Voir la sécurité" }}
      />
    </div>
  );
};

export default AboutPage;
