import { useEffect, useRef, useState } from "react";
import { RefreshCw, WifiOff, X } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { isDesktopApp } from "@/lib/native";

// Messages d'état de l'application : nouvelle version disponible, et
// passage hors ligne. Les deux sont annoncés poliment aux lecteurs d'écran
// (la région existe dès le chargement, son contenu change ensuite).
export function PwaUpdater() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  // Une référence, pas un état : la fonction ne s'affiche pas.
  const updateRef = useRef<((reload?: boolean) => Promise<void>) | null>(null);
  const online = useOnlineStatus();

  useEffect(() => {
    // Application Windows : tout est déjà installé, rien à mettre en cache.
    if (isDesktopApp()) return;
    let mounted = true;
    // Import dynamique du module virtuel de vite-plugin-pwa
    import("virtual:pwa-register")
      .then(({ registerSW }) => {
        updateRef.current = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (mounted) setNeedRefresh(true);
          },
        });
      })
      .catch(() => { /* Service worker indisponible (développement, navigateur ancien) */ });
    return () => { mounted = false; };
  }, []);

  // Chaque nouvelle coupure réaffiche l'indicateur.
  useEffect(() => {
    if (online) setOfflineDismissed(false);
  }, [online]);

  const applyUpdate = () => {
    setUpdating(true);
    const update = updateRef.current;
    if (!update) {
      window.location.reload();
      return;
    }
    update(true).catch(() => window.location.reload());
  };

  const showOffline = !isDesktopApp() && !online && !offlineDismissed;

  return (
    // Sur mobile : bandeau étroit en bas, au-dessus de la zone de geste du
    // système, qui laisse passer les clics autour de lui. Sur grand écran :
    // carte dans l'angle inférieur droit.
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[110] flex flex-col items-stretch gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-4 sm:max-w-sm sm:items-end sm:px-0 sm:pb-4"
    >
      {showOffline && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-border bg-card py-2 pl-4 pr-2 shadow-e3">
          <WifiOff className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="flex-1 text-sm text-foreground">
            <span className="font-semibold">Hors ligne</span> — les outils déjà utilisés restent disponibles.
          </p>
          <button
            type="button"
            onClick={() => setOfflineDismissed(true)}
            aria-label="Masquer l'indicateur hors ligne"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {needRefresh && (
        <div className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-e4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-trust-blue/10">
            <RefreshCw className={`h-4 w-4 text-trust-blue ${updating ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
          </div>
          <div className="flex-1">
            <p className="mb-0.5 font-display text-sm font-bold text-foreground">Nouvelle version disponible</p>
            <p className="mb-3 text-xs text-muted-foreground">
              La page sera rechargée : terminez ou téléchargez d'abord un traitement en cours.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={applyUpdate} disabled={updating} className="btn btn-primary h-11 px-5 text-sm">
                {updating ? "Mise à jour…" : "Mettre à jour"}
              </button>
              <button type="button" onClick={() => setNeedRefresh(false)} className="btn btn-outline h-11 px-5 text-sm">
                Plus tard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
