import { ShieldCheck, Server, Lock, ChevronRight, Globe, Zap, Heart, Shield, Gauge, FileCheck, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { ToolCard } from "@/components/docusur/ToolCard";

const FEATURED_IDS = ["fusionner", "compresser", "signer", "pdf-word", "ocr", "proteger"];

const PILLARS = [
  {
    icon: Shield,
    title: "Aucun serveur de traitement",
    description:
      "Aucun serveur ne reçoit vos fichiers : ils ne peuvent donc pas fuiter depuis le nôtre. Tout reste dans votre navigateur.",
  },
  {
    icon: FileCheck,
    title: "Confidentialité par conception",
    description:
      "Vos fichiers ne sont transmis à personne : un atout pour le RGPD et le secret professionnel. Rien ne quitte votre appareil.",
  },
  {
    icon: Gauge,
    title: "Vitesse Pure",
    description:
      "Pas de temps d'envoi : la puissance utilisée est celle de votre appareil, grâce aux moteurs WebAssembly.",
  },
];

const SELLING_POINTS = [
  {
    icon: Lock,
    title: "Traitement en mémoire",
    description:
      "Vos fichiers sont traités dans la mémoire du navigateur. Fermez l'onglet : le document en cours disparaît.",
  },
  {
    icon: Heart,
    title: "Conçu à Lyon",
    description:
      "DocuSûr est conçu et maintenu par KAYZEN, agence web lyonnaise, sans publicité ni revente de données.",
  },
  {
    icon: Server,
    title: "Traitement 100 % local",
    description:
      "Vos fichiers sont traités dans votre navigateur et ne sont jamais téléversés. Aucune copie ne quitte votre appareil.",
  },
];

const TRUST_ITEMS = [
  { icon: ShieldCheck, label: "Conformité RGPD" },
  { icon: Server, label: "Conçu à Lyon, France" },
  { icon: Lock, label: "Traitement en mémoire" },
  { icon: Globe, label: "Aucun fichier téléversé" },
];

const Index = () => {
  const featuredTools = tools.filter((t) => FEATURED_IDS.includes(t.id));

  return (
    <div>
      {/* Héros */}
      <section className="relative overflow-hidden pt-16 pb-14 md:pt-24 md:pb-20 text-center">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,hsl(var(--primary)/0.10),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="max-w-4xl mx-auto px-4 md:px-6 fade-up">
          <div className="flex flex-wrap justify-center gap-2 mb-8">
            <span className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full border border-border bg-card font-display text-xs font-bold uppercase tracking-[0.1em] text-navy shadow-e1">
              <Zap className="w-3.5 h-3.5 text-primary" aria-hidden="true" /> Gratuit, sans inscription
            </span>
            <span className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-primary/10 font-display text-xs font-bold uppercase tracking-[0.1em] text-primary">
              <Heart className="w-3.5 h-3.5" aria-hidden="true" /> Conçu à Lyon par Kayzen
            </span>
          </div>
          <h1 className="mb-6">
            La boîte à outils pour vos documents,
            <br />
            <span className="text-primary">qui ne les envoie nulle part.</span>
          </h1>
          <p className="text-lg text-muted-foreground mb-10 max-w-2xl mx-auto leading-relaxed">
            PDF, images, Word, Excel, PowerPoint : fusionnez, convertissez, compressez, numérisez et protégez vos
            fichiers avec {tools.length} outils gratuits. Tout se passe dans votre navigateur, sans compte ni
            téléversement.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/outils" className="btn btn-lg btn-primary">
              Accéder aux outils <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link to="/securite" className="btn btn-lg btn-outline">
              Découvrir la sécurité
            </Link>
          </div>
        </div>
      </section>

      {/* Bandeau de confiance */}
      <section className="border-y border-border bg-surface-sunken py-6 fade-up fade-up-1" aria-label="Engagements">
        <ul className="max-w-7xl mx-auto px-4 md:px-6 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4">
          {TRUST_ITEMS.map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-center gap-2 font-display text-xs font-bold uppercase tracking-[0.1em] text-navy text-center"
            >
              <item.icon className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" /> {item.label}
            </li>
          ))}
        </ul>
      </section>

      {/* Outils phares */}
      <section className="section-y max-w-7xl mx-auto px-4 md:px-6 fade-up fade-up-2">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 mb-10">
          <div>
            <p className="eyebrow mb-3">La suite</p>
            <h2 className="mb-3">Efficacité. Simplicité. Sécurité.</h2>
            <p className="text-muted-foreground">PDF, images, documents Office, OCR, QR codes : tout ce qu'il faut pour vos fichiers du quotidien.</p>
          </div>
          <Link
            to="/outils"
            className="inline-flex items-center gap-1 font-display font-bold text-sm text-primary hover:underline underline-offset-4 shrink-0"
          >
            Tous les outils <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {featuredTools.map((tool) => (
            <ToolCard key={tool.id} {...tool} />
          ))}
        </div>
      </section>

      {/* Pourquoi DocuSûr */}
      <section className="section-y surface-sunken fade-up fade-up-2">
        <div className="max-w-6xl mx-auto px-4 md:px-6">
          <div className="text-center mb-14">
            <p className="eyebrow mb-4">Pourquoi Docusûr</p>
            <h2 className="mb-6">
              Une boîte à outils complète,
              <br />
              <span className="text-primary">sans rien envoyer.</span>
            </h2>
            <p className="text-base md:text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
              Vous cherchez une alternative à Adobe ou iLovePDF, mais vous ne pouvez pas vous permettre de laisser vos documents sensibles transiter sur des serveurs tiers ?{" "}
              <span className="font-bold text-foreground">Docusûr est la solution.</span>
            </p>
          </div>

          {/* Différenciateur technique */}
          <div className="card-elevated p-8 md:p-10 mb-10 text-center">
            <p className="eyebrow mb-3">Le Différenciateur Technique</p>
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-3xl mx-auto">
              Là où la plupart des services en ligne téléversent vos fichiers, Docusûr exécute ses moteurs en{" "}
              <span className="font-extrabold text-navy">WebAssembly (WASM)</span>, directement dans votre navigateur :{" "}
              <span className="text-foreground font-semibold">le document n'a jamais à sortir de votre appareil</span>.
            </p>
          </div>

          {/* Trois piliers */}
          <div className="grid md:grid-cols-3 gap-6">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="group rounded-2xl border border-border bg-card p-8 text-center shadow-e2 transition-all duration-300 ease-apple hover:-translate-y-1 hover:shadow-e4"
              >
                <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground">
                  <pillar.icon className="w-7 h-7" aria-hidden="true" />
                </div>
                <h3 className="mb-3">{pillar.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{pillar.description}</p>
              </div>
            ))}
          </div>

          <div className="text-center mt-14">
            <p className="text-base md:text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
              Offrez à votre équipe un outil <span className="font-bold text-foreground">élégant</span>,{" "}
              <span className="font-bold text-foreground">puissant</span>, et surtout,{" "}
              <span className="font-bold text-primary">véritablement privé</span>.
            </p>
            <Link to="/outils" className="btn btn-lg btn-primary">
              Découvrir les outils
            </Link>
          </div>
        </div>
      </section>

      {/* Arguments */}
      <section className="section-y fade-up fade-up-3">
        <div className="max-w-7xl mx-auto px-4 md:px-6 grid md:grid-cols-3 gap-6">
          {SELLING_POINTS.map((point) => (
            <div
              key={point.title}
              className="card-surface flex flex-col items-center text-center gap-5 p-8 md:p-10 transition-transform duration-300 ease-apple hover:scale-[1.03]"
            >
              <div className="w-16 h-16 bg-navy-deep rounded-2xl flex items-center justify-center shadow-e3">
                <point.icon className="w-8 h-8 text-gold-bright" aria-hidden="true" />
              </div>
              <h3>{point.title}</h3>
              <p className="text-muted-foreground leading-relaxed text-sm">{point.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Appel à l'action final */}
      <section className="band-navy section-y text-center fade-up fade-up-3">
        <div className="max-w-3xl mx-auto px-4 md:px-6">
          <h2 className="mb-6">Passez à la vitesse supérieure avec DocuSûr.</h2>
          <p className="text-lg mb-10 text-white/75">
            Essayez sans compte ni installation : vos documents restent chez vous.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/outils" className="btn btn-lg btn-primary">
              Commencer maintenant <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link to="/securite" className="btn btn-lg btn-on-dark">
              En savoir plus
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Index;
