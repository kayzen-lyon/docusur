import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

// Affiche une invite discrète quand une nouvelle version de l'app est disponible,
// pour l'appliquer sans que l'utilisateur ait à vider son cache manuellement.
export function PwaUpdater() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<(() => void) | null>(null);

  useEffect(() => {
    let mounted = true;
    // Import dynamique du module virtuel de vite-plugin-pwa
    import("virtual:pwa-register")
      .then(({ registerSW }) => {
        const update = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (mounted) setNeedRefresh(true);
          },
        });
        if (mounted) setUpdateFn(() => () => update(true));
      })
      .catch(() => { /* SW indisponible (dev) */ });
    return () => { mounted = false; };
  }, []);

  if (!needRefresh) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[110] max-w-xs">
      <div className="bg-card border border-border rounded-xl shadow-2xl p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-trust-blue/10 flex items-center justify-center shrink-0">
          <RefreshCw className="w-4 h-4 text-trust-blue" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold text-foreground mb-0.5">Nouvelle version disponible</p>
          <p className="text-xs text-muted-foreground mb-3">Rechargez pour profiter des derniers outils.</p>
          <div className="flex gap-2">
            <button
              onClick={() => updateFn?.()}
              className="bg-primary text-primary-foreground font-display text-xs font-bold px-3 py-1.5 rounded-full hover:shadow-e3 transition"
            >
              Mettre à jour
            </button>
            <button
              onClick={() => setNeedRefresh(false)}
              className="text-xs font-semibold text-muted-foreground px-3 py-1.5 rounded-full hover:text-foreground transition"
            >
              Plus tard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
