import { useEffect, useState } from "react";

interface A11ySettings {
  /** 0 = normal, 1 = grand, 2 = très grand. */
  fontSize: number;
  highContrast: boolean;
  dyslexicFont: boolean;
  oled: boolean;
}

const DEFAULTS: A11ySettings = { fontSize: 0, highContrast: false, dyslexicFont: false, oled: false };
const SIZES = ["100%", "112%", "125%"];
export const SIZE_LABELS = ["Normal", "Grand", "Très grand"];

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

/** Taille du texte, contraste, police lisible et noir pur : lus, appliqués et mémorisés sur l'appareil. */
export function useA11ySettings() {
  const [settings, setSettings] = useState<A11ySettings>(readSettings);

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

  const reset = () => setSettings(DEFAULTS);

  return { settings, update, reset };
}
