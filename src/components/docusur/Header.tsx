import { Suspense, lazy, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  Download,
  Info,
  LayoutGrid,
  Menu,
  Search,
  ShieldCheck,
  Tag,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { tools } from "@/constants/tools";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { isPremiumEnabled } from "@/lib/premium/plans";

// Pastille « Premium » : chargée à part, et seulement si l'offre est ouverte,
// pour que la vérification de licence ne pèse pas sur la première visite.
const PREMIUM_ENABLED = isPremiumEnabled();
const PremiumHeaderLink = lazy(() => import("./premium/PremiumHeaderLink"));
import { SessionHistory } from "./SessionHistory";
import { ContactCardButton } from "./contact/ContactCardButton";
import { BrandEmblem } from "./ui/BrandEmblem";
import { ThemeSwitch, ThemeToggle } from "./ThemeToggle";
import { POPULAR_TOOLS, TOOL_CATEGORIES } from "./sections/categories";

const NAV_LINKS = [
  { to: "/automatisations", label: "Automatisations" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/securite", label: "Sécurité" },
  { to: "/a-propos", label: "À propos" },
];

// « Espace Premium » : seulement si l'offre est ouverte (VITE_PREMIUM_ENABLED).
const MOBILE_LINKS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/outils", label: "Tous les outils", icon: LayoutGrid },
  { to: "/automatisations", label: "Automatisations", icon: Workflow },
  { to: "/installer", label: "Installer l'application", icon: Download },
  { to: "/tarifs", label: "Tarifs", icon: Tag },
  ...(PREMIUM_ENABLED ? [{ to: "/premium", label: "Espace Premium", icon: Crown }] : []),
  { to: "/securite", label: "Sécurité", icon: ShieldCheck },
  { to: "/a-propos", label: "À propos", icon: Info },
];

const LEGAL_LINKS = [
  { to: "/mentions-legales", label: "Mentions légales" },
  { to: "/politique-de-confidentialite", label: "Confidentialité" },
  { to: "/cgv", label: PREMIUM_ENABLED ? "CGU et CGV" : "CGU" },
  { to: "/licences", label: "Licences" },
];

const ICON_BUTTON =
  "w-11 h-11 shrink-0 flex items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:border-primary hover:text-primary transition-colors";

const MENU_LABEL = "mb-3 font-display text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground";

const TOOLS_PER_COLUMN = 4;

function openCommandPalette() {
  window.dispatchEvent(new Event("open-command-palette"));
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isMac] = useState(() => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform));
  const { canInstall, install } = useInstallPrompt();
  const { pathname } = useLocation();

  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const toolsButtonRef = useRef<HTMLButtonElement>(null);
  const toolsPanelRef = useRef<HTMLDivElement>(null);

  // Tout menu se referme au changement de page.
  useEffect(() => {
    setMenuOpen(false);
    setToolsOpen(false);
  }, [pathname]);

  // En-tête compact et ombré dès que la page défile.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Échap referme le menu ouvert et rend le focus à son bouton.
  useEffect(() => {
    if (!menuOpen && !toolsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuOpen) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
      if (toolsOpen) {
        setToolsOpen(false);
        toolsButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, toolsOpen]);

  // Menu « Outils » : un clic ou un focus en dehors le referme.
  useEffect(() => {
    if (!toolsOpen) return;
    const isInside = (target: EventTarget | null) =>
      target instanceof Node &&
      (toolsPanelRef.current?.contains(target) || toolsButtonRef.current?.contains(target));
    const onPointer = (event: PointerEvent) => {
      if (!isInside(event.target)) setToolsOpen(false);
    };
    const onFocus = (event: FocusEvent) => {
      if (!isInside(event.target)) setToolsOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("focusin", onFocus);
    };
  }, [toolsOpen]);

  // Menu mobile : la page ne défile plus derrière, et il se referme si
  // la fenêtre passe à la largeur du menu de bureau.
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener?.("change", onChange);
    return () => {
      document.body.style.overflow = previous;
      desktop.removeEventListener?.("change", onChange);
    };
  }, [menuOpen]);

  // Menu mobile ouvert : la tabulation boucle dans l'en-tête.
  const trapFocus = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!menuOpen || event.key !== "Tab" || !headerRef.current) return;
    const focusable = Array.from(
      headerRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    ).filter((element) => element.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const toolsActive = pathname.startsWith("/outils");
  const shortcut = isMac ? "⌘K" : "Ctrl K";

  return (
    <>
      <header
        ref={headerRef}
        onKeyDown={trapFocus}
        className={`site-header sticky top-0 z-50 border-b bg-background transition-[box-shadow,border-color] duration-300 ease-apple ${scrolled ? "border-border shadow-e2" : "border-transparent"}`}
      >
        <div
          className={`max-w-7xl mx-auto px-4 md:px-6 flex items-center justify-between gap-3 transition-[height] duration-300 ease-apple motion-reduce:transition-none ${
            scrolled ? "h-16 md:h-[68px]" : "h-[72px] md:h-20"
          }`}
        >
          <Link to="/" className="flex items-center gap-2.5 shrink-0 rounded-xl" aria-label="DocuSûr — accueil">
            <span className="w-10 h-10 bg-white border border-border rounded-xl flex items-center justify-center">
              <BrandEmblem size={30} priority />
            </span>
            <span className="font-display text-xl font-extrabold text-navy tracking-tight">
              Docu<span className="text-primary">Sûr</span>
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-7" aria-label="Navigation principale">
            <button
              ref={toolsButtonRef}
              type="button"
              onClick={() => setToolsOpen((open) => !open)}
              aria-expanded={toolsOpen}
              aria-controls="menu-outils"
              className={`inline-flex h-11 items-center gap-1 text-[15px] font-semibold transition-colors hover:text-primary ${
                toolsActive || toolsOpen ? "text-primary" : "text-foreground"
              }`}
            >
              Outils
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-300 ease-apple motion-reduce:transition-none ${
                  toolsOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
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
              type="button"
              onClick={openCommandPalette}
              className="hidden sm:flex items-center gap-2 h-11 pl-4 pr-2 rounded-full border border-border bg-card text-muted-foreground hover:border-primary hover:text-primary transition-colors"
              aria-label="Rechercher un outil"
              title={`Rechercher un outil (${shortcut})`}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-semibold lg:hidden xl:inline">Rechercher</span>
              <kbd className="text-[10px] font-bold bg-secondary border border-border rounded-full px-2 py-0.5 whitespace-nowrap">
                {shortcut}
              </kbd>
            </button>
            {canInstall && (
              <button
                type="button"
                onClick={install}
                className="btn btn-sm btn-soft hidden xl:inline-flex h-11"
                title="Installer l'application"
              >
                <Download className="w-4 h-4" aria-hidden="true" /> Installer
              </button>
            )}
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className={ICON_BUTTON}
              aria-label="Historique récent"
              title="Historique récent"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
            </button>
            <ContactCardButton />
            <ThemeToggle />
            {PREMIUM_ENABLED && (
              <Suspense fallback={null}>
                <PremiumHeaderLink />
              </Suspense>
            )}
            <Link to="/outils" className="btn btn-md btn-primary hidden md:inline-flex">
              Ouvrir les outils
            </Link>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className={`lg:hidden ${ICON_BUTTON}`}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={menuOpen}
              aria-controls="menu-mobile"
            >
              {menuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Menu « Outils » (bureau) : les familles et leurs premiers outils */}
        {toolsOpen && (
          <div
            id="menu-outils"
            ref={toolsPanelRef}
            className="menu-in absolute inset-x-0 top-full hidden border-y border-border bg-background shadow-e4 lg:block"
          >
            <div className="max-w-7xl mx-auto px-6 py-8">
              <div className="grid grid-cols-5 gap-6">
                {TOOL_CATEGORIES.map((category) => (
                  <div key={category.name}>
                    <p className={`${MENU_LABEL} flex items-center gap-2`}>
                      <category.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span className="text-navy">{category.name}</span>
                      <span aria-hidden="true">· {category.tools.length}</span>
                    </p>
                    <ul>
                      {category.tools.slice(0, TOOLS_PER_COLUMN).map((tool) => (
                        <li key={tool.id}>
                          <Link
                            to={`/outils/${tool.id}`}
                            onClick={() => setToolsOpen(false)}
                            className="-mx-2 flex min-h-10 items-center rounded-lg px-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary hover:text-primary"
                          >
                            {tool.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex items-center justify-between gap-6 border-t border-border pt-5">
                <p className="text-sm text-muted-foreground">
                  Astuce : <kbd className="rounded-md border border-border bg-secondary px-1.5 py-0.5 text-xs font-bold">{shortcut}</kbd>{" "}
                  ouvre la recherche depuis n'importe quelle page.
                </p>
                <Link to="/outils" onClick={() => setToolsOpen(false)} className="btn btn-md btn-soft">
                  Voir les {tools.length} outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Menu mobile : panneau plein écran sous l'en-tête */}
        {menuOpen && (
          <div
            id="menu-mobile"
            className="menu-in absolute inset-x-0 top-full h-[calc(100dvh-100%)] overflow-y-auto overscroll-contain border-t border-border bg-background lg:hidden"
          >
            <div className="menu-stagger mx-auto flex max-w-2xl flex-col gap-7 px-4 pb-10 pt-5">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openCommandPalette();
                }}
                className="flex h-12 w-full items-center gap-3 rounded-full border border-border bg-card px-5 text-sm font-semibold text-muted-foreground"
              >
                <Search className="h-4 w-4 text-primary" aria-hidden="true" /> Rechercher un outil…
              </button>

              <nav aria-label="Navigation mobile">
                <ul className="divide-y divide-border border-y border-border">
                  {MOBILE_LINKS.map((link) => (
                    <li key={link.to}>
                      <NavLink
                        to={link.to}
                        end
                        onClick={() => setMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex min-h-14 items-center gap-4 px-1 font-display text-lg font-bold transition-colors hover:text-primary ${
                            isActive ? "text-primary" : "text-navy"
                          }`
                        }
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
                          <link.icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="flex-1">{link.label}</span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </nav>

              <div>
                <p className={MENU_LABEL}>Outils populaires</p>
                <ul className="grid grid-cols-2 gap-2">
                  {POPULAR_TOOLS.map((tool) => (
                    <li key={tool.id}>
                      <Link
                        to={`/outils/${tool.id}`}
                        onClick={() => setMenuOpen(false)}
                        className="flex min-h-12 items-center gap-2.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold leading-tight text-foreground transition-colors hover:border-primary hover:text-primary"
                      >
                        <tool.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        {tool.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className={MENU_LABEL}>Affichage</p>
                <ThemeSwitch />
              </div>

              <div className="flex flex-col gap-3">
                <Link to="/outils" onClick={() => setMenuOpen(false)} className="btn btn-lg btn-primary w-full">
                  Ouvrir les outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {canInstall && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void install();
                    }}
                    className="btn btn-md btn-soft w-full"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" /> Installer l'application
                  </button>
                )}
              </div>

              <nav aria-label="Informations légales">
                <ul className="flex flex-wrap gap-x-5">
                  {LEGAL_LINKS.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        onClick={() => setMenuOpen(false)}
                        className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-primary"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
        )}
      </header>

      <SessionHistory open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}
