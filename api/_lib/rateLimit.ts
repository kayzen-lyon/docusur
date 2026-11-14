// Limitation de débit « au mieux », en mémoire de l'instance.
//
// LIMITE À CONNAÎTRE : ce compteur vit dans la mémoire d'UNE instance de
// fonction. Vercel peut en lancer plusieurs en parallèle et les recycle sans
// prévenir : le compteur n'est donc ni partagé ni durable. Il freine un
// client qui insiste sur une instance chaude, pas une attaque répartie. Une
// vraie protection demanderait un stockage partagé (Redis/KV) ou les règles
// du pare-feu Vercel.

const WINDOW_MS = 60_000;
/** Au-delà de ce nombre de clients suivis, les fenêtres expirées sont purgées. */
const MAX_TRACKED_CLIENTS = 5_000;

interface Window {
  startedAt: number;
  count: number;
}

export interface RateLimiter {
  /** Compte une requête ; renvoie 0 si elle passe, sinon le délai d'attente en secondes. */
  hit(clientId: string, now: number): number;
}

export function createRateLimiter(maxPerWindow: number): RateLimiter {
  // Seul état mutable du service : il est confiné à cette fermeture.
  const windows = new Map<string, Window>();

  function purge(now: number): void {
    for (const [clientId, window] of windows) {
      if (now - window.startedAt >= WINDOW_MS) windows.delete(clientId);
    }
    // Toujours trop d'entrées actives : on repart de zéro plutôt que de grossir.
    if (windows.size >= MAX_TRACKED_CLIENTS) windows.clear();
  }

  return {
    hit(clientId, now) {
      const current = windows.get(clientId);
      if (!current || now - current.startedAt >= WINDOW_MS) {
        if (windows.size >= MAX_TRACKED_CLIENTS) purge(now);
        windows.set(clientId, { startedAt: now, count: 1 });
        return 0;
      }
      if (current.count >= maxPerWindow) {
        return Math.max(1, Math.ceil((current.startedAt + WINDOW_MS - now) / 1000));
      }
      windows.set(clientId, { startedAt: current.startedAt, count: current.count + 1 });
      return 0;
    },
  };
}
