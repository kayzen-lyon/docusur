import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowRight, ChevronDown, Clock, Menu, Search, X } from "lucide-react";
import { isPremiumEnabled } from "@/lib/premium/plans";
import { MegaMenu, type MegaPanel } from "./MegaMenu";
import { MobileMenu } from "./MobileMenu";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { SessionHistory } from "./SessionHistory";
import { ContactCardButton } from "./contact/ContactCardButton";
import { BrandEmblem } from "./ui/BrandEmblem";
import { ThemeToggle } from "./ThemeToggle";

// Pastille « Premium » : chargée à part, et seulement si l'offre est ouverte,
// pour que la vérification de licence ne pèse pas sur la première visite.
const PREMIUM_ENABLED = isPremiumEnabled();
const PremiumHeaderLink = lazy(() => import("./premium/PremiumHeaderLink"));

const NAV_LINKS = [
  { to: "/automatisations", label: "Automatisations" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/securite", label: "Sécurité" },
  { to: "/a-propos", label: "À propos" },
];

const NAV_ITEM = "py-2 text-sm font-display font-semibold whitespace-nowrap transition-colors duration-150";
const ICON_BUTTON =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground";

function openCommandPalette() {
  window.dispatchEvent(new Event("open-command-palette"));
}

/**
 * En-tête « intelligent », même comportement que celui de www : il s'efface
 * quand on descend dans la page et revient dès qu'on remonte. Seule
 * `transform` est animée ; le <main> garde son décalage. Il ne se replie
 * jamais tant qu'un menu est ouvert ou que le focus clavier est dedans.
 */
export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mega, setMega] = useState<MegaPanel | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  const headerRef = useRef<HTMLElement>(null);
  const megaTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const triggerRefs = useRef<Record<MegaPanel, HTMLButtonElement | null>>({ tools: null, group: null });
  const focusMegaOnOpen = useRef(false);

  useEffect(() => () => clearTimeout(megaTimeout.current), []);

  useEffect(() => {
    let lastY = window.scrollY;
    let downStreak = 0;
    let ticking = false;
    let frame = 0;
    // 8 px de mouvement pour filtrer les tremblements, 96 px depuis le haut
    // avant d'autoriser le repli ; deux lectures vers le bas de suite pour se
    // replier, une seule vers le haut pour revenir (le geste qui compte).
    const DELTA = 8;
    const TOP_ZONE = 96;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY;
        setScrolled(y > 8);
        if (y <= TOP_ZONE) {
          downStreak = 0;
          setHidden(false);
        } else if (delta > DELTA) {
          downStreak += 1;
          if (downStreak >= 2) setHidden(true);
        } else if (delta < -DELTA) {
          downStreak = 0;
          setHidden(false);
        }
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  // Tout menu se referme au changement de page.
  useEffect(() => {
    setMenuOpen(false);
    setMega(null);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  // Le panneau mobile se referme si la fenêtre passe à la largeur du menu de bureau.
  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener?.("change", onChange);
    return () => desktop.removeEventListener?.("change", onChange);
  }, [menuOpen]);

  // Échap ferme le méga-menu ; le focus revient sur son déclencheur s'il était dans le panneau.
  useEffect(() => {
    if (!mega) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const inMega = headerRef.current?.querySelector("[data-mega-menu]")?.contains(document.activeElement);
      const trigger = triggerRefs.current[mega];
      setMega(null);
      if (inMega) trigger?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mega]);

  // Ouverture au clavier : le focus entre dans le panneau une fois rendu.
  useEffect(() => {
    if (!mega || !focusMegaOnOpen.current) return;
    focusMegaOnOpen.current = false;
    headerRef.current?.querySelector<HTMLElement>("[data-mega-menu] a")?.focus();
  }, [mega]);

  const closeAll = useCallback(() => {
    setMenuOpen(false);
    setMega(null);
  }, []);

  const openMega = (panel: MegaPanel) => {
    clearTimeout(megaTimeout.current);
    setMega(panel);
  };
  const scheduleCloseMega = () => {
    megaTimeout.current = setTimeout(() => setMega(null), 200);
  };

  const onTriggerKeyDown = (panel: MegaPanel) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusMegaOnOpen.current = true;
      openMega(panel);
    }
  };

  // Le panneau se ferme quand le focus quitte l'en-tête. `next` nul (clic sur
  // un lien dans Safari) : ne pas fermer, le clic n'est pas encore arrivé.
  const onHeaderBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (!mega) return;
    const next = event.relatedTarget as Node | null;
    if (next && !event.currentTarget.contains(next)) setMega(null);
  };

  const toolsActive = pathname.startsWith("/outils");
  const folded = hidden && !menuOpen && !mega && !historyOpen;

  const trigger = (panel: MegaPanel, label: string, active: boolean) => (
    <div className="relative" onMouseEnter={() => openMega(panel)} onMouseLeave={scheduleCloseMega}>
      <button
        ref={(node) => {
          triggerRefs.current[panel] = node;
        }}
        type="button"
        aria-expanded={mega === panel}
        aria-controls={`mega-${panel}`}
        onClick={() => (mega === panel ? setMega(null) : openMega(panel))}
        onKeyDown={onTriggerKeyDown(panel)}
        className={`flex items-center gap-1 ${NAV_ITEM} ${active || mega === panel ? "text-primary" : "text-foreground hover:text-primary"}`}
      >
        {label}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${mega === panel ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <>
      <header
        ref={headerRef}
        data-scrolled={scrolled ? "true" : undefined}
        className={`site-chrome site-header fixed z-50 w-full ${folded ? "-translate-y-[calc(100%+var(--topbanner-h))]" : "translate-y-0"}`}
        style={{ top: "var(--topbanner-h)" }}
        onFocusCapture={() => setHidden(false)}
        onBlur={onHeaderBlur}
      >
        <nav
          className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6"
          style={{ height: "var(--header-h)" }}
          aria-label="Navigation principale"
        >
          <Link to="/" className="relative z-50 flex shrink-0 items-center gap-2.5" onClick={closeAll} aria-label="DocuSûr — accueil">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-white">
              <BrandEmblem size={30} priority />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-navy max-[359.98px]:hidden sm:text-xl lg:hidden xl:inline">
              Docu<span className="text-primary">Sûr</span>
            </span>
          </Link>

          <div className="hidden items-center gap-4 lg:flex xl:gap-6">
            {trigger("tools", "Outils", toolsActive)}
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `${NAV_ITEM} border-b-2 ${isActive ? "border-primary text-primary" : "border-transparent text-foreground hover:text-primary"}`
                }
              >
                {link.label}
              </NavLink>
            ))}
            {trigger("group", "KAYZEN", false)}
            <Link
              to="/outils"
              className="group flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary px-5 text-sm font-display font-bold text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
            >
              Ouvrir les outils
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="relative z-50 flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={openCommandPalette}
              className={`${ICON_BUTTON} hidden sm:flex`}
              aria-label="Rechercher un outil"
              title="Rechercher un outil (Ctrl K)"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className={`${ICON_BUTTON} hidden xl:flex`}
              aria-label="Historique récent"
              title="Historique récent"
            >
              <Clock className="h-5 w-5" aria-hidden="true" />
            </button>
            <ContactCardButton />
            <LanguageSwitcher />
            <ThemeToggle />
            {PREMIUM_ENABLED && (
              <Suspense fallback={null}>
                <PremiumHeaderLink />
              </Suspense>
            )}
            <button
              type="button"
              className={`${ICON_BUTTON} !text-foreground lg:hidden`}
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu-panel"
            >
              {menuOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
            </button>
          </div>
        </nav>

        {mega && (
          <MegaMenu
            panel={mega}
            currentPath={pathname}
            onClose={closeAll}
            onMouseEnter={() => openMega(mega)}
            onMouseLeave={scheduleCloseMega}
          />
        )}
      </header>

      <MobileMenu
        open={menuOpen}
        currentPath={pathname}
        onClose={closeAll}
        onOpenHistory={() => {
          setMenuOpen(false);
          setHistoryOpen(true);
        }}
      />

      <SessionHistory open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}
