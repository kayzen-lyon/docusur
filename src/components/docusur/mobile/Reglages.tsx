import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { toggleThemeMode, useThemeMode } from "@/components/docusur/ThemeToggle";
import { SIZE_LABELS, useA11ySettings } from "@/hooks/use-a11y-settings";
import { version } from "../../../../mobile/package.json";
import { BarreHaut } from "./BarreHaut";

const LIENS = [
  ["/securite", "Protection de vos fichiers"],
  ["/politique-de-confidentialite", "Confidentialité"],
  ["/mentions-legales", "Mentions légales"],
  ["/cgv", "Conditions de vente"],
  ["/licences", "Licences et code source"],
] as const;

const Interrupteur = ({ actif, changer, children }: { actif: boolean; changer: () => void; children: ReactNode }) => (
  <button type="button" role="switch" aria-checked={actif} className="ligne" onClick={changer}>
    <span className="flex-1">{children}</span>
    <span className="interrupteur" aria-hidden="true" />
  </button>
);

export default function Reglages() {
  const sombre = useThemeMode() === "dark";
  const { settings, update } = useA11ySettings();
  return (
    <div className="ecran ecran-etroit">
      <BarreHaut titre="Réglages" />
      <section aria-label="Affichage">
        <div className="titre-section"><h2>Affichage</h2></div>
        <ul className="liste">
          <li><Interrupteur actif={sombre} changer={toggleThemeMode}>Thème sombre</Interrupteur></li>
          <li><Interrupteur actif={settings.highContrast} changer={() => update("highContrast", !settings.highContrast)}>Contraste renforcé</Interrupteur></li>
          <li><Interrupteur actif={settings.dyslexicFont} changer={() => update("dyslexicFont", !settings.dyslexicFont)}>Police très lisible</Interrupteur></li>
          <li className="px-4 py-3">
            <p id="taille-texte" className="mb-2 font-semibold">Taille du texte</p>
            <div className="segments" role="group" aria-labelledby="taille-texte">
              {SIZE_LABELS.map((nom, taille) => <button key={nom} type="button" aria-pressed={settings.fontSize === taille} onClick={() => update("fontSize", taille)}>{nom}</button>)}
            </div>
          </li>
        </ul>
      </section>
      <section aria-label="À propos">
        <div className="titre-section"><h2>À propos</h2></div>
        <ul className="liste">
          {LIENS.map(([vers, nom]) => (
            <li key={vers}><Link to={vers} className="ligne"><span className="flex-1">{nom}</span><ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" /></Link></li>
          ))}
        </ul>
        <p className="py-6 text-center text-sm text-muted-foreground">DocuSûr {version} · KAYZEN</p>
      </section>
    </div>
  );
}
