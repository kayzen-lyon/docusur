import { useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ClipboardPaste, Download, FileDown, IndentDecrease, IndentIncrease, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import { checkFileSizes } from "@/lib/pdf/shared";
import { bookmarksToText, normalizeBookmarks, parseBookmarkText, readBookmarks, writeBookmarks, type Bookmark } from "@/lib/pdf/bookmarks";
import { usePremium } from "@/hooks/use-premium";
import { planBlockFor, type PlanBlock } from "@/lib/premium/limits";
import { UpgradeNotice } from "./premium/UpgradeNotice";

interface BookmarkEditorProps {
  /** Appelé quand un PDF a été produit (suivi des outils récemment utilisés). */
  onUsed?: () => void;
}

interface Row extends Bookmark { key: number }

const baseName = (file: File) => file.name.replace(/\.pdf$/i, "") || "document";
const INPUT = "w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const ICON_BUTTON = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent";

// Éditeur de signets : le plan du PDF s'affiche en liste ; on renomme, change
// la page, monte ou descend d'un niveau, ou colle une table des matières.
export function BookmarkEditor({ onUsed }: BookmarkEditorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [pasted, setPasted] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [result, setResult] = useState<{ blob: Blob; count: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const [planBlock, setPlanBlock] = useState<PlanBlock | null>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const idPrefix = useId();
  const premiumState = usePremium();
  const planState = useMemo(
    () => ({ enabled: premiumState.enabled, premium: premiumState.premium || premiumState.loading }),
    [premiumState.enabled, premiumState.premium, premiumState.loading],
  );

  const withKeys = (list: Bookmark[]): Row[] => list.map((b) => ({ ...b, key: nextKey.current++ }));

  const loadPdf = async (candidate: File | undefined) => {
    if (!candidate) return;
    setError("");
    setPlanBlock(null);
    if (!/\.pdf$/i.test(candidate.name) && candidate.type !== "application/pdf") {
      setError(`« ${candidate.name} » n'est pas un PDF.`);
      return;
    }
    const sizeError = checkFileSizes([candidate]);
    if (sizeError) { setError(sizeError); return; }
    const block = planBlockFor("signets", [candidate], planState);
    if (block) { setPlanBlock(block); return; }
    setLoading(true);
    try {
      const data = new Uint8Array(await candidate.arrayBuffer());
      const found = await readBookmarks(data);
      setFile(candidate);
      setBytes(data);
      setPageCount(found.pageCount);
      setRows(withKeys(found.bookmarks));
      setResult(null);
      setShowPaste(found.bookmarks.length === 0);
      setAnnouncement(found.bookmarks.length ? `${found.bookmarks.length} signet(s) trouvé(s).` : "Ce PDF n'a pas encore de signets.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ce PDF n'a pas pu être ouvert.");
    } finally {
      setLoading(false);
    }
  };

  const update = (index: number, patch: Partial<Bookmark>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const move = (index: number, delta: number) => {
    setRows((current) => {
      const next = [...current];
      const [row] = next.splice(index, 1);
      next.splice(index + delta, 0, row);
      return next;
    });
    setAnnouncement(`« ${rows[index].title} » déplacé ${delta < 0 ? "vers le haut" : "vers le bas"}.`);
  };

  const remove = (index: number) => {
    setAnnouncement(`« ${rows[index].title} » supprimé.`);
    setRows((current) => current.filter((_, i) => i !== index));
  };

  const add = () => {
    const last = rows[rows.length - 1];
    setRows((current) => [...current, ...withKeys([{ title: "Nouveau signet", pageIndex: last ? Math.min(last.pageIndex + 1, pageCount - 1) : 0, level: last?.level ?? 0 }])]);
  };

  const applyPaste = () => {
    try {
      const parsed = parseBookmarkText(pasted);
      const outside = parsed.filter((b) => b.pageIndex < 0 || b.pageIndex >= pageCount).length;
      setRows(withKeys(normalizeBookmarks(parsed, pageCount)));
      setError("");
      setShowPaste(false);
      setAnnouncement(`${parsed.length} signet(s) importé(s)${outside ? ` ; ${outside} page(s) hors du document ramenée(s) entre 1 et ${pageCount}` : ""}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Texte illisible.");
    }
  };

  const save = async () => {
    if (!bytes) return;
    setWorking(true);
    setError("");
    try {
      const list = normalizeBookmarks(rows, pageCount);
      const out = await writeBookmarks(bytes, list);
      setResult({ blob: new Blob([new Uint8Array(out)], { type: "application/pdf" }), count: list.length });
      onUsed?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Les signets n'ont pas pu être enregistrés.");
    } finally {
      setWorking(false);
    }
  };

  const errorBox = planBlock ? (
    <UpgradeNotice block={planBlock} emphasized />
  ) : error && (
    <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>
  );

  const pdfPicker = (
    <input ref={pdfInput} type="file" accept=".pdf,application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true"
      onChange={(event) => { void loadPdf(event.target.files?.[0]); event.target.value = ""; }} />
  );

  if (result && file) {
    return (
      <div className="fade-up space-y-5 rounded-2xl border border-emerald/30 bg-card p-6 text-center sm:p-8">
        <div role="status">
          <h2 className="text-xl">Signets enregistrés</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.count ? `${result.count} signet(s)` : "Tous les signets ont été retirés"} · {formatFileSize(result.blob.size)}
          </p>
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={() => downloadBlob(result.blob, `${baseName(file)}_signets.pdf`)} className="btn btn-md btn-primary">
            <Download className="h-4 w-4" aria-hidden="true" /> Télécharger
          </button>
          <button type="button" onClick={() => setResult(null)} className="btn btn-md btn-outline">Revenir aux signets</button>
        </div>
      </div>
    );
  }

  if (!file || loading) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          disabled={loading}
          onClick={() => pdfInput.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setDropping(true); }}
          onDragLeave={() => setDropping(false)}
          onDrop={(event) => { event.preventDefault(); setDropping(false); void loadPdf(event.dataTransfer.files?.[0]); }}
          className={`flex w-full cursor-pointer flex-col items-center gap-4 rounded-2xl border-2 border-dashed bg-card p-8 text-center transition-colors sm:p-10 ${
            dropping ? "border-primary bg-primary/5" : "border-border-strong/60 hover:border-primary"
          }`}
        >
          {loading ? (
            <Loader2 className="h-8 w-8 animate-spin text-trust-blue motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Upload className="h-8 w-8 text-primary" aria-hidden="true" />
          )}
          <span className="font-display text-lg font-bold text-navy" role={loading ? "status" : undefined}>
            {loading ? "Lecture des signets…" : "Déposez un PDF, ou cliquez pour le choisir"}
          </span>
          {!loading && <span className="text-sm text-muted-foreground">Le fichier reste dans votre navigateur</span>}
        </button>
        {pdfPicker}
        {errorBox}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pdfPicker}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
        <p className="mr-auto text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{file.name}</span> · {pageCount} page(s) · {rows.length} signet(s)
        </p>
        <button type="button" onClick={() => setShowPaste((open) => !open)} aria-expanded={showPaste} className="btn btn-md btn-soft">
          <ClipboardPaste className="h-4 w-4" aria-hidden="true" /> Coller une table des matières
        </button>
        <button type="button" disabled={!rows.length}
          onClick={() => downloadBlob(new Blob([bookmarksToText(normalizeBookmarks(rows, pageCount))], { type: "text/plain;charset=utf-8" }), `${baseName(file)}_signets.txt`)}
          className="btn btn-md btn-soft">
          <FileDown className="h-4 w-4" aria-hidden="true" /> Exporter en texte
        </button>
        <button type="button" onClick={() => pdfInput.current?.click()} className="btn btn-md btn-outline">Autre PDF</button>
      </div>
      {errorBox}

      {showPaste && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <label htmlFor={`${idPrefix}-paste`} className="block text-sm font-semibold text-foreground">Table des matières</label>
          <textarea id={`${idPrefix}-paste`} rows={7} value={pasted} onChange={(event) => setPasted(event.target.value)}
            placeholder={"Introduction ; 1\nChapitre 1 ; 2\n  1.1 Contexte ; 2\n  1.2 Méthode ; 4\nAnnexes ; 9"}
            className={`${INPUT} font-mono`} aria-describedby={`${idPrefix}-paste-hint`} />
          <p id={`${idPrefix}-paste-hint`} className="text-sm text-muted-foreground">
            Une ligne par signet, la page en fin de ligne. Le niveau vient de l'indentation ou d'une numérotation « 1.2 ». Cela remplace la liste actuelle.
          </p>
          <button type="button" onClick={applyPaste} disabled={!pasted.trim()} className="btn btn-md btn-primary">Remplacer la liste</button>
        </div>
      )}

      <ol className="space-y-2 rounded-2xl border border-border bg-card p-3 sm:p-4" aria-label="Signets">
        {rows.map((row, index) => {
          const id = `${idPrefix}-${row.key}`;
          const maxLevel = index === 0 ? 0 : rows[index - 1].level + 1;
          return (
            <li key={row.key} className="flex flex-wrap items-center gap-1 sm:flex-nowrap" style={{ paddingInlineStart: `${Math.min(row.level, 6) * 1.25}rem` }}>
              <label htmlFor={`${id}-t`} className="sr-only">Titre du signet {index + 1}, niveau {row.level + 1}</label>
              <input id={`${id}-t`} value={row.title} onChange={(event) => update(index, { title: event.target.value })} className={`${INPUT} min-w-0 basis-full sm:basis-0 sm:flex-1`} />
              <label htmlFor={`${id}-p`} className="sr-only">Page</label>
              <span aria-hidden="true" className="pl-1 text-xs text-muted-foreground">p.</span>
              <input id={`${id}-p`} type="number" min={1} max={pageCount} value={row.pageIndex + 1}
                onChange={(event) => update(index, { pageIndex: Math.max(0, Math.min(pageCount - 1, Number(event.target.value) - 1 || 0)) })}
                className={`${INPUT} !w-16 shrink-0 sm:!w-20`} />
              <button type="button" className={ICON_BUTTON} disabled={row.level === 0} onClick={() => update(index, { level: row.level - 1 })}
                aria-label={`Remonter « ${row.title} » d'un niveau`} title="Niveau supérieur">
                <IndentDecrease className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={ICON_BUTTON} disabled={row.level >= maxLevel} onClick={() => update(index, { level: row.level + 1 })}
                aria-label={`Placer « ${row.title} » sous le signet précédent`} title="Sous-niveau">
                <IndentIncrease className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={ICON_BUTTON} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Monter « ${row.title} »`} title="Monter">
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={ICON_BUTTON} disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label={`Descendre « ${row.title} »`} title="Descendre">
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" className={ICON_BUTTON} onClick={() => remove(index)} aria-label={`Supprimer « ${row.title} »`} title="Supprimer">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
        {rows.length === 0 && <li className="px-1 py-2 text-sm text-muted-foreground">Aucun signet : ajoutez-en ou collez une table des matières.</li>}
      </ol>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <button type="button" onClick={add} className="btn btn-md btn-outline">
          <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un signet
        </button>
        <button type="button" onClick={() => void save()} disabled={working} className="btn btn-md btn-primary">
          {working ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          Enregistrer le PDF
        </button>
      </div>
    </div>
  );
}
