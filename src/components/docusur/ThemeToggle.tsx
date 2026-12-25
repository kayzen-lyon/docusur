import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Mode = "light" | "dark";

/**
 * Le thème clair est le thème par défaut : l'absence de valeur signifie
 * « clair ». Il n'y a que deux états, clair et sombre, jamais « système » :
 * une ancienne valeur « system » déjà mémorisée est lue comme « clair ».
 *
 * Aucun flash : `public/theme-init.js`, chargé de façon synchrone dans le
 * <head>, pose la classe `dark` avant le premier affichage (la CSP interdit
 * les scripts inline). La clé et les valeurs ci-dessous doivent rester
 * alignées sur ce fichier.
 */
const STORAGE_KEY = "docusur-theme";

const listeners = new Set<() => void>();

function readMode(): Mode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

let mode: Mode = typeof window === "undefined" ? "light" : readMode();

function applyMode() {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(mode);
}

function notify() {
  listeners.forEach((listener) => listener());
}

function setMode(next: Mode) {
  mode = next;
  try {
    if (next === "light") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Stockage indisponible (navigation privée stricte) : le choix vaut pour la session.
  }
  applyMode();
  notify();
}

if (typeof window !== "undefined") {
  applyMode();
  // Synchroniser les onglets ouverts.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    mode = readMode();
    applyMode();
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleThemeMode() {
  setMode(mode === "dark" ? "light" : "dark");
}

export function useThemeMode(): Mode {
  return useSyncExternalStore(
    subscribe,
    () => mode,
    () => "light" as Mode,
  );
}

/**
 * Bouton de l'en-tête, même construction que celui de www : libellé FIXE et
 * `aria-pressed` (un nom qui change avec l'état serait lu en contradiction
 * avec lui). Seule l'icône change.
 */
export function ThemeToggle() {
  const current = useThemeMode();
  return (
    <button
      type="button"
      onClick={toggleThemeMode}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      aria-label="Thème sombre"
      aria-pressed={current === "dark"}
    >
      {current === "dark" ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}
