import { Check, Zap, Building2, ArrowRight, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { CONTACT_MAILTO } from "@/lib/site";

const FREE_FEATURES = [
  `Les ${tools.length} outils : PDF, images, Office`,
  "Aucune limite de nombre de fichiers",
  "Traitement 100 % local",
  "Aucune inscription",
  "Aucune collecte de données",
];

const PRO_FEATURES = [
  "Instance à vos couleurs, sous votre domaine",
  "Accompagnement au déploiement",
  "Assistance par courriel",
];

export default function TarifsPage() {
  return (
    <section className="py-14 md:py-24">
      <div className="max-w-5xl mx-auto px-4 md:px-6">
        <div className="text-center mb-14 fade-up">
          <p className="eyebrow mb-4">Tarifs</p>
          <h1 className="text-4xl md:text-5xl mb-5">
            Gratuit aujourd'hui, <span className="text-primary">sans compte.</span>
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Tous les outils sont accessibles librement. Aucun paiement n'est proposé sur ce site pour le moment.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 lg:gap-8">
          <div className="fade-up fade-up-1 card-elevated relative border-primary p-8 md:p-10 flex flex-col">
            <span className="absolute -top-3.5 left-8 bg-primary text-primary-foreground font-display text-[11px] font-bold uppercase tracking-[0.1em] px-4 py-1.5 rounded-full shadow-e2">
              Disponible
            </span>
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Zap className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl mb-1">Gratuit</h2>
            <p className="text-sm text-muted-foreground leading-relaxed mb-6">
              L'intégralité de la suite, sur votre appareil.
            </p>
            <p className="mb-8">
              <span className="font-display text-4xl font-extrabold text-navy tracking-tight">0 €</span>
              <span className="text-muted-foreground text-sm ml-2">sans engagement</span>
            </p>
            <ul className="space-y-3 mb-10 flex-1">
              {FREE_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link to="/outils" className="btn btn-md btn-primary">
              Ouvrir les outils <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="fade-up fade-up-2 relative rounded-3xl border border-border bg-card p-8 md:p-10 flex flex-col shadow-e2">
            <span className="absolute -top-3.5 left-8 bg-navy-deep text-white font-display text-[11px] font-bold uppercase tracking-[0.1em] px-4 py-1.5 rounded-full">
              En préparation
            </span>
            <div className="w-11 h-11 rounded-xl bg-secondary text-navy flex items-center justify-center mb-4">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl mb-1">Professionnel</h2>
            <p className="text-sm text-muted-foreground leading-relaxed mb-6">
              Pour les organisations qui veulent leur propre instance.
            </p>
            <p className="mb-8">
              <span className="font-display text-4xl font-extrabold text-navy tracking-tight">Sur devis</span>
            </p>
            <ul className="space-y-3 mb-10 flex-1">
              {PRO_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald" aria-hidden="true" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <a href={CONTACT_MAILTO} className="btn btn-md btn-outline">
              <Mail className="w-4 h-4" aria-hidden="true" /> Nous écrire
            </a>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-12 fade-up fade-up-3">
          Tous les traitements sont effectués localement dans votre navigateur. Vos fichiers ne quittent pas votre appareil.
        </p>
      </div>
    </section>
  );
}
