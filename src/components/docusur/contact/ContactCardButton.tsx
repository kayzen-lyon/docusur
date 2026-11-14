import { Suspense, lazy, useCallback, useState } from "react";
import { QrCode } from "lucide-react";

// La carte (QR codes, coordonnées, vCard) n'est chargée qu'au premier clic :
// elle ne pèse rien au démarrage de la page.
const ContactCardPortal = lazy(() => import("./ContactCard"));

/** Bouton de l'en-tête qui ouvre la carte de contact numérique. */
export function ContactCardButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // Survol ou focus : le module est préchargé pour une ouverture instantanée.
  const preload = useCallback(() => {
    import("./ContactCard").catch(() => undefined);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={preload}
        onFocus={preload}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Carte de contact numérique : QR codes et coordonnées"
        title="Carte de contact"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-primary ${className}`}
      >
        <QrCode className="h-4 w-4" aria-hidden="true" />
      </button>
      {open ? (
        <Suspense fallback={null}>
          <ContactCardPortal onClose={close} />
        </Suspense>
      ) : null}
    </>
  );
}
