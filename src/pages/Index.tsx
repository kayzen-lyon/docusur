import { lazy, Suspense } from "react";
import { ArrowRight, Check, ChevronRight, Gauge, Heart, Mail, Search, Shield, FileCheck, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { COMPANY, CONTACT_MAILTO } from "@/lib/site";
import { PREMIUM_ONLY_TOOLS, isPremiumEnabled } from "@/lib/premium/plans";
import { ToolCard } from "@/components/docusur/ToolCard";
import { Faq } from "@/components/docusur/ui/Faq";
import { Reveal } from "@/components/docusur/ui/Reveal";
import { SectionHeading } from "@/components/docusur/ui/SectionHeading";
import { ComparisonTable } from "@/components/docusur/sections/ComparisonTable";
import { FinalCta } from "@/components/docusur/sections/FinalCta";
import { FormatStrip } from "@/components/docusur/sections/FormatStrip";
import { HeroIllustration } from "@/components/docusur/sections/HeroIllustration";
import { HowItWorks } from "@/components/docusur/sections/HowItWorks";
import { StatBand } from "@/components/docusur/sections/StatBand";
import { POPULAR_TOOLS } from "@/components/docusur/sections/categories";
import { HOME_FAQ } from "@/components/docusur/sections/faq-content";
import { HeroWall } from "@/components/docusur/sections/immersive/HeroWall";

// Sous la ligne de flottaison : chargée à part pour ne pas alourdir le script
// de démarrage (budget de scripts/check-bundle.mjs).
const FamilyStage = lazy(() =>
  import("@/components/docusur/sections/immersive/FamilyStage").then((module) => ({ default: module.FamilyStage })),
);

const HERO_PROOFS = ["Sans compte", "Sans téléversement", "Sans publicité"];

// Offre Premium ouverte (VITE_PREMIUM_ENABLED) : « gratuit » reste vrai, mais
// avec des plafonds, et un outil est réservé. Drapeau absent : textes d'origine.
const PREMIUM_ENABLED = isPremiumEnabled();
const HERO_BADGE = PREMIUM_ENABLED ? "Gratuit avec des plafonds, sans compte" : "Gratuit, sans inscription";
const HERO_TOOLS = PREMIUM_ENABLED
  ? `${tools.length} outils, dont ${tools.length - PREMIUM_ONLY_TOOLS.length} gratuits avec des plafonds`
  : `${tools.length} outils gratuits`;

const PILLARS = [
  {
    icon: Shield,
    title: "Aucun serveur de traitement",
    description: "Aucun serveur ne reçoit vos fichiers : ils ne peuvent donc pas fuiter depuis le nôtre.",
  },
  {
    icon: FileCheck,
    title: "Confidentialité par conception",
    description: "Vos fichiers ne sont transmis à personne : un atout pour le RGPD et le secret professionnel.",
  },
  {
    icon: Gauge,
    title: "Pas de temps d'envoi",
    description: "Le traitement démarre aussitôt le fichier déposé, avec la puissance de votre appareil.",
  },
  {
    icon: Heart,
    title: `Conçu à ${COMPANY.city}`,
    description: `Conçu et maintenu par ${COMPANY.name}, agence web lyonnaise, sans publicité ni revente de données.`,
  },
];

const Index = () => {
  return (
    <div>
      {/* Héros : le texte à gauche, le mur de captures du site à droite */}
      <section className="ap-hero">
        <HeroWall />
        <div className="ap-hero-copy">
          <div className="fade-up text-center lg:text-left">
            <div className="mb-7 flex flex-wrap justify-center gap-2 lg:justify-start">
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy shadow-e1">
                <Zap className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> {HERO_BADGE}
              </span>
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/10 px-4 font-display text-xs font-bold uppercase tracking-[0.1em] text-primary">
                <Heart className="h-3.5 w-3.5" aria-hidden="true" /> Conçu à {COMPANY.city} par {COMPANY.name}
              </span>
            </div>
            <h1 className="mb-6">
              La boîte à outils pour vos documents, <span className="text-primary">qui ne les envoie nulle part.</span>
            </h1>
            <p className="mx-auto mb-9 max-w-2xl text-lg leading-relaxed text-muted-foreground lg:mx-0">
              PDF, images, Word, Excel, PowerPoint : fusionnez, convertissez, compressez, numérisez et protégez vos
              fichiers avec {HERO_TOOLS}. Tout se passe dans votre navigateur, sans compte ni
              téléversement.
            </p>
            <div className="flex flex-col justify-center gap-4 sm:flex-row lg:justify-start">
              <Link to="/outils" className="btn btn-lg btn-primary">
                Accéder aux outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/securite" className="btn btn-lg btn-outline">
                Découvrir la sécurité
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 lg:justify-start">
              {HERO_PROOFS.map((proof) => (
                <li key={proof} className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                  {proof}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <StatBand />

      {/* Outils phares */}
      <section className="section-y mx-auto max-w-7xl px-4 md:px-6" aria-labelledby="outils-phares">
        <Reveal className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            id="outils-phares"
            align="left"
            eyebrow="Les plus utilisés"
            title="Commencez par l'essentiel."
            lead="Six outils pour les besoins de tous les jours. Chacun s'ouvre en un clic, sans rien installer."
          />
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
              className="btn btn-md btn-soft"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> Rechercher un outil
            </button>
            <Link
              to="/outils"
              className="inline-flex min-h-11 items-center gap-1 font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
            >
              Tous les outils <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {POPULAR_TOOLS.map((tool, index) => (
            <li key={tool.id}>
              <Reveal delay={index * 50} className="h-full">
                <ToolCard {...tool} />
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      {/* La hauteur réservée évite un saut de page à l'arrivée de la section. */}
      <Suspense fallback={<div className="ap-apps min-h-[60rem]" aria-hidden="true" />}>
        <FamilyStage />
      </Suspense>

      <HowItWorks />

      {/* Le même parcours en image : un fichier traité sans quitter le navigateur */}
      <div className="mx-auto w-full max-w-[568px] px-6 pb-16 md:pb-24">
        <HeroIllustration />
      </div>

      {/* Pourquoi DocuSûr */}
      <section className="band-navy section-y" aria-labelledby="pourquoi-docusur">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 md:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
          <Reveal>
            <SectionHeading
              id="pourquoi-docusur"
              align="left"
              onDark
              eyebrow="Pourquoi DocuSûr"
              title={
                <>
                  Une boîte à outils complète, <span className="text-gold-bright">sans rien envoyer.</span>
                </>
              }
            />
            <p className="mt-6 max-w-xl text-base leading-relaxed text-white/75 md:text-lg">
              Là où la plupart des services en ligne téléversent vos fichiers, DocuSûr exécute ses moteurs en{" "}
              <strong className="font-bold text-white">WebAssembly</strong>, directement dans votre navigateur : le
              document n'a jamais à sortir de votre appareil.
            </p>
            <Link to="/securite" className="btn btn-md btn-on-dark mt-8">
              Comprendre le fonctionnement <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Reveal>

          <ul className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map((pillar, index) => (
              <li key={pillar.title}>
                <Reveal
                  delay={(index % 2) * 90}
                  className="h-full rounded-2xl border border-white/10 bg-white/5 p-6 transition-colors duration-300 hover:bg-white/10"
                >
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/10">
                    <pillar.icon className="h-6 w-6 text-gold-bright" aria-hidden="true" />
                  </span>
                  <h3 className="mb-2 !text-lg">{pillar.title}</h3>
                  <p className="text-sm leading-relaxed text-white/75">{pillar.description}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <FormatStrip />

      <ComparisonTable />

      {/* Questions fréquentes */}
      <section className="section-y" aria-labelledby="faq">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 md:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
            <SectionHeading
              id="faq"
              align="left"
              eyebrow="Questions fréquentes"
              title="Tout ce qu'il faut savoir avant de déposer un fichier."
            />
            <div className="card-surface mt-8 p-6">
              <p className="mb-1 font-display font-bold text-navy">Une autre question ?</p>
              <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
                Écrivez-nous : nous répondons précisément sur le fonctionnement des outils.
              </p>
              <a href={CONTACT_MAILTO} className="btn btn-md btn-outline">
                <Mail className="h-4 w-4" aria-hidden="true" /> Nous écrire
              </a>
            </div>
          </Reveal>
          <Reveal>
            <Faq items={HOME_FAQ} openFirst />
          </Reveal>
        </div>
      </section>

      <FinalCta
        title="Votre prochain document reste chez vous."
        text="Essayez sans compte ni installation : choisissez un outil, déposez votre fichier, récupérez le résultat."
        secondary={{ to: "/securite", label: "En savoir plus sur la sécurité" }}
      />
    </div>
  );
};

export default Index;
