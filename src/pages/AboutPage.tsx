import { Shield, Code2, Zap, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { COMPANY } from "@/lib/site";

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

const AboutPage = () => {
  return (
    <div className="py-14 md:py-20">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="text-center mb-16">
          <p className="fade-up eyebrow mb-4">À propos</p>
          <h1 className="fade-up fade-up-1 mb-6">
            Plus qu'un outil,
            <br />
            <span className="text-primary">un principe : rien ne sort.</span>
          </h1>
          <p className="fade-up fade-up-2 text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            DocuSûr est né d'une conviction : manipuler un PDF ne devrait pas obliger à le confier à un inconnu.
            C'est un service de {COMPANY.name}, agence web à {COMPANY.city}.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mb-20">
          {PILLARS.map((pillar, i) => (
            <div key={pillar.title} className={`fade-up fade-up-${i + 1} card-surface p-8`}>
              <div className="w-12 h-12 bg-navy-deep rounded-xl flex items-center justify-center mb-6 shadow-e3">
                <pillar.icon className="text-gold-bright w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-xl mb-3">{pillar.title}</h2>
              <p className="text-muted-foreground leading-relaxed text-sm">{pillar.desc}</p>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-12 md:gap-16 items-center mb-20">
          <div>
            <h2 className="mb-6">
              Conçu à Lyon,
              <br />
              <span className="text-primary">exécuté sur votre appareil.</span>
            </h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>
                Nous concevons DocuSûr depuis le 9ᵉ arrondissement de Lyon, avec les mêmes exigences que pour les sites
                et applications de nos clients.
              </p>
              <p>
                Vos documents, eux, ne voyagent pas : chaque traitement s'exécute dans votre navigateur,
                sans téléversement ni copie sur un serveur.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <span className="inline-flex items-center gap-2 h-8 px-4 rounded-full bg-primary/10 text-primary font-display font-bold text-xs">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> Lyon, France
                </span>
              </div>
            </div>
          </div>
          <div className="band-navy overflow-hidden p-8 md:p-10 rounded-3xl shadow-e4">
            <ol className="space-y-6">
              {STEPS.map((step) => (
                <li key={step.num} className="flex items-start gap-4">
                  <span className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-display font-bold text-sm shrink-0">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="text-base text-white font-bold mb-1">{step.title}</h3>
                    <p className="text-white/75 text-sm">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="card-surface p-8 md:p-12 text-center">
          <h2 className="text-2xl mb-4">Qui édite DocuSûr ?</h2>
          <p className="text-muted-foreground mb-8 max-w-2xl mx-auto">
            DocuSûr est édité par {COMPANY.legalName}. L'identité complète de l'éditeur et de l'hébergeur figure dans
            les mentions légales.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mb-8">
            <div className="px-6 py-3 bg-card rounded-xl border border-border shadow-e1">
              <span className="block text-[10px] uppercase tracking-[0.12em] font-display font-bold text-muted-foreground mb-1">
                SIRET
              </span>
              <span className="text-navy font-bold text-sm">{COMPANY.siret}</span>
            </div>
            <div className="px-6 py-3 bg-card rounded-xl border border-border shadow-e1">
              <span className="block text-[10px] uppercase tracking-[0.12em] font-display font-bold text-muted-foreground mb-1">
                Siège
              </span>
              <span className="text-navy font-bold text-sm">{COMPANY.registeredOffice}</span>
            </div>
          </div>
          <Link to="/mentions-legales" className="btn btn-md btn-outline">
            Lire les mentions légales
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AboutPage;
