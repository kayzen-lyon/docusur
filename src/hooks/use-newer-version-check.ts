import { useEffect, useState } from "react";
import { reloadIfNewerVersion } from "@/lib/sw-refresh";

/**
 * Sur une page « introuvable » : vrai tant qu'on vérifie si une version plus
 * récente du site connaît l'adresse (elle est alors activée et la page rechargée).
 */
export function useNewerVersionCheck(): boolean {
  const [checking, setChecking] = useState(
    () => typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller && navigator.onLine,
  );
  useEffect(() => {
    if (!checking) return;
    let active = true;
    reloadIfNewerVersion(window.location.pathname).then((reloading) => {
      if (active && !reloading) setChecking(false);
    });
    return () => { active = false; };
  }, [checking]);
  return checking;
}
