import { ShieldCheck, Server, Lock, ChevronRight, Globe, Zap, Heart, Shield, Gauge, FileCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { tools } from "@/constants/tools";
import { ToolCard } from "@/components/docusur/ToolCard";

const Index = () => {
  const featuredTools = tools.filter((t) =>
    ["fusionner", "compresser", "signer", "traduire", "ocr", "proteger"].includes(t.id)
  );

  return (
    <div>
      {/* Hero */}
      <section className="relative pt-24 pb-16 text-center overflow-hidden">
        <div className="max-w-4xl mx-auto px-6 fade-up">
          <div className="flex flex-wrap justify-center gap-3 mb-7">
            <span className="inline-flex items-center gap-1.5 py-1 px-3 rounded-full bg-primary/5 text-primary text-xs font-bold uppercase tracking-widest">
              <Zap className="w-3 h-3 text-destructive" /> Labellisé French Tech
            </span>
            <span className="inline-flex items-center gap-1.5 py-1 px-3 rounded-full bg-destructive/10 text-destructive text-xs font-bold uppercase tracking-widest">
              <Heart className="w-3 h-3" /> Service de l'ESS Kayzen
            </span>
          </div>
          <h1 className="text-5xl md:text-7xl font-black tracking-tighter mb-6 leading-[0.95] text-primary">
            DocuSûr.
            <br />
            <span className="text-destructive">Zéro stockage. 100% Français.</span>
          </h1>
          <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto font-medium leading-relaxed">
            L'outil PDF souverain pour les professionnels. Traitement radical en mémoire vive (RAM) : vos données ne sont
            jamais écrites sur disque.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/outils"
              className="bg-primary text-primary-foreground px-7 py-3.5 rounded-lg font-bold text-base hover:opacity-90 transition shadow-md"
            >
              Accéder aux outils
            </Link>
            <Link
              to="/securite"
              className="bg-secondary border border-border px-7 py-3.5 rounded-lg font-bold text-base hover:bg-accent transition"
            >
              Découvrir la sécurité
            </Link>
          </div>
        </div>
      </section>

      {/* Differentiator Section */}
      <section className="py-24 relative overflow-hidden fade-up fade-up-1">
        <div className="absolute inset-0 bg-gradient-to-b from-background via-secondary/30 to-background" />
        <div className="max-w-5xl mx-auto px-6 relative z-10">
          <div className="text-center mb-16">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-destructive mb-4">
              Pourquoi Docusûr
            </p>
            <h2 className="text-3xl md:text-5xl font-black tracking-tighter text-primary mb-6 leading-tight">
              La Suite PDF Privée la plus
              <br />
              <span className="text-destructive">avancée du marché.</span>
            </h2>
            <p className="text-base md:text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
              Vous cherchez une alternative à Adobe ou iLovePDF, mais vous ne pouvez pas vous permettre de laisser vos documents sensibles transiter sur des serveurs tiers ?{" "}
              <span className="font-bold text-foreground">Docusûr est la solution.</span>
            </p>
          </div>

          {/* Technical differentiator */}
          <div className="rounded-2xl border border-border bg-card/60 backdrop-blur-sm p-8 md:p-10 mb-14 text-center shadow-sm">
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-trust-blue mb-3">
              Le Différenciateur Technique
            </p>
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-3xl mx-auto">
              Contrairement à nos concurrents, Docusûr utilise le{" "}
              <span className="font-extrabold text-primary">WebAssembly (WASM)</span> et la{" "}
              <span className="font-extrabold text-primary">Web Crypto API</span> pour transformer votre navigateur en un{" "}
              <span className="text-foreground font-semibold">laboratoire de traitement sécurisé</span>.
            </p>
          </div>

          {/* 3 Pillars */}
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                icon: Shield,
                title: "Zéro Infrastructure",
                description:
                  "Aucun serveur à maintenir, aucun risque de fuite de données (Data Breach). Vos fichiers restent dans votre navigateur.",
                accent: "text-trust-blue",
              },
              {
                icon: FileCheck,
                title: "Conformité Totale",
                description:
                  "Répond nativement aux exigences RGPD, HIPAA et aux secrets professionnels. Aucune donnée ne quitte votre appareil.",
                accent: "text-destructive",
              },
              {
                icon: Gauge,
                title: "Vitesse Pure",
                description:
                  "Pas de temps d'upload. La puissance est locale. Traitement instantané grâce au moteur WebAssembly.",
                accent: "text-emerald",
              },
            ].map((pillar, i) => (
              <div
                key={i}
                className="group relative rounded-2xl border border-border/60 bg-card/40 backdrop-blur-md p-8 text-center shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
              >
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-primary/[0.03] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="relative z-10 flex flex-col items-center gap-5">
                  <div className={`w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center ${pillar.accent} transition-transform duration-200 group-hover:scale-110`}>
                    <pillar.icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-lg font-bold text-primary">{pillar.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{pillar.description}</p>
                </div>
              </div>
            ))}
          </div>

          {/* CTA */}
          <div className="text-center mt-14">
            <p className="text-base md:text-lg text-muted-foreground mb-6 max-w-2xl mx-auto">
              Offrez à votre équipe un outil <span className="font-bold text-foreground">élégant</span>,{" "}
              <span className="font-bold text-foreground">puissant</span>, et surtout,{" "}
              <span className="font-bold text-destructive">véritablement privé</span>.
            </p>
            <Link
              to="/outils"
              className="inline-flex bg-primary text-primary-foreground px-8 py-3.5 rounded-lg font-bold text-base hover:opacity-90 transition shadow-md"
            >
              Découvrir les outils
            </Link>
          </div>
        </div>
      </section>

      {/* Trust Bar */}
      <section className="py-8 border-y border-border bg-secondary/50 fade-up fade-up-2">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-6 text-center text-muted-foreground">
          <div className="flex items-center justify-center gap-2 font-bold uppercase tracking-widest text-[10px]">
            <ShieldCheck className="text-trust-blue w-4 h-4" /> Conformité RGPD
          </div>
          <div className="flex items-center justify-center gap-2 font-bold uppercase tracking-widest text-[10px]">
            <Server className="text-destructive w-4 h-4" /> Édité à Lyon, France
          </div>
          <div className="flex items-center justify-center gap-2 font-bold uppercase tracking-widest text-[10px]">
            <Lock className="text-trust-blue w-4 h-4" /> Sécurité RAM-Only
          </div>
          <div className="flex items-center justify-center gap-2 font-bold uppercase tracking-widest text-[10px]">
            <Globe className="text-destructive w-4 h-4" /> Aucun fichier téléversé
          </div>
        </div>
      </section>

      {/* Tools Grid */}
      <section className="py-20 max-w-7xl mx-auto px-6 fade-up fade-up-2">
        <div className="flex justify-between items-end mb-12">
          <div>
            <h2 className="text-3xl font-bold text-primary mb-2">Efficacité. Simplicité. Sécurité.</h2>
            <p className="text-muted-foreground">Une suite complète d'outils PDF pour votre productivité.</p>
          </div>
          <Link to="/outils" className="text-destructive font-bold flex items-center gap-1 hover:underline text-sm">
            Tous les outils <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {featuredTools.map((tool) => (
            <ToolCard key={tool.id} {...tool} />
          ))}
        </div>
      </section>

      {/* Selling Points */}
      <section className="py-20 bg-card fade-up fade-up-3">
        <div className="max-w-7xl mx-auto px-6 grid md:grid-cols-3 gap-8">
          {[
            {
              icon: Lock,
              title: "Sécurité RAM-Only",
              description:
                "Zéro écriture disque. Vos fichiers transitent uniquement par la mémoire vive. Destruction immédiate après traitement.",
            },
            {
              icon: Heart,
              title: "Impact ESS (Kayzen)",
              description:
                "En choisissant DocuSûr, vous soutenez une entreprise de l'ESS basée à Lyon, engagée pour une tech éthique.",
            },
            {
              icon: Server,
              title: "Traitement 100 % local",
              description:
                "Vos fichiers sont traités dans votre navigateur et ne sont jamais téléversés. Aucune copie ne quitte votre appareil.",
            },
          ].map((point, i) => (
            <div
              key={i}
              className="flex flex-col items-center text-center gap-5 bg-secondary p-10 rounded-2xl border border-border shadow-sm hover:shadow-md transition-all hover:-translate-y-1"
            >
              <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center shadow-lg">
                <point.icon className="w-8 h-8 text-primary-foreground" />
              </div>
              <h3 className="text-xl font-bold text-primary">{point.title}</h3>
              <p className="text-muted-foreground leading-relaxed text-sm">{point.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 bg-primary text-primary-foreground text-center fade-up fade-up-3">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-3xl font-bold mb-6">Passez à la vitesse supérieure avec DocuSûr.</h2>
          <p className="text-lg mb-10 opacity-80">
            Rejoignez les entreprises qui privilégient la sécurité et la souveraineté numérique.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/outils"
              className="bg-destructive text-destructive-foreground px-8 py-3.5 rounded-lg font-bold hover:opacity-90 transition shadow-lg"
            >
              Commencer maintenant
            </Link>
            <Link
              to="/securite"
              className="bg-primary-foreground/10 text-primary-foreground px-8 py-3.5 rounded-lg font-bold hover:bg-primary-foreground/20 transition border border-primary-foreground/20"
            >
              En savoir plus
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Index;
