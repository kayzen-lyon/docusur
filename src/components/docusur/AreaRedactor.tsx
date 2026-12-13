import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, Copy, Download, Eraser, Loader2, Plus, ShieldCheck, Upload } from "lucide-react";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import { checkFileSizes } from "@/lib/pdf/shared";
import type { RedactionArea } from "@/lib/pdf/area-redact";
import { usePremium } from "@/hooks/use-premium";
import { planBlockFor, type PlanBlock } from "@/lib/premium/limits";
import { UpgradeNotice } from "./premium/UpgradeNotice";

interface AreaRedactorProps {
  /** Appelé quand un PDF censuré a été produit (suivi des outils récemment utilisés). */
  onUsed?: () => void;
}

interface Zone extends RedactionArea { key: number }
interface PageView { url: string; w: number; h: number }

const MIN_SIZE = 0.005;
const STEP = 0.01;
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const baseName = (file: File) => file.name.replace(/\.pdf$/i, "") || "document";
const BAR_BUTTON = "btn btn-md btn-soft";

// Censure par zones : on trace des rectangles sur l'aperçu des pages ; MuPDF
// supprime ensuite tout ce qu'ils couvrent (texte, tracés, pixels d'image).
export function AreaRedactor({ onUsed }: AreaRedactorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(0);
  const [view, setView] = useState<PageView | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<RedactionArea | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [result, setResult] = useState<{ blob: Blob; count: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const [planBlock, setPlanBlock] = useState<PlanBlock | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const bytesRef = useRef<Uint8Array | null>(null);
  const cache = useRef(new Map<number, PageView>());
  const start = useRef<{ x: number; y: number } | null>(null);
  const nextKey = useRef(0);
  const pdfInput = useRef<HTMLInputElement>(null);
  const premiumState = usePremium();
  const planState = useMemo(
    () => ({ enabled: premiumState.enabled, premium: premiumState.premium || premiumState.loading }),
    [premiumState.enabled, premiumState.premium, premiumState.loading],
  );

  const dispose = useCallback(() => {
    cache.current.forEach((entry) => URL.revokeObjectURL(entry.url));
    cache.current.clear();
    const doc = docRef.current;
    docRef.current = null;
    if (doc) void doc.destroy().catch(() => undefined);
  }, []);
  useEffect(() => dispose, [dispose]);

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
    const block = planBlockFor("censurer-zones", [candidate], planState);
    if (block) { setPlanBlock(block); return; }
    setLoading(true);
    try {
      const data = new Uint8Array(await candidate.arrayBuffer());
      const { openPdf } = await import("@/lib/ux/pdf-preview");
      const doc = await openPdf(data.slice().buffer);
      dispose();
      docRef.current = doc;
      bytesRef.current = data;
      setFile(candidate);
      setNumPages(doc.numPages);
      setPage(0);
      setView(null);
      setZones([]);
      setSelected(null);
      setResult(null);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setError(/password/i.test(message)
        ? "Ce PDF est protégé par mot de passe : déverrouillez-le d'abord avec l'outil « Déverrouiller PDF »."
        : "Ce PDF n'a pas pu être ouvert.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const doc = docRef.current;
    if (!doc || !file) return;
    const cached = cache.current.get(page);
    if (cached) { setView(cached); return; }
    let cancelled = false;
    setPageLoading(true);
    (async () => {
      try {
        const [{ renderPage }, pdfPage] = await Promise.all([import("@/lib/ux/pdf-preview"), doc.getPage(page + 1)]);
        const rendered = await renderPage(pdfPage, 1.5);
        if (cancelled || docRef.current !== doc) return;
        const entry = { url: URL.createObjectURL(rendered.blob), w: rendered.width, h: rendered.height };
        cache.current.set(page, entry);
        setView(entry);
      } catch {
        if (!cancelled) setError(`La page ${page + 1} n'a pas pu être affichée.`);
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [file, page]);

  const fraction = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) };
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    start.current = fraction(event);
    setSelected(null);
    setDraft({ page, ...start.current, w: 0, h: 0 });
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const point = fraction(event);
    const s = start.current;
    setDraft({ page, x: Math.min(s.x, point.x), y: Math.min(s.y, point.y), w: Math.abs(point.x - s.x), h: Math.abs(point.y - s.y) });
  };

  const onPointerUp = () => {
    if (draft && draft.w > MIN_SIZE && draft.h > MIN_SIZE) {
      const key = nextKey.current++;
      setZones((current) => [...current, { ...draft, key }]);
      setSelected(key);
      setAnnouncement(`Zone ajoutée sur la page ${page + 1}.`);
    }
    start.current = null;
    setDraft(null);
  };

  const addCentered = () => {
    const key = nextKey.current++;
    setZones((current) => [...current, { page, x: 0.35, y: 0.45, w: 0.3, h: 0.1, key }]);
    setSelected(key);
    setAnnouncement(`Zone ajoutée au centre de la page ${page + 1}. Flèches pour la déplacer, Maj et flèches pour la redimensionner.`);
  };

  const repeatOnAllPages = () => {
    const zone = zones.find((z) => z.key === selected);
    if (!zone) return;
    const copies = Array.from({ length: numPages }, (_, p) => p)
      .filter((p) => p !== zone.page)
      .map((p) => ({ ...zone, page: p, key: nextKey.current++ }));
    setZones((current) => [...current, ...copies]);
    setAnnouncement(`Zone copiée sur ${copies.length} autre(s) page(s).`);
  };

  const clearPage = () => {
    setZones((current) => current.filter((z) => z.page !== page));
    setSelected(null);
    setAnnouncement(`Zones de la page ${page + 1} retirées.`);
  };

  const onZoneKeyDown = (event: KeyboardEvent<HTMLButtonElement>, zone: Zone) => {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      setZones((current) => current.filter((z) => z.key !== zone.key));
      setSelected(null);
      setAnnouncement("Zone supprimée.");
      return;
    }
    const delta = moves[event.key];
    if (!delta) return;
    event.preventDefault();
    setZones((current) => current.map((z) => {
      if (z.key !== zone.key) return z;
      if (event.shiftKey) {
        return { ...z, w: clamp(z.w + delta[0], MIN_SIZE * 2, 1 - z.x), h: clamp(z.h + delta[1], MIN_SIZE * 2, 1 - z.y) };
      }
      return { ...z, x: clamp(z.x + delta[0], 0, 1 - z.w), y: clamp(z.y + delta[1], 0, 1 - z.h) };
    }));
  };

  const apply = async () => {
    if (!bytesRef.current || !zones.length) return;
    setWorking(true);
    setError("");
    try {
      const { redactAreas } = await import("@/lib/pdf/area-redact");
      const out = await redactAreas(bytesRef.current, zones);
      setResult({ blob: new Blob([new Uint8Array(out.bytes)], { type: "application/pdf" }), count: out.count });
      onUsed?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La censure n'a pas pu être appliquée.");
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
          <h2 className="text-xl">Zones censurées</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.count} zone(s) : texte, tracés et pixels d'image supprimés, puis noircis · {formatFileSize(result.blob.size)}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Ouvrez le résultat et vérifiez-le avant de le transmettre.</p>
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={() => downloadBlob(result.blob, `${baseName(file)}_censuré.pdf`)} className="btn btn-md btn-primary">
            <Download className="h-4 w-4" aria-hidden="true" /> Télécharger
          </button>
          <button type="button" onClick={() => setResult(null)} className="btn btn-md btn-outline">Revenir aux zones</button>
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
            {loading ? "Ouverture du PDF…" : "Déposez un PDF à censurer, ou cliquez pour le choisir"}
          </span>
          {!loading && <span className="text-sm text-muted-foreground">Le fichier reste dans votre navigateur</span>}
        </button>
        {pdfPicker}
        {errorBox}
      </div>
    );
  }

  const onPage = zones.filter((z) => z.page === page);
  const shown = draft ? [...onPage, { ...draft, key: -1 }] : onPage;

  return (
    <div className="space-y-4">
      {pdfPicker}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2">
        <button type="button" className={BAR_BUTTON} onClick={() => setPage((p) => p - 1)} disabled={page === 0} aria-label="Page précédente">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="min-w-24 text-center text-sm font-semibold tabular-nums text-foreground">Page {page + 1} / {numPages}</span>
        <button type="button" className={BAR_BUTTON} onClick={() => setPage((p) => p + 1)} disabled={page >= numPages - 1} aria-label="Page suivante">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <button type="button" className={BAR_BUTTON} onClick={addCentered}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter une zone
        </button>
        <button type="button" className={BAR_BUTTON} onClick={repeatOnAllPages} disabled={selected === null || numPages < 2}>
          <Copy className="h-4 w-4" aria-hidden="true" /> Sur toutes les pages
        </button>
        <button type="button" className={BAR_BUTTON} onClick={clearPage} disabled={!onPage.length}>
          <Eraser className="h-4 w-4" aria-hidden="true" /> Vider la page
        </button>
        <button type="button" onClick={() => pdfInput.current?.click()} className="btn btn-md btn-outline ml-auto">Autre PDF</button>
      </div>
      <p className="text-sm text-muted-foreground">
        Tracez un rectangle sur la page pour chaque zone à censurer. Une zone sélectionnée se déplace avec les flèches, se redimensionne avec Maj + flèches et s'efface avec Suppr.
      </p>
      {errorBox}

      <div className="mx-auto max-w-3xl">
        <div
          className="relative cursor-crosshair touch-none select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm"
          style={{ aspectRatio: view ? `${view.w} / ${view.h}` : "595 / 842" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          data-testid="redaction-page"
        >
          {view && <img src={view.url} alt={`Aperçu de la page ${page + 1}`} className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />}
          {pageLoading && (
            <div className="absolute inset-0 flex items-center justify-center" role="status">
              <Loader2 className="h-6 w-6 animate-spin text-trust-blue motion-reduce:animate-none" aria-hidden="true" />
              <span className="sr-only">Affichage de la page…</span>
            </div>
          )}
          {shown.map((zone, index) => (
            <button
              key={zone.key}
              type="button"
              tabIndex={zone.key === -1 ? -1 : 0}
              aria-label={`Zone ${index + 1} de la page ${page + 1}`}
              aria-pressed={selected === zone.key}
              onClick={() => setSelected(zone.key)}
              onFocus={() => setSelected(zone.key)}
              onKeyDown={(event) => onZoneKeyDown(event, zone)}
              className={`absolute bg-black/75 outline-none ${selected === zone.key ? "ring-2 ring-bright-red ring-offset-1" : ""}`}
              style={{ left: `${zone.x * 100}%`, top: `${zone.y * 100}%`, width: `${zone.w * 100}%`, height: `${zone.h * 100}%` }}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {zones.length ? `${zones.length} zone(s) sur ${new Set(zones.map((z) => z.page)).size} page(s).` : "Aucune zone tracée."}
          {" "}Le contenu couvert est supprimé du fichier, pas seulement masqué.
        </p>
        <button type="button" onClick={() => void apply()} disabled={working || !zones.length} className="btn btn-md btn-primary">
          {working ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          Censurer les zones
        </button>
      </div>
    </div>
  );
}
