import { useEffect, useRef, useState, useCallback } from "react";
import { Upload, Type, Highlighter, Square, Trash2, Download, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { downloadBlob } from "@/lib/pdf/download";

type Tool = "text" | "highlight" | "rect";
interface Item {
  id: number;
  page: number;
  tool: Tool;
  x: number; y: number; // coordonnées relatives (0..1) coin haut-gauche
  w?: number; h?: number; // pour highlight/rect (relatif)
  text?: string;
  color: string;
  size: number;
}

const COLORS = ["#c9252c", "#1160d4", "#0b8556", "#111111", "#f5c518"];

// Éditeur visuel : on charge un PDF, on clique sur l'aperçu d'une page pour y
// placer du texte, un surlignage ou un rectangle, puis on exporte via pdf-lib.
export function PdfEditor() {
  const [file, setFile] = useState<File | null>(null);
  const [pageImages, setPageImages] = useState<string[]>([]);
  const [dims, setDims] = useState<{ w: number; h: number }[]>([]);
  const [page, setPage] = useState(0);
  const [tool, setTool] = useState<Tool>("text");
  const [color, setColor] = useState(COLORS[0]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const idRef = useRef(1);
  const drag = useRef<{ id: number; startX: number; startY: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const loadFile = useCallback(async (f: File) => {
    setLoading(true);
    setFile(f);
    setItems([]);
    setResult(null);
    try {
      const pdfjsLib = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      const imgs: string[] = [];
      const ds: { w: number; h: number }[] = [];
      const max = Math.min(doc.numPages, 30);
      for (let i = 0; i < max; i++) {
        const pg = await doc.getPage(i + 1);
        const viewport = pg.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width; canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pg.render({ canvasContext: ctx, viewport, intent: "print" }).promise;
        imgs.push(canvas.toDataURL("image/jpeg", 0.8));
        const base = pg.getViewport({ scale: 1 });
        ds.push({ w: base.width, h: base.height });
      }
      setPageImages(imgs);
      setDims(ds);
      setPage(0);
    } finally {
      setLoading(false);
    }
  }, []);

  const onOverlayClick = (e: React.MouseEvent) => {
    if (drag.current) return;
    const rect = overlayRef.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    if (tool === "text") {
      const text = window.prompt("Texte à ajouter :");
      if (!text) return;
      setItems((s) => [...s, { id: idRef.current++, page, tool, x, y, text, color, size: 16 }]);
    } else {
      // surlignage/rectangle : taille par défaut, déplaçable ensuite
      setItems((s) => [...s, { id: idRef.current++, page, tool, x, y, w: 0.25, h: tool === "highlight" ? 0.03 : 0.08, color, size: 16 }]);
    }
  };

  const startDrag = (e: React.PointerEvent, id: number) => {
    e.stopPropagation();
    drag.current = { id, startX: e.clientX, startY: e.clientY };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const rect = overlayRef.current!.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setItems((s) => s.map((it) => (it.id === drag.current!.id ? { ...it, x: Math.max(0, Math.min(1, nx)), y: Math.max(0, Math.min(1, ny)) } : it)));
  };
  const endDrag = () => { setTimeout(() => (drag.current = null), 0); };

  const removeItem = (id: number) => setItems((s) => s.filter((it) => it.id !== id));

  const exportPdf = async () => {
    if (!file) return;
    setExporting(true);
    try {
      const { PDFDocument, rgb, StandardFonts } = await import("pdf-lib");
      const doc = await PDFDocument.load(await file.arrayBuffer());
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      const hex = (h: string) => {
        const n = h.replace("#", "");
        return rgb(parseInt(n.slice(0, 2), 16) / 255, parseInt(n.slice(2, 4), 16) / 255, parseInt(n.slice(4, 6), 16) / 255);
      };
      for (const it of items) {
        const pg = pages[it.page];
        if (!pg) continue;
        const { width, height } = pg.getSize();
        const px = it.x * width;
        const py = height - it.y * height; // origine PDF en bas
        if (it.tool === "text" && it.text) {
          pg.drawText(it.text, { x: px, y: py - it.size, size: it.size, font, color: hex(it.color) });
        } else if (it.tool === "highlight") {
          pg.drawRectangle({ x: px, y: py - (it.h! * height), width: it.w! * width, height: it.h! * height, color: hex(it.color), opacity: 0.4 });
        } else if (it.tool === "rect") {
          pg.drawRectangle({ x: px, y: py - (it.h! * height), width: it.w! * width, height: it.h! * height, borderColor: hex(it.color), borderWidth: 2 });
        }
      }
      const bytes = await doc.save();
      setResult(new Blob([bytes as unknown as ArrayBuffer], { type: "application/pdf" }));
    } finally {
      setExporting(false);
    }
  };

  if (result) {
    return (
      <div className="bg-card p-8 rounded-2xl border border-emerald/30 text-center space-y-5">
        <p className="text-lg font-bold text-foreground">PDF modifié ({items.length} élément{items.length > 1 ? "s" : ""})</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={() => downloadBlob(result, (file?.name.replace(/\.pdf$/i, "") || "document") + "_modifié.pdf")} className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-display px-6 py-3 rounded-full font-semibold hover:shadow-e3 transition text-sm">
            <Download className="w-4 h-4" /> Télécharger
          </button>
          <button onClick={() => setResult(null)} className="border border-border text-muted-foreground hover:text-foreground px-6 py-3 rounded-xl text-sm transition">Continuer l'édition</button>
        </div>
      </div>
    );
  }

  if (!file || loading) {
    return (
      <div
        onClick={() => document.getElementById("editor-file")?.click()}
        className="cursor-pointer bg-card p-10 rounded-2xl border-2 border-dashed border-border hover:border-primary/40 flex flex-col items-center gap-4 text-center transition"
      >
        {loading ? <Loader2 className="w-8 h-8 text-trust-blue animate-spin" /> : <Upload className="w-8 h-8 text-muted-foreground" />}
        <p className="text-lg font-bold text-navy">{loading ? "Chargement du PDF…" : "Déposez un PDF à éditer"}</p>
        <input id="editor-file" type="file" accept=".pdf" className="hidden" onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
      </div>
    );
  }

  const pageItems = items.filter((it) => it.page === page);
  const d = dims[page] || { w: 595, h: 842 };

  return (
    <div className="space-y-4">
      {/* Barre d'outils */}
      <div className="flex flex-wrap items-center gap-2 bg-card border border-border rounded-xl p-2">
        {([["text", Type, "Texte"], ["highlight", Highlighter, "Surligner"], ["rect", Square, "Cadre"]] as const).map(([t, Icon, label]) => (
          <button key={t} onClick={() => setTool(t)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${tool === t ? "bg-primary text-primary-foreground font-display" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
        <div className="w-px h-6 bg-border mx-1" />
        {COLORS.map((c) => (
          <button key={c} onClick={() => setColor(c)} aria-label={`Couleur ${c}`} className={`w-6 h-6 rounded-full border-2 transition ${color === c ? "border-foreground scale-110" : "border-transparent"}`} style={{ background: c }} />
        ))}
        <div className="flex-1" />
        <button onClick={exportPdf} disabled={exporting || !items.length} className="inline-flex items-center gap-1.5 bg-primary text-primary-foreground font-display px-4 py-1.5 rounded-full text-xs font-bold hover:shadow-e3 transition disabled:opacity-40">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Exporter
        </button>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Sélectionnez un outil et une couleur, puis <b>cliquez sur la page</b> pour placer l'élément. Glissez pour déplacer, cliquez sur 🗑 pour supprimer.
      </p>

      {/* Aperçu de page avec calque d'édition */}
      <div className="relative mx-auto shadow-lg" style={{ maxWidth: 640 }}>
        <div ref={overlayRef} onClick={onOverlayClick} onPointerMove={moveDrag} onPointerUp={endDrag} className="relative cursor-crosshair select-none" style={{ aspectRatio: `${d.w} / ${d.h}` }}>
          <img src={pageImages[page]} alt={`Page ${page + 1}`} className="w-full h-full object-contain pointer-events-none rounded" draggable={false} />
          {pageItems.map((it) => (
            <div
              key={it.id}
              onPointerDown={(e) => startDrag(e, it.id)}
              className="absolute group cursor-move"
              style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: it.tool === "text" ? "auto" : `${(it.w || 0) * 100}%`, height: it.tool === "text" ? "auto" : `${(it.h || 0) * 100}%` }}
            >
              {it.tool === "text" && <span style={{ color: it.color, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>{it.text}</span>}
              {it.tool === "highlight" && <div className="w-full h-full" style={{ background: it.color, opacity: 0.4 }} />}
              {it.tool === "rect" && <div className="w-full h-full" style={{ border: `2px solid ${it.color}` }} />}
              <button onClick={(e) => { e.stopPropagation(); removeItem(it.id); }} className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition" aria-label="Supprimer">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation de pages */}
      {pageImages.length > 1 && (
        <div className="flex items-center justify-center gap-4">
          <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="p-2 rounded-lg border border-border disabled:opacity-30 hover:bg-secondary transition"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-sm font-semibold text-muted-foreground">Page {page + 1} / {pageImages.length}</span>
          <button onClick={() => setPage((p) => Math.min(pageImages.length - 1, p + 1))} disabled={page === pageImages.length - 1} className="p-2 rounded-lg border border-border disabled:opacity-30 hover:bg-secondary transition"><ChevronRight className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}
