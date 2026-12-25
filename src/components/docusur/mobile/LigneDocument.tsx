import { FileText, Image as ImageIcon, Type } from "lucide-react";
import { formatFileSize } from "@/lib/pdf/download";
import { dateCourte, extensionDe, type DocumentLocal } from "@/lib/mobile/documents";

export function LigneDocument({ document, agir }: { document: DocumentLocal; agir: () => void }) {
  const extension = extensionDe(document.nom);
  const Icone = /^(jpe?g|png|webp)$/.test(extension) ? ImageIcon : /^(txt|md|csv)$/.test(extension) ? Type : FileText;
  return (
    <button type="button" className="ligne" onClick={agir}>
      <span className="pastille bg-primary/10 text-primary"><Icone className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{document.nom}</span>
        <span className="block text-sm font-normal text-muted-foreground">{dateCourte(document.date)} · {formatFileSize(document.taille)}</span>
      </span>
    </button>
  );
}
