/** Application Android (Capacitor) : `window.Capacitor` y est injecté. */
export function isNativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}

/** Application Windows (Tauri) : repère posé par src-tauri/src/main.rs. */
export function isDesktopApp(): boolean {
  return (globalThis as { __DOCUSUR_BUREAU__?: boolean }).__DOCUSUR_BUREAU__ === true;
}
