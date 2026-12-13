import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadIfNewerVersion } from './sw-refresh';

type Listener = () => void;

function fakeWorker(state: ServiceWorkerState) {
  const listeners: Listener[] = [];
  return {
    state,
    postMessage: vi.fn(),
    addEventListener: (_: string, fn: Listener) => listeners.push(fn),
    become(next: ServiceWorkerState) { this.state = next; listeners.forEach((fn) => fn()); },
  };
}

function install(options: { controller?: boolean; waiting?: unknown; installing?: unknown; online?: boolean }) {
  const controllerListeners: Listener[] = [];
  const registration = {
    waiting: options.waiting ?? null,
    installing: options.installing ?? null,
    update: vi.fn(async () => undefined),
  };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      controller: options.controller === false ? null : {},
      getRegistration: vi.fn(async () => registration),
      addEventListener: (_: string, fn: Listener) => controllerListeners.push(fn),
    },
  });
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: options.online ?? true });
  return { registration, fireControllerChange: () => controllerListeners.forEach((fn) => fn()) };
}

describe('reloadIfNewerVersion', () => {
  const reload = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    reload.mockReset();
    vi.stubGlobal('location', { ...window.location, reload });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('active la version en attente puis recharge la page', async () => {
    const waiting = fakeWorker('installed');
    const { registration, fireControllerChange } = install({ waiting });
    await expect(reloadIfNewerVersion('/outils/nouveau')).resolves.toBe(true);
    expect(registration.update).toHaveBeenCalled();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).not.toHaveBeenCalled();
    fireControllerChange();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('attend la fin de l\'installation d\'une version trouvée à l\'instant', async () => {
    const installing = fakeWorker('installing');
    install({ installing });
    const result = reloadIfNewerVersion('/outils/nouveau');
    await Promise.resolve();
    installing.become('installed');
    await expect(result).resolves.toBe(true);
    expect(installing.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('ne fait rien sans version plus récente (adresse vraiment inconnue)', async () => {
    install({});
    await expect(reloadIfNewerVersion('/outils/faute-de-frappe')).resolves.toBe(false);
  });

  it('ne recharge qu\'une fois par adresse, pour ne jamais boucler', async () => {
    install({ waiting: fakeWorker('installed') });
    await reloadIfNewerVersion('/outils/nouveau');
    const second = fakeWorker('installed');
    install({ waiting: second });
    await expect(reloadIfNewerVersion('/outils/nouveau')).resolves.toBe(false);
    expect(second.postMessage).not.toHaveBeenCalled();
  });

  it('ne fait rien hors ligne ni sans service worker', async () => {
    install({ waiting: fakeWorker('installed'), online: false });
    await expect(reloadIfNewerVersion('/outils/nouveau')).resolves.toBe(false);
    install({ waiting: fakeWorker('installed'), controller: false });
    await expect(reloadIfNewerVersion('/outils/nouveau')).resolves.toBe(false);
  });
});
