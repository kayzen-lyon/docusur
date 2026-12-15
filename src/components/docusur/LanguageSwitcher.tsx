import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

/**
 * Sélecteur de langue, même construction que celui de www : le drapeau seul
 * ouvre un panneau, chaque langue porte son nom dans sa propre langue.
 *
 * Seules les langues dont le contenu existe réellement sont listées. DocuSûr
 * n'est aujourd'hui publié qu'en français : le panneau n'a qu'une entrée.
 * Ajouter une langue = ajouter une ligne ici, une fois ses pages traduites.
 */
export interface SiteLocale {
  code: string;
  hreflang: string;
  endonym: string;
  flag: string;
  dir: "ltr" | "rtl";
}

export const LOCALES: readonly SiteLocale[] = [
  { code: "fr", hreflang: "fr", endonym: "Français", flag: "/flags/fr.svg", dir: "ltr" },
];

const CURRENT = LOCALES[0];

export function LanguageSwitcher() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Échap ferme et rend le focus au déclencheur ; les flèches parcourent la liste.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const items = Array.from(rootRef.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? []);
      if (!items.length) return;
      event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "ArrowDown" ? at + 1 : at - 1;
      items[(next + items.length) % items.length]?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Clic hors du composant : `mousedown`, pour fermer avant qu'une navigation ne l'emporte.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  // Ouverture au clavier : le focus entre dans le panneau.
  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus();
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Langue : ${CURRENT.endonym}. Changer de langue`}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      >
        <img
          src={CURRENT.flag}
          alt=""
          width={22}
          height={16}
          className="h-4 w-[22px] rounded-[2px] object-cover shadow-[0_0_0_1px_hsl(var(--border))]"
          decoding="sync"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Choisir la langue"
          className="absolute end-0 top-full z-50 mt-2 min-w-[13rem] overflow-y-auto rounded-2xl border border-border bg-popover py-2 shadow-e4"
        >
          {LOCALES.map((locale) => (
            <button
              key={locale.code}
              type="button"
              role="menuitem"
              lang={locale.hreflang}
              dir={locale.dir}
              onClick={() => setOpen(false)}
              aria-current={locale.code === CURRENT.code ? "true" : undefined}
              className="flex w-full items-center gap-3 bg-muted/60 px-4 py-2.5 text-start font-display text-sm font-semibold text-primary transition-colors duration-150"
            >
              <img
                src={locale.flag}
                alt=""
                width={22}
                height={16}
                loading="lazy"
                decoding="async"
                className="h-4 w-[22px] shrink-0 rounded-[2px] object-cover shadow-[0_0_0_1px_hsl(var(--border))]"
              />
              <span className="flex-1">{locale.endonym}</span>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
