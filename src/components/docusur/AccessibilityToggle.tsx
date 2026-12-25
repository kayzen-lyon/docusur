import { useEffect, useRef, useState } from "react";
import { Accessibility, Eye, Moon, Type, ZoomIn, ZoomOut } from "lucide-react";
import { useThemeMode } from "./ThemeToggle";

interface A11ySettings {
  /** 0 = normal, 1 = grand, 2 = très grand. */
  fontSize: number;
  highContrast: boolean;
  dyslexicFont: boolean;
  oled: boolean;
}

const DEFAULTS: A11ySettings = { fontSize: 0, highContrast: false, dyslexicFont: false, oled: false };
const SIZES = ["100%", "112%", "125%"];
const SIZE_LABELS = ["Normal", "Grand", "Très grand"];

/** Clé et format repris par public/theme-init.js, qui applique ces réglages avant le premier rendu. */
const STORAGE_KEY = "docusur-a11y";

function readSettings(): A11ySettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return { ...DEFAULTS, ...JSON.parse(stored) };
  } catch {
    // Stockage indisponible (navigation privée) : réglages par défaut.
  }
  return DEFAULTS;
}

const TOGGLE = "flex w-full min-h-11 items-center gap-3 rounded-xl border p-3 text-left text-sm font-semibold transition-colors";

/**
 * Bouton et panneau d'accessibilité, mêmes réglages que sur www : taille du
 * texte, contraste renforcé, police lisible (Atkinson Hyperlegible), noir pur
 * (thème sombre seulement). Les réglages sont mémorisés sur l'appareil.
 */
export function AccessibilityToggle() {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<A11ySettings>(readSettings);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Le noir pur ne s'applique que sous `.dark` : en thème clair, le bouton est désactivé.
  const oledAvailable = useThemeMode() === "dark";

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Stockage indisponible : le réglage vaut pour la session.
    }
    const root = document.documentElement;
    root.style.fontSize = SIZES[settings.fontSize] ?? "100%";
    root.classList.toggle("high-contrast", settings.highContrast);
    root.classList.toggle("dyslexic-font", settings.dyslexicFont);
    root.classList.toggle("oled", settings.oled);
  }, [settings]);

  const update = <K extends keyof A11ySettings>(key: K, value: A11ySettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));

  // Échap et clic extérieur ferment le panneau.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="acces-flottant no-print fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] left-[max(0.5rem,env(safe-area-inset-left))] z-50 md:bottom-[calc(8rem+env(safe-area-inset-bottom,0px))] md:left-[max(1.5rem,env(safe-area-inset-left))]"
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-e2 transition-colors hover:bg-accent/90"
        aria-label="Accessibilité"
        aria-expanded={open}
        aria-controls="a11y-panel"
      >
        <Accessibility className="h-5 w-5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id="a11y-panel"
          role="group"
          aria-label="Accessibilité"
          className="menu-in absolute bottom-14 left-0 w-64 space-y-4 rounded-2xl border border-border bg-card p-5 shadow-e4"
        >
          <p className="font-display text-sm font-bold" aria-hidden="true">Accessibilité</p>

          <div className="space-y-2">
            <p id="a11y-size-label" className="font-display text-xs font-semibold text-muted-foreground">
              Taille du texte
            </p>
            <div className="flex items-center gap-2" role="group" aria-labelledby="a11y-size-label">
              <button
                type="button"
                onClick={() => update("fontSize", Math.max(0, settings.fontSize - 1))}
                disabled={settings.fontSize === 0}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-border transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Réduire le texte"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex-1 text-center text-sm font-semibold" aria-live="polite">
                {SIZE_LABELS[settings.fontSize]}
              </div>
              <button
                type="button"
                onClick={() => update("fontSize", Math.min(2, settings.fontSize + 1))}
                disabled={settings.fontSize === 2}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-border transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Agrandir le texte"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => update("highContrast", !settings.highContrast)}
            aria-pressed={settings.highContrast}
            className={`${TOGGLE} ${settings.highContrast ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Contraste renforcé
          </button>

          <button
            type="button"
            onClick={() => update("dyslexicFont", !settings.dyslexicFont)}
            aria-pressed={settings.dyslexicFont}
            className={`${TOGGLE} ${settings.dyslexicFont ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
          >
            <Type className="h-4 w-4" aria-hidden="true" />
            Police lisible
          </button>

          <button
            type="button"
            onClick={() => update("oled", !settings.oled)}
            aria-pressed={settings.oled}
            disabled={!oledAvailable}
            aria-describedby={oledAvailable ? undefined : "a11y-oled-hint"}
            className={`${TOGGLE} disabled:cursor-not-allowed disabled:opacity-50 ${
              settings.oled && oledAvailable ? "border-foreground bg-muted text-foreground" : "border-border enabled:hover:bg-muted"
            }`}
          >
            <Moon className="h-4 w-4" aria-hidden="true" />
            <span>
              Noir pur
              {!oledAvailable && (
                <span id="a11y-oled-hint" className="block text-xs font-normal text-muted-foreground">
                  Disponible avec le thème sombre
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettings(DEFAULTS)}
            className="min-h-11 w-full text-center text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
          >
            Réinitialiser
          </button>
        </div>
      )}
    </div>
  );
}
