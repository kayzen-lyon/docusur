import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";

interface FeuilleProps {
  ouverte: boolean;
  titre: string;
  detail?: string;
  fermer: () => void;
  children: ReactNode;
}

/** Feuille qui monte du bas de l'écran ; centrée sur tablette. */
export function Feuille({ ouverte, titre, detail, fermer, children }: FeuilleProps) {
  return (
    <Dialog.Root open={ouverte} onOpenChange={(etat) => { if (!etat) fermer(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="feuille-voile" />
        <Dialog.Content className="feuille" aria-describedby={undefined} onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }}>
          <span className="feuille-poignee" aria-hidden="true" />
          <Dialog.Title className="truncate px-5 font-display text-lg font-bold text-navy">{titre}</Dialog.Title>
          {detail && <p className="px-5 text-sm text-muted-foreground">{detail}</p>}
          <div className="feuille-contenu">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
