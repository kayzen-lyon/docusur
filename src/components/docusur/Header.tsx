import { ShieldCheck, Menu, X, Clock, Search, Download } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import { SessionHistory } from "./SessionHistory";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { useState } from "react";

const NAV_LINKS = [
  { to: "/outils", label: "Outils" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/securite", label: "Sécurité" },
  { to: "/a-propos", label: "À propos" },
  { to: "/mentions-legales", label: "Légal" },
];

const MOBILE_LINKS = [
  { to: "/outils", label: "Outils" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/securite", label: "Sécurité" },
  { to: "/a-propos", label: "À propos" },
  { to: "/mentions-legales", label: "Mentions Légales" },
  { to: "/politique-de-confidentialite", label: "Confidentialité" },
  { to: "/cgv", label: "CGU" },
];

const ICON_BUTTON =
  "w-10 h-10 flex items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:border-primary hover:text-primary transition-colors";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { canInstall, install } = useInstallPrompt();

  return (
    <>
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-[72px] md:h-20 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label="DocuSûr — accueil">
            <span className="w-10 h-10 bg-navy-deep rounded-xl flex items-center justify-center">
              <ShieldCheck className="text-gold-bright w-5 h-5" aria-hidden="true" />
            </span>
            <span className="font-display text-xl font-extrabold text-navy tracking-tight">
              Docu<span className="text-primary">Sûr</span>
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-8" aria-label="Navigation principale">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `link-grow text-[15px] font-semibold transition-colors hover:text-primary ${
                    isActive ? "text-primary" : "text-foreground"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
              className="hidden sm:flex items-center gap-2 h-10 pl-4 pr-2 rounded-full border border-border bg-card text-muted-foreground hover:border-primary hover:text-primary transition-colors"
              aria-label="Rechercher un outil"
              title="Rechercher un outil (Ctrl+K)"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-semibold">Rechercher</span>
              <kbd className="text-[10px] font-bold bg-secondary border border-border rounded-full px-2 py-0.5">⌘K</kbd>
            </button>
            {canInstall && (
              <button
                onClick={install}
                className="btn btn-sm btn-soft hidden md:inline-flex h-10"
                title="Installer l'application"
              >
                <Download className="w-4 h-4" aria-hidden="true" /> Installer
              </button>
            )}
            <button
              onClick={() => setHistoryOpen(true)}
              className={ICON_BUTTON}
              aria-label="Historique récent"
              title="Historique récent"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
            </button>
            <ThemeToggle />
            <Link to="/outils" className="btn btn-md btn-primary hidden sm:inline-flex">
              Ouvrir les outils
            </Link>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className={`lg:hidden ${ICON_BUTTON}`}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={menuOpen}
              aria-controls="menu-mobile"
            >
              {menuOpen ? <X className="w-4 h-4" aria-hidden="true" /> : <Menu className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            id="menu-mobile"
            className="lg:hidden border-t border-border bg-background px-4 py-4"
            aria-label="Navigation mobile"
          >
            <ul className="space-y-1">
              {MOBILE_LINKS.map((link) => (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center min-h-12 px-4 rounded-xl font-display font-semibold text-base transition-colors hover:bg-secondary hover:text-primary ${
                        isActive ? "bg-secondary text-primary" : "text-navy"
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
            <Link
              to="/outils"
              onClick={() => setMenuOpen(false)}
              className="btn btn-md btn-primary w-full mt-4 sm:hidden"
            >
              Ouvrir les outils
            </Link>
          </nav>
        )}
      </header>

      <SessionHistory open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}
