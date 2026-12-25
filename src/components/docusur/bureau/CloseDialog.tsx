import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { commander, ecouter } from "@/lib/bureau/fenetre";

/** Demande confirmation quand on ferme la fenêtre pendant un traitement. */
export function CloseDialog() {
  const [open, setOpen] = useState(false);
  useEffect(() => ecouter("fermeture", () => setOpen(true)), []);

  const stay = () => {
    setOpen(false);
    void commander("rester");
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) stay(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[220] bg-navy-deep/40 animate-in fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          role="alertdialog"
          className="fixed left-1/2 top-1/2 z-[221] w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-popover p-6 shadow-e4 outline-none"
        >
          <Dialog.Title className="text-xl">Un traitement est en cours</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">
            Si vous fermez DocuSûr maintenant, il sera interrompu et son résultat perdu. Vos fichiers d'origine ne changent pas.
          </Dialog.Description>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => void commander("quitter")} className="btn btn-md btn-outline">Fermer quand même</button>
            <button type="button" autoFocus onClick={stay} className="btn btn-md btn-primary">Continuer</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
