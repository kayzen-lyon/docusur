const RELOADED_KEY = 'docusur:maj-page-inconnue';

/**
 * Une adresse inconnue peut venir d'une ancienne version du site gardée par le
 * service worker (outil ajouté depuis). Cherche une version plus récente ; s'il
 * y en a une, l'active et recharge la page. Une seule fois par adresse, pour ne
 * jamais boucler sur une adresse réellement inconnue.
 */
export async function reloadIfNewerVersion(path: string): Promise<boolean> {
  try {
    const sw = navigator.serviceWorker;
    if (!sw?.controller || !navigator.onLine) return false;
    if (sessionStorage.getItem(RELOADED_KEY) === path) return false;
    const registration = await sw.getRegistration();
    if (!registration) return false;
    await registration.update();
    const waiting = registration.waiting ?? (await installed(registration.installing));
    if (!waiting) return false;
    sessionStorage.setItem(RELOADED_KEY, path);
    sw.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  } catch {
    return false;
  }
}

function installed(worker: ServiceWorker | null): Promise<ServiceWorker | null> {
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state === 'installed') resolve(worker);
      else if (worker.state === 'redundant') resolve(null);
    };
    worker.addEventListener('statechange', check);
    check();
  });
}
