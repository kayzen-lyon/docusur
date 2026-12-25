import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { commander, ecouter, type Enregistre } from "@/lib/bureau/fenetre";

const VISIBLES = 3;
const DUREE = 9000;

function Toast({ file, onClose }: { file: Enregistre; onClose: () => void }) {
  const [held, setHeld] = useState(false);
  const [missing, setMissing] = useState(false);
  const failed = !file.reussi || missing;

  // Un message d'erreur, ou un message que l'on lit, ne disparaît pas tout seul.
  useEffect(() => {
    if (held || failed) return;
    const timer = setTimeout(onClose, DUREE);
    return () => clearTimeout(timer);
  }, [held, failed, onClose]);

  const act = async (command: "ouvrir-fichier" | "montrer-fichier") => {
    if (await commander(command, file.numero)) onClose();
    else setMissing(true);
  };

  return (
    <li
      className="menu-in pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-border bg-popover p-3.5 shadow-e4"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {failed ? (
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground" title={file.nom}>{file.nom}</p>
        <p className="text-xs text-muted-foreground">
          {missing
            ? "Fichier introuvable : il a été déplacé ou supprimé."
            : file.reussi
              ? "Enregistré dans vos téléchargements"
              : "L'enregistrement n'a pas abouti. Vérifiez l'espace libre, puis réessayez."}
        </p>
        {!failed && (
          <div className="-ml-2.5 mt-1 flex flex-wrap">
            {file.ouvrable && <button type="button" className="toast-action" onClick={() => void act("ouvrir-fichier")}>Ouvrir</button>}
            <button type="button" className="toast-action" onClick={() => void act("montrer-fichier")}>Afficher dans le dossier</button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={`Masquer le message sur ${file.nom}`}
        className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

/** Fichiers enregistrés par l'application Windows, à la place de la bulle d'Edge. */
export function DownloadToasts() {
  const [files, setFiles] = useState<Enregistre[]>([]);
  useEffect(() => ecouter("telechargement", (file) => setFiles((shown) => [...shown, file].slice(-VISIBLES))), []);

  return (
    <ul role="status" aria-label="Téléchargements" className="pointer-events-none fixed bottom-5 right-5 z-[210] flex w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-2">
      {files.map((file) => (
        <KeyedToast key={file.numero} file={file} setFiles={setFiles} />
      ))}
    </ul>
  );
}

function KeyedToast({ file, setFiles }: { file: Enregistre; setFiles: React.Dispatch<React.SetStateAction<Enregistre[]>> }) {
  const [close] = useState(() => () => setFiles((shown) => shown.filter((f) => f.numero !== file.numero)));
  return <Toast file={file} onClose={close} />;
}
