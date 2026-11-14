import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";

type Mode = "light" | "dark" | "system";

/**
 * Le thème clair est le thème par défaut : l'absence de valeur signifie « clair ».
 * « dark » et « system » sont enregistrés quand le visiteur les choisit.
 */
const STORAGE_KEY = "docusur-theme";

const MODES: { id: Mode; label: string; icon: LucideIcon }[] = [
  { id: "light", label: "Clair", icon: Sun },
  { id: "dark", label: "Sombre", icon: Moon },
  { id: "system", label: "Système", icon: Monitor },
];

const listeners = new Set<() => void>();

function readMode(): Mode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "dark" || stored === "system" ? stored : "light";
  } catch {
    return "light";
  }
}

let mode: Mode = typeof window === "undefined" ? "light" : readMode();

function applyMode() {
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(dark ? "dark" : "light");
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
  // En mode « système », suivre en direct le réglage de l'appareil.
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
    if (mode === "system") applyMode();
  });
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

function useThemeMode(): Mode {
  return useSyncExternalStore(
    subscribe,
    () => mode,
    () => "light" as Mode,
  );
}

/** Bouton compact de l'en-tête : fait défiler clair → sombre → système. */
export function ThemeToggle() {
  const current = useThemeMode();
  const index = MODES.findIndex((entry) => entry.id === current);
  const active = MODES[index];
  const next = MODES[(index + 1) % MODES.length];
  const label = `Thème : ${active.label.toLowerCase()}. Passer au thème ${next.label.toLowerCase()}`;

  return (
    <button
      type="button"
      onClick={() => setMode(next.id)}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-primary"
      aria-label={label}
      title={label}
    >
      <active.icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

/** Sélecteur à trois positions (clair / sombre / système) pour les menus et le pied de page. */
export function ThemeSwitch({ onDark = false }: { onDark?: boolean }) {
  const current = useThemeMode();

  return (
    <div
      role="group"
      aria-label="Thème d'affichage"
      className={`inline-flex rounded-full border p-1 ${onDark ? "border-white/15 bg-white/5" : "border-border bg-secondary"}`}
    >
      {MODES.map((entry) => {
        const selected = entry.id === current;
        const idle = onDark ? "text-white/75 hover:text-white" : "text-muted-foreground hover:text-foreground";
        const on = onDark ? "bg-white text-navy-deep shadow-e2" : "bg-card text-primary shadow-e2";
        return (
          <button
            key={entry.id}
            type="button"
            aria-pressed={selected}
            onClick={() => setMode(entry.id)}
            className={`inline-flex h-11 items-center gap-1.5 rounded-full px-4 font-display text-xs font-bold transition-colors ${
              selected ? on : idle
            }`}
          >
            <entry.icon className="h-3.5 w-3.5" aria-hidden="true" /> {entry.label}
          </button>
        );
      })}
    </div>
  );
}
