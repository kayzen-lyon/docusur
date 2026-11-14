import { useId, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { downloadBlob } from "@/lib/pdf/download";
import { COMPANY, absoluteUrl } from "@/lib/site";

/** Contenu du fichier texte remis au client : la clé, et comment s'en servir. */
function licenceFileText(licenceKey: string): string {
  return [
    "DocuSûr Premium — clé de licence",
    "",
    licenceKey,
    "",
    "Conservez ce fichier : la clé n'est pas envoyée automatiquement par courriel.",
    `Pour activer Premium sur un autre appareil, ou gérer votre abonnement : ${absoluteUrl("/premium")}`,
    `En cas de perte de la clé, écrivez à ${COMPANY.email} avec l'adresse électronique utilisée lors du paiement.`,
    "",
  ].join("\r\n");
}

/** Clé de licence en lecture seule, avec « Copier » et « Télécharger la clé (.txt) ». */
export function LicenceKeyBox({ licenceKey }: { licenceKey: string }) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(licenceKey);
      setCopied(true);
      setMessage("Clé copiée dans le presse-papiers.");
    } catch {
      // Presse-papiers refusé : la clé est sélectionnée, prête pour Ctrl/⌘ + C.
      fieldRef.current?.focus();
      fieldRef.current?.select();
      setCopied(false);
      setMessage("Copie automatique impossible : la clé est sélectionnée, copiez-la avec Ctrl/⌘ + C.");
    }
  };

  const download = () => {
    downloadBlob(new Blob([licenceFileText(licenceKey)], { type: "text/plain;charset=utf-8" }), "docusur-premium-cle-de-licence.txt");
    setMessage("Fichier « docusur-premium-cle-de-licence.txt » téléchargé.");
  };

  return (
    <div className="space-y-3">
      <label htmlFor={fieldId} className="block font-display text-sm font-bold text-navy">
        Votre clé de licence
      </label>
      <textarea
        id={fieldId}
        ref={fieldRef}
        readOnly
        rows={4}
        value={licenceKey}
        onFocus={(event) => event.target.select()}
        spellCheck={false}
        className="block w-full resize-none break-all rounded-xl border border-border bg-secondary px-4 py-3 font-mono text-xs leading-relaxed text-foreground"
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={copy} className="btn btn-md btn-primary">
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />} Copier
        </button>
        <button type="button" onClick={download} className="btn btn-md btn-outline">
          <Download className="h-4 w-4" aria-hidden="true" /> Télécharger la clé (.txt)
        </button>
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
