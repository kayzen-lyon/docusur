import { Check, Zap, Building2, ArrowRight, Mail, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { CONTACT_MAILTO } from "@/lib/site";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { Faq } from "@/components/docusur/ui/Faq";
import { Reveal } from "@/components/docusur/ui/Reveal";
import { SectionHeading } from "@/components/docusur/ui/SectionHeading";
import { PRICING_FAQ } from "@/components/docusur/sections/faq-content";

const FREE_FEATURES = [
  `Les ${tools.length} outils : PDF, images, Office`,
  "Aucun quota d'utilisation",
  "Traitement 100 % local",
  "Aucune inscription",
  "Ni publicité, ni traceur tiers",
];

const PRO_FEATURES = [
  "Instance à vos couleurs, sous votre domaine",
  "Accompagnement au déploiement",
  "Assistance par courriel",
];

export default function TarifsPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 pt-8 pb-14 md:pt-10 md:pb-24">
      <Breadcrumb current="Tarifs" className="mb-8" />

      <div className="text-center mb-14 fade-up">
        <p className="eyebrow mb-4">Tarifs</p>
        <h1 className="mb-5">
          Gratuit aujourd'hui, <span className="text-primary">sans compte.</span>
        </h1>
        <p className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
          Tous les outils sont accessibles librement. Aucun paiement n'est proposé sur ce site pour le moment.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8 md:gap-6 lg:gap-8">
        <section
          aria-labelledby="offre-gratuite"
          className="fade-up fade-up-1 card-elevated relative border-primary p-8 md:p-10 flex flex-col"
        >
          <span className="absolute -top-3.5 left-8 bg-primary text-primary-foreground font-display text-[11px] font-bold uppercase tracking-[0.1em] px-4 py-1.5 rounded-full shadow-e2">
            Disponible
          </span>
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
            <Zap className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 id="offre-gratuite" className="!text-2xl mb-1">Gratuit</h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            L'intégralité de la suite, sur votre appareil.
          </p>
          <p className="mb-8 flex items-baseline gap-2">
            <span className="font-display text-5xl font-extrabold text-navy tracking-tight">0 €</span>
            <span className="text-muted-foreground text-sm">sans engagement</span>
          </p>
          <ul className="space-y-3.5 mb-10 flex-1">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-3 text-[15px] text-foreground">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Link to="/outils" className="btn btn-lg btn-primary">
            Ouvrir les outils <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </section>

        <section
          aria-labelledby="offre-pro"
          className="fade-up fade-up-2 relative rounded-3xl border border-border bg-card p-8 md:p-10 flex flex-col shadow-e2"
        >
          <span className="absolute -top-3.5 left-8 bg-navy-deep text-white font-display text-[11px] font-bold uppercase tracking-[0.1em] px-4 py-1.5 rounded-full">
            En préparation
          </span>
          <div className="w-12 h-12 rounded-xl bg-secondary text-navy flex items-center justify-center mb-4">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 id="offre-pro" className="!text-2xl mb-1">Professionnel</h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            Pour les organisations qui veulent leur propre instance.
          </p>
          <p className="mb-8">
            <span className="font-display text-4xl font-extrabold text-navy tracking-tight">Sur devis</span>
          </p>
          <ul className="space-y-3.5 mb-10 flex-1">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-3 text-[15px] text-muted-foreground">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-emerald">
                  <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <a href={CONTACT_MAILTO} className="btn btn-lg btn-outline">
            <Mail className="w-4 h-4" aria-hidden="true" /> Nous écrire
          </a>
        </section>
      </div>

      <p className="mx-auto mt-10 flex max-w-2xl items-start justify-center gap-2.5 text-center text-sm text-muted-foreground fade-up fade-up-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Tous les traitements sont effectués localement dans votre navigateur. Vos fichiers ne quittent pas votre
          appareil.
        </span>
      </p>

      <section className="mx-auto mt-16 max-w-3xl md:mt-24" aria-labelledby="faq-tarifs">
        <Reveal>
          <SectionHeading id="faq-tarifs" eyebrow="Questions fréquentes" title="Gratuit, vraiment ?" className="mb-8" />
          <Faq items={PRICING_FAQ} />
        </Reveal>
      </section>
    </div>
  );
}
