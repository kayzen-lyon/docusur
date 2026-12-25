import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArrowUpRight, Clock, Search, X } from "lucide-react";
import { AGENCY_LINKS, APPOINTMENT_LABEL, FEATURED_APPS, GROUP_LINKS, QUOTE_LABEL } from "@/lib/group";
import { POPULAR_TOOLS, TOOL_CATEGORIES } from "./sections/categories";

const PILLS = [
  { to: "/outils", label: "Tous les outils" },
  { to: "/automatisations", label: "Automatisations" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/securite", label: "Sécurité" },
  { to: "/a-propos", label: "À propos" },
  { to: "/installer", label: "Installer" },
];

const SECTION_TITLE = "mb-3 font-display text-sm font-bold uppercase tracking-[0.18em] text-primary";

interface MobileMenuProps {
  open: boolean;
  currentPath: string;
  onClose: () => void;
  onOpenHistory: () => void;
}

/**
 * Panneau du menu mobile, même enveloppe que celui de www : dialogue modal
 * suspendu sous le bandeau et l'en-tête, pastilles de navigation, appel à
 * l'action, puis les familles d'outils et le groupe KAYZEN. Focus piégé,
 * Échap ferme, le focus revient au bouton d'ouverture.
 */
export function MobileMenu({ open, currentPath, onClose, onOpenHistory }: MobileMenuProps) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);

  // Le portail n'existe qu'après le montage : le HTML prérendu ne contient pas le panneau.
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    lastFocused.current = document.activeElement as HTMLElement;
    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [],
      );
    focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      lastFocused.current?.focus();
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      ref={panelRef}
      id="mobile-menu-panel"
      className="menu-panel-enter fixed inset-x-0 bottom-0 top-[calc(var(--topbanner-h)+var(--header-h))] z-[80] overflow-y-auto bg-background lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Menu de navigation"
    >
      <div className="mx-auto max-w-5xl px-5 py-6">
        <div className="space-y-6">
          <div className="flex items-start gap-3">
            <div className="flex flex-1 flex-wrap gap-2">
              {PILLS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={onClose}
                  className={`rounded-full border px-4 py-2 font-display text-sm font-semibold transition-colors duration-200 ${
                    currentPath === link.to
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:border-primary hover:text-primary"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le menu"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors duration-150 hover:bg-muted"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/outils" onClick={onClose} className="btn btn-lg btn-primary w-full sm:w-auto">
              Ouvrir les outils
            </Link>
            <button
              type="button"
              onClick={() => {
                onClose();
                window.dispatchEvent(new Event("open-command-palette"));
              }}
              className="btn btn-lg btn-soft w-full sm:w-auto"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> Rechercher un outil
            </button>
            <button type="button" onClick={onOpenHistory} className="btn btn-lg btn-soft w-full sm:w-auto">
              <Clock className="h-4 w-4" aria-hidden="true" /> Historique récent
            </button>
          </div>

          <section aria-labelledby="mobile-outils">
            <h2 id="mobile-outils" className={SECTION_TITLE}>Outils populaires</h2>
            <ul className="grid grid-cols-2 gap-2">
              {POPULAR_TOOLS.map((tool) => (
                <li key={tool.id}>
                  <Link
                    to={`/outils/${tool.id}`}
                    onClick={onClose}
                    className="flex min-h-12 items-center gap-2.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold leading-tight text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    <tool.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {tool.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="mobile-familles">
            <h2 id="mobile-familles" className={SECTION_TITLE}>Familles d'outils</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {TOOL_CATEGORIES.map((category) => (
                <li key={category.path}>
                  <Link
                    to={category.path}
                    onClick={onClose}
                    className="flex min-h-12 items-center gap-2.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold leading-tight text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    <category.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {category.name}
                    <span className="ml-auto text-xs text-muted-foreground">{category.tools.length} outils</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="mobile-kayzen" className="rounded-3xl border border-border bg-card p-4 shadow-e4">
            <h2 id="mobile-kayzen" className={SECTION_TITLE}>KAYZEN</h2>
            <ul className="mb-4 grid grid-cols-1 gap-1 sm:grid-cols-2">
              {AGENCY_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="block rounded-2xl border border-transparent px-3 py-2 transition-colors duration-200 hover:border-border hover:bg-muted/50"
                  >
                    <span className="block font-display text-sm font-semibold text-foreground">{link.label}</span>
                    <span className="block text-xs text-muted-foreground">{link.desc}</span>
                  </a>
                </li>
              ))}
            </ul>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {FEATURED_APPS.map((app) => (
                <li key={app.id}>
                  <a
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-12 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold leading-tight text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    {app.name}
                    <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="sr-only">(nouvel onglet)</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <a href={GROUP_LINKS.appointment} className="btn btn-md btn-soft w-full sm:w-auto">
                {APPOINTMENT_LABEL}
              </a>
              <a href={GROUP_LINKS.quote} className="btn btn-md btn-primary w-full sm:w-auto">
                {QUOTE_LABEL}
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
