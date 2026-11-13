import { ShieldCheck, Cpu, EyeOff, Lock, Code2, Database, Mail, Scale } from "lucide-react";
import { Link } from "react-router-dom";
import { CONTACT_MAILTO, HOST } from "@/lib/site";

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
    title: "Ni compte, ni traceur",
    description:
      "Aucune inscription, aucun outil de mesure d'audience tiers, aucun cookie publicitaire.",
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

const LIMITS = [
  `Le site lui-même est servi par ${HOST.name} (États-Unis), qui traite les données techniques de connexion (adresse IP, journaux). Vos documents, eux, ne lui sont jamais transmis.`,
  "L'outil « Mention de signature » appose un texte visible : ce n'est pas une signature électronique au sens du règlement eIDAS.",
  "La première utilisation d'un outil télécharge son moteur depuis notre site ; il fonctionne ensuite hors ligne.",
];

const SecurityPage = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-14 md:py-20">
      <div className="text-center mb-16 fade-up">
        <p className="eyebrow mb-4">Sécurité</p>
        <h1 className="text-4xl md:text-5xl mb-5">
          Votre confidentialité n'est pas une option.
          <br /> C'est notre architecture.
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          <span className="font-bold text-primary">DocuSûr</span> protège vos documents par un principe simple : ils
          sont traités sur votre appareil et ne sont envoyés nulle part.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6 mb-16 fade-up fade-up-1">
        {PILLARS.map((pillar) => (
          <div key={pillar.title} className="rounded-2xl border border-border bg-card p-8 shadow-e2">
            <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mb-6">
              <pillar.icon className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="text-xl mb-3">{pillar.title}</h2>
            <p className="text-muted-foreground leading-relaxed text-sm">{pillar.description}</p>
          </div>
        ))}
      </div>

      <section className="band-navy p-8 md:p-12 rounded-3xl mb-16 overflow-hidden fade-up fade-up-2">
        <h2 className="text-2xl md:text-3xl mb-10 text-center">Ce qui se passe réellement dans votre navigateur.</h2>
        <div className="grid md:grid-cols-3 gap-10">
          {TECH.map((tech) => (
            <div key={tech.title} className="flex flex-col items-center text-center">
              <div className="w-14 h-14 bg-white/10 border border-white/15 rounded-xl flex items-center justify-center mb-4">
                <tech.icon className="w-7 h-7 text-gold-bright" aria-hidden="true" />
              </div>
              <h3 className="text-lg mb-1">{tech.title}</h3>
              <p className="text-white/75 text-sm">{tech.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-16 fade-up fade-up-2">
        <div className="flex items-center gap-3 mb-6">
          <Scale className="w-5 h-5 text-primary" aria-hidden="true" />
          <h2 className="text-2xl">Ce que nous ne prétendons pas</h2>
        </div>
        <ul className="space-y-3">
          {LIMITS.map((limit) => (
            <li key={limit} className="card-surface p-5 text-sm text-muted-foreground leading-relaxed">
              {limit}
            </li>
          ))}
        </ul>
      </section>

      <section className="text-center card-surface p-8 md:p-12 fade-up fade-up-3">
        <h2 className="text-2xl mb-4">Une question sur la sécurité ?</h2>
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
    </div>
  );
};

export default SecurityPage;
