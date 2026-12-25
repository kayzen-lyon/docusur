/** Application Android (Capacitor) : `window.Capacitor` y est injecté. */
export function isNativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}

/** Application Windows (Tauri) : repère posé par src-tauri/src/main.rs. */
export function isDesktopApp(): boolean {
  return (globalThis as { __DOCUSUR_BUREAU__?: boolean }).__DOCUSUR_BUREAU__ === true;
}

/** Où se fait le traitement, dans les mots de l'utilisateur. */
export const LIEU_TRAITEMENT = isDesktopApp() ? 'sur votre ordinateur' : isNativeApp() ? 'sur votre appareil' : 'dans votre navigateur';
