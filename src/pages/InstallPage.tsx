import { Download, Laptop, Monitor, Smartphone, TabletSmartphone, WifiOff } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { Reveal } from "@/components/docusur/ui/Reveal";
import { COMPANY } from "@/lib/site";

/** Dernière version publiée sur GitHub (nom de fichier stable d'une version à l'autre). */
const WINDOWS_DOWNLOAD = `${COMPANY.sourceCode}/releases/latest/download/DocuSur-Windows.exe`;
const ANDROID_DOWNLOAD = `${COMPANY.sourceCode}/releases/latest/download/DocuSur-Android.apk`;

interface Platform {
  icon: LucideIcon;
  name: string;
  how: string;
  steps: string[];
  download?: { href: string; label: string; note: string };
}

const PLATFORMS: Platform[] = [
  {
    icon: Monitor,
    name: "Windows",
    how: "Logiciel à installer",
    steps: [
      "Téléchargez l'installateur, puis ouvrez-le.",
      "Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur « Informations complémentaires », puis « Exécuter quand même ».",
      "DocuSûr apparaît dans le menu Démarrer et sur le Bureau.",
    ],
    download: { href: WINDOWS_DOWNLOAD, label: "Télécharger pour Windows", note: "Windows 10 et 11, 64 bits · 32 Mo" },
  },
  {
    icon: Laptop,
    name: "Mac",
    how: "Depuis Safari, Chrome ou Edge",
    steps: [
      "Ouvrez docusur.kayzen-lyon.com.",
      "Safari : menu Fichier, puis « Ajouter au Dock ». Chrome ou Edge : icône d'installation dans la barre d'adresse.",
      "DocuSûr s'ouvre ensuite dans sa propre fenêtre, depuis le Dock.",
    ],
  },
  {
    icon: Smartphone,
    name: "iPhone et iPad",
    how: "Depuis Safari",
    steps: [
      "Ouvrez docusur.kayzen-lyon.com dans Safari.",
      "Touchez le bouton Partager, puis « Sur l'écran d'accueil ».",
      "DocuSûr s'ouvre en plein écran depuis son icône.",
    ],
  },
  {
    icon: TabletSmartphone,
    name: "Android",
    how: "Application à installer (APK)",
    steps: [
      "Téléchargez l'application, puis ouvrez le fichier.",
      "Si Android le demande, autorisez votre navigateur à installer des applications.",
      "Touchez « Scanner » pour photographier un document, l'enregistrer en PDF ou en lire le texte, sans connexion.",
      "À partir de la version 1.2, la mise à jour est directe. Vous avez encore la 1.0 ? Désinstallez-la d'abord : vos PDF enregistrés restent, mais les favoris et réglages de l'application sont effacés.",
      "Les fichiers produits sont enregistrés dans Documents/DocuSûr. Sans APK : dans Chrome, menu ⋮ puis « Installer l'application ».",
    ],
    download: { href: ANDROID_DOWNLOAD, label: "Télécharger pour Android", note: "Android 8 et plus · 46 Mo" },
  },
];

const InstallPage = () => (
  <div className="max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-14 md:pt-10 md:pb-20">
    <Breadcrumb current="Installer" className="mb-8" />

    <div className="text-center mb-12 md:mb-16">
      <p className="fade-up eyebrow mb-4">Installer</p>
      <h1 className="fade-up fade-up-1 mb-6">
        DocuSûr sur tous vos appareils,
        <br />
        <span className="text-primary">même sans connexion.</span>
      </h1>
      <p className="fade-up fade-up-2 text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
        Les mêmes outils que sur le site, dans une application qui s'ouvre depuis votre bureau ou votre écran
        d'accueil. Vos documents restent sur votre appareil, comme toujours.
      </p>
    </div>

    <ul className="grid md:grid-cols-2 gap-6 mb-12">
      {PLATFORMS.map((platform, i) => (
        <li key={platform.name}>
          <Reveal delay={i * 60} className="card-surface h-full p-7 md:p-8 flex flex-col">
            <div className="flex items-center gap-4 mb-5">
              <div className="w-12 h-12 shrink-0 bg-navy-deep rounded-xl flex items-center justify-center shadow-e3">
                <platform.icon className="text-gold-bright w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="!text-xl">{platform.name}</h2>
                <p className="text-sm text-muted-foreground">{platform.how}</p>
              </div>
            </div>
            <ol className="list-decimal pl-5 space-y-2 text-[15px] text-muted-foreground leading-relaxed mb-6">
              {platform.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {platform.download && (
              <div className="mt-auto">
                <a
                  href={platform.download.href}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-primary text-primary-foreground font-display font-bold text-sm shadow-e2 transition-colors hover:bg-primary/90"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  {platform.download.label}
                </a>
                <p className="mt-2 text-xs text-muted-foreground">{platform.download.note}</p>
              </div>
            )}
          </Reveal>
        </li>
      ))}
    </ul>

    <Reveal className="card-surface p-7 md:p-8 flex flex-col md:flex-row gap-5 md:items-center">
      <WifiOff className="w-8 h-8 shrink-0 text-primary" aria-hidden="true" />
      <p className="text-[15px] text-muted-foreground leading-relaxed">
        <strong className="text-foreground">Hors ligne :</strong> le logiciel Windows et l'application Android
        contiennent tous les outils et fonctionnent sans Internet. Installée depuis le navigateur, l'application garde en mémoire les outils déjà
        ouverts une fois. Le code source est public :{" "}
        <a href={COMPANY.sourceCode} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">
          {COMPANY.sourceCode.replace("https://", "")}
        </a>
        .
      </p>
    </Reveal>
  </div>
);

export default InstallPage;
