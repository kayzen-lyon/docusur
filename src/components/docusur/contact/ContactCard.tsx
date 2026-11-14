import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Globe, Mail, MapPin, Phone, Star, X, type LucideIcon } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { BrandEmblem } from "@/components/docusur/ui/BrandEmblem";
import { CONTACT_CARD, QR_PANELS, type QrPanelId } from "@/lib/contact-card";

const PANEL_ICONS: Record<QrPanelId, LucideIcon> = { site: Globe, maps: MapPin, avis: Star };

function QrSelector({ active, onSelect }: { active: QrPanelId; onSelect: (id: QrPanelId) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-secondary p-1" role="group" aria-label="Choisir le QR code affiché">
      {QR_PANELS.map((panel) => {
        const Icon = PANEL_ICONS[panel.id];
        const selected = panel.id === active;
        return (
          <button
            key={panel.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(panel.id)}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl font-display text-sm font-bold transition-[background-color,color,box-shadow] duration-200 ease-apple ${
              selected ? "bg-card text-primary shadow-e2" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {panel.label}
          </button>
        );
      })}
    </div>
  );
}

function ContactRows() {
  const c = CONTACT_CARD;
  const row =
    "group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary";
  const icon =
    "h-4 w-4 shrink-0 text-primary transition-transform duration-200 ease-apple group-hover:scale-110 motion-reduce:transition-none";
  return (
    <div className="space-y-1">
      <a href={`tel:${c.phoneE164}`} className={row}>
        <Phone className={icon} aria-hidden="true" />
        {c.phoneDisplay}
      </a>
      <a href={`mailto:${c.email}`} className={row}>
        <Mail className={icon} aria-hidden="true" />
        {c.email}
      </a>
      <a href={c.mapsUrl} target="_blank" rel="noopener noreferrer" className={row}>
        <MapPin className={icon} aria-hidden="true" />
        <span>
          {c.street}, {c.postalCode} {c.city}
          <span className="block text-xs text-muted-foreground">{c.hours}</span>
          <span className="sr-only"> (itinéraire sur Google Maps, nouvel onglet)</span>
        </span>
      </a>
    </div>
  );
}

/** Boîte de dialogue : QR codes, coordonnées et vCard à enregistrer. */
function ContactCardDialog({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState<QrPanelId>("site");
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useFocusTrap(panelRef, true, closeRef);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const panel = QR_PANELS.find((entry) => entry.id === active) ?? QR_PANELS[0];

  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-navy-deep/55 backdrop-blur-sm backdrop-saturate-150" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="contact-card-enter relative max-h-[calc(100dvh-1.5rem)] w-full max-w-sm overflow-y-auto rounded-[28px] border border-border bg-card shadow-e4"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-white shadow-e1">
              <BrandEmblem size={32} />
            </span>
            <div>
              <p id={titleId} className="font-display text-base font-extrabold leading-tight text-navy">
                Carte de contact {CONTACT_CARD.name}
              </p>
              <p className="text-sm text-muted-foreground">
                {CONTACT_CARD.subtitle}, éditeur de {CONTACT_CARD.product}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label="Fermer la carte de contact"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 border-t border-border px-5 py-4">
          <QrSelector active={active} onSelect={setActive} />
          <figure className="qr-frame relative mx-auto aspect-square w-full max-w-[13rem] rounded-2xl bg-white p-3 shadow-e2">
            <img
              src={panel.image}
              alt={`QR code : ${panel.description}`}
              width={208}
              height={208}
              className="h-full w-full"
              decoding="async"
            />
            <span className="qr-corner qr-corner--tl" aria-hidden="true" />
            <span className="qr-corner qr-corner--tr" aria-hidden="true" />
            <span className="qr-corner qr-corner--bl" aria-hidden="true" />
            <span className="qr-corner qr-corner--br" aria-hidden="true" />
          </figure>
          <p className="text-center text-sm">
            <a
              href={panel.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {panel.description}
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
          </p>
        </div>

        <div className="border-t border-border px-3 py-3">
          <ContactRows />
        </div>

        <div className="px-5 pb-5">
          <a href={CONTACT_CARD.vcardPath} download="kayzen-docusur.vcf" className="btn btn-primary btn-md w-full">
            <Download className="h-4 w-4" aria-hidden="true" />
            Enregistrer dans mes contacts
          </a>
        </div>
      </div>
    </div>
  );
}

/** Chargé à la demande par ContactCardButton : rendu dans un portail sur <body>. */
export default function ContactCardPortal({ onClose }: { onClose: () => void }) {
  return createPortal(<ContactCardDialog onClose={onClose} />, document.body);
}
