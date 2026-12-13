import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ChevronLeft, ChevronRight, Download, FolderOpen, Highlighter, ImagePlus, Loader2, Minus, MousePointerClick, Plus, Redo2,
  Square, Trash2, Type, Undo2, Upload,
} from "lucide-react";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import { checkFileSizes, isWinAnsi, loadPdfLib } from "@/lib/pdf/shared";
import { cssFontFamily, type PageContent, type SourceImage, type SourceLine } from "@/lib/pdf/content-edit";
import { usePremium } from "@/hooks/use-premium";
import { planBlockFor, type PlanBlock } from "@/lib/premium/limits";
import { UpgradeNotice } from "./premium/UpgradeNotice";
import {
  MAX_TEXT_SIZE, MIN_TEXT_SIZE, commit, createHistory, displayedSize, hexToRgb01, isPristine, itemFromImage, itemFromLine,
  moveItemBy, moveItemTo, redo, removedItem, replacePresent, resizeItemTo, sourcesToErase, toPdfPoint, toPdfRect,
  toPdfTextOrigin, undo, withTextSize,
  type EditorItem, type EditorTool, type History,
} from "@/lib/ux/pdf-editor-model";

interface PdfEditorProps {
  /** Appelé quand un PDF modifié a été produit (suivi des outils récemment utilisés). */
  onUsed?: () => void;
}

interface PageView {
  url: string;
  /** Dimensions de la page affichée, en points PDF. */
  w: number;
  h: number;
}

interface Draft {
  /** Identifiant du texte en cours de modification, absent pour un nouveau texte. */
  id?: number;
  x: number;
  y: number;
  text: string;
  /** Largeur de la ligne d'origine, pour un champ de saisie à sa mesure. */
  w?: number;
}

// Encres proposées : ce sont les couleurs écrites dans le PDF, pas celles de l'interface.
const INKS = [
  { value: "#c9252c", label: "Rouge" },
  { value: "#1160d4", label: "Bleu" },
  { value: "#0b8556", label: "Vert" },
  { value: "#111111", label: "Noir" },
  { value: "#f5c518", label: "Jaune" },
];

/** « edit » : cliquer sur un texte ou une image du PDF pour le modifier. */
type ActiveTool = "edit" | "text" | "highlight" | "rect";

const TOOLS: { id: ActiveTool; label: string; icon: typeof Type }[] = [
  { id: "edit", label: "Modifier", icon: MousePointerClick },
  { id: "text", label: "Texte", icon: Type },
  { id: "highlight", label: "Surligner", icon: Highlighter },
  { id: "rect", label: "Cadre", icon: Square },
];

const TOOL_NAMES: Record<EditorTool, string> = { text: "Texte", highlight: "Surlignage", rect: "Cadre", image: "Image", erase: "Contenu supprimé" };
const isImageFile = (file: File) => /^image\/(png|jpeg)$/.test(file.type) || /\.(png|jpe?g)$/i.test(file.name);
const PAGE_CACHE = 8;
const BAR_BUTTON =
  "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-35";
const BAR_IDLE = "bg-secondary text-foreground hover:bg-accent";
const BAR_ACTIVE = "bg-primary text-primary-foreground";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

// Éditeur visuel : on ouvre un PDF, on modifie ses textes et ses images
// (mode « Modifier ») ou on pose du texte, un surlignage, un cadre ou une
// image sur l'aperçu d'une page, puis on exporte. Le contenu d'origine
// modifié est réellement effacé par MuPDF, puis réécrit par pdf-lib. Les
// pages sont dessinées une à une, à la demande : il n'y a pas de limite.
export function PdfEditor({ onUsed }: PdfEditorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(0);
  const [view, setView] = useState<PageView | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [tool, setTool] = useState<ActiveTool>("edit");
  const [content, setContent] = useState<PageContent | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [color, setColor] = useState(INKS[0].value);
  const [textSize, setTextSize] = useState(16);
  const [history, setHistory] = useState<History<EditorItem[]>>(() => createHistory<EditorItem[]>([]));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [planBlock, setPlanBlock] = useState<PlanBlock | null>(null);
  const premiumState = usePremium();
  const planState = useMemo(
    () => ({ enabled: premiumState.enabled, premium: premiumState.premium || premiumState.loading }),
    [premiumState.enabled, premiumState.premium, premiumState.loading],
  );
  const [announcement, setAnnouncement] = useState("");
  const [overlayWidth, setOverlayWidth] = useState(0);
  const [dropping, setDropping] = useState(false);

  const idRef = useRef(1);
  // Copie des octets du PDF : pdf.js transfère (et vide) le tampon qu'on lui donne.
  const bytesRef = useRef<Uint8Array | null>(null);
  const contentCache = useRef(new Map<number, PageContent>());
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const cache = useRef(new Map<number, PageView>());
  const loadToken = useRef(0);
  const mounted = useRef(true);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [overlayElement, setOverlayElement] = useState<HTMLDivElement | null>(null);
  const attachOverlay = useCallback((element: HTMLDivElement | null) => {
    overlayRef.current = element;
    setOverlayElement(element);
  }, []);
  const inputRef = useRef<HTMLInputElement>(null);
  // Copie synchrone du texte en cours de saisie : Échap l'annule avant que
  // la perte de focus (déclenchée par le retrait du champ) ne le valide.
  const liveDraft = useRef<Draft | null>(null);
  const [pageField, setPageField] = useState("1");
  const focusItem = useRef<number | null>(null);
  const drag = useRef<{
    id: number;
    mode: "move" | "resize";
    origin: EditorItem[];
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);
  const pageInputId = useId();

  const items = history.present;
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const pageItems = items.filter((item) => item.page === page);

  const disposeDocument = useCallback(() => {
    cache.current.forEach((entry) => URL.revokeObjectURL(entry.url));
    cache.current.clear();
    contentCache.current.clear();
    const doc = docRef.current;
    docRef.current = null;
    if (doc) void doc.destroy().catch(() => undefined);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      loadToken.current += 1;
      disposeDocument();
    };
  }, [disposeDocument]);

  const loadFile = useCallback(async (candidate: File | undefined) => {
    if (!candidate) return;
    if (!/\.pdf$/i.test(candidate.name) && candidate.type !== "application/pdf") {
      setError(`« ${candidate.name} » n'est pas un PDF. Cet éditeur ouvre uniquement les fichiers PDF.`);
      return;
    }
    setPlanBlock(null);
    const sizeError = checkFileSizes([candidate]);
    if (sizeError) {
      setError(sizeError);
      return;
    }
    // Plafond de l'offre gratuite (toujours `null` si l'offre est désactivée).
    const block = planBlockFor("editeur-pdf", [candidate], planState);
    if (block) {
      setError("");
      setPlanBlock(block);
      return;
    }
    const token = ++loadToken.current;
    setLoading(true);
    setError("");
    try {
      const { openPdf } = await import("@/lib/ux/pdf-preview");
      const buffer = await candidate.arrayBuffer();
      const bytes = new Uint8Array(buffer.slice(0));
      const doc = await openPdf(buffer);
      if (token !== loadToken.current) {
        void doc.destroy().catch(() => undefined);
        return;
      }
      disposeDocument();
      docRef.current = doc;
      bytesRef.current = bytes;
      setContent(null);
      setFile(candidate);
      setNumPages(doc.numPages);
      setPage(0);
      setView(null);
      setHistory(createHistory<EditorItem[]>([]));
      setSelectedId(null);
      liveDraft.current = null;
      setDraft(null);
      setResult(null);
    } catch {
      if (token !== loadToken.current) return;
      disposeDocument();
      setFile(null);
      setError("Ce PDF n'a pas pu être ouvert : il est protégé par un mot de passe ou endommagé. Déverrouillez-le ou réparez-le d'abord, puis réessayez.");
    } finally {
      if (token === loadToken.current) setLoading(false);
    }
  }, [disposeDocument, planState]);

  // Dessin de la page courante, à la demande, avec un petit cache.
  useEffect(() => {
    const doc = docRef.current;
    if (!file || !doc) return;
    const cached = cache.current.get(page);
    if (cached) {
      setView(cached);
      setPageLoading(false);
      return;
    }
    let cancelled = false;
    setPageLoading(true);
    (async () => {
      try {
        const [{ renderPage }, pdfPage] = await Promise.all([import("@/lib/ux/pdf-preview"), doc.getPage(page + 1)]);
        const rendered = await renderPage(pdfPage, 1.5);
        if (cancelled || docRef.current !== doc) return;
        const entry: PageView = { url: URL.createObjectURL(rendered.blob), w: rendered.width, h: rendered.height };
        cache.current.set(page, entry);
        for (const [key, value] of cache.current) {
          if (cache.current.size <= PAGE_CACHE) break;
          if (key !== page) {
            URL.revokeObjectURL(value.url);
            cache.current.delete(key);
          }
        }
        setView(entry);
      } catch {
        if (!cancelled) setError(`La page ${page + 1} n'a pas pu être affichée.`);
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [file, page]);

  // Textes et images d'origine de la page, lus par MuPDF en mode « Modifier ».
  useEffect(() => {
    const bytes = bytesRef.current;
    if (!file || !bytes || tool !== "edit") return;
    const cached = contentCache.current.get(page);
    if (cached) {
      setContent(cached);
      return;
    }
    let cancelled = false;
    setContent(null);
    setContentLoading(true);
    (async () => {
      try {
        const { readPageContent } = await import("@/lib/pdf/content-edit");
        const read = await readPageContent(bytes, page);
        if (cancelled || bytesRef.current !== bytes) return;
        contentCache.current.set(page, read);
        setContent(read);
        if (!read.lines.length && !read.images.length) {
          setAnnouncement(`Page ${page + 1} : aucun texte ni image modifiable (page numérisée ? passez-la d'abord par l'OCR).`);
        }
      } catch {
        if (!cancelled) setError(`Le contenu de la page ${page + 1} n'a pas pu être lu : il reste possible d'y ajouter des éléments.`);
      } finally {
        if (!cancelled) setContentLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [file, page, tool]);

  // Largeur affichée de la page : elle fixe la taille du texte de l'aperçu,
  // pour qu'un texte de 16 pt occupe la même place à l'écran que dans le PDF.
  useEffect(() => {
    if (!overlayElement) return;
    const measure = () => setOverlayWidth(overlayElement.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(overlayElement);
    return () => observer.disconnect();
  }, [overlayElement]);

  useEffect(() => {
    setPageField(String(page + 1));
  }, [page]);

  const openDraft = (next: Draft | null) => {
    liveDraft.current = next;
    setDraft(next);
  };

  // Après un ajout ou une action au clavier, le focus se pose sur l'élément concerné.
  useEffect(() => {
    if (focusItem.current === null) return;
    const element = overlayRef.current?.querySelector<HTMLElement>(`[data-item="${focusItem.current}"]`);
    if (element) {
      focusItem.current = null;
      element.focus();
    }
  });

  const apply = (next: EditorItem[], message?: string) => {
    setHistory((current) => commit(current, next));
    if (message) setAnnouncement(message);
  };

  const pointerPosition = (event: { clientX: number; clientY: number }) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { u: 0, v: 0 };
    return { u: (event.clientX - rect.left) / rect.width, v: (event.clientY - rect.top) / rect.height };
  };

  const addShape = (u: number, v: number, kind: "highlight" | "rect", focus: boolean) => {
    const id = idRef.current++;
    const base: EditorItem = { id, page, tool: kind, x: 0, y: 0, w: 0.25, h: kind === "highlight" ? 0.03 : 0.08, color, size: textSize };
    apply([...items, moveItemTo(base, u, v)], `${TOOL_NAMES[kind]} ajouté page ${page + 1}.`);
    setSelectedId(id);
    if (focus) focusItem.current = id;
  };

  const onOverlayClick = (event: React.MouseEvent) => {
    if (drag.current || !view) return;
    const { u, v } = pointerPosition(event);
    setSelectedId(null);
    if (tool === "edit") return;
    if (tool === "text") openDraft({ x: u, y: v, text: "" });
    else addShape(u, v, tool, false);
  };

  const addAtCenter = () => {
    if (!view || tool === "edit") return;
    if (tool === "text") openDraft({ x: 0.35, y: 0.45, text: "" });
    else addShape(0.375, 0.45, tool, true);
  };

  // Mode « Modifier » : une ligne d'origine devient un texte modifiable, à sa place et dans sa police.
  const editLine = (line: SourceLine) => {
    if (!content) return;
    const id = idRef.current++;
    const item = itemFromLine(line, page, id, content.height);
    apply([...items, item], `Ligne « ${line.text} » sélectionnée : modifiez-la, déplacez-la ou supprimez-la.`);
    setSelectedId(id);
    openDraft({ id, x: item.x, y: item.y, text: item.text ?? "", w: line.w });
  };

  const editImage = async (source: SourceImage) => {
    const bytes = bytesRef.current;
    if (!bytes) return;
    try {
      const { extractImage } = await import("@/lib/pdf/content-edit");
      const data = await extractImage(bytes, page, source.index);
      const url = URL.createObjectURL(new Blob([data as unknown as ArrayBuffer], { type: "image/png" }));
      const id = idRef.current++;
      apply([...items, itemFromImage(source, page, id, { data, url })], "Image sélectionnée : glissez-la, redimensionnez-la ou supprimez-la.");
      setSelectedId(id);
      focusItem.current = id;
    } catch {
      setError("Cette image n'a pas pu être lue : elle ne peut pas être déplacée.");
    }
  };

  const addImage = async (picked: File | undefined) => {
    if (!picked || !view) return;
    if (!isImageFile(picked)) {
      setError(`« ${picked.name} » n'est pas une image PNG ou JPEG.`);
      return;
    }
    try {
      const data = new Uint8Array(await picked.arrayBuffer());
      const url = URL.createObjectURL(new Blob([data as unknown as ArrayBuffer], { type: picked.type || "image/png" }));
      const natural = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = reject;
        image.src = url;
      });
      const w = 0.4;
      const h = Math.min(0.8, (w * view.w * natural.height) / natural.width / view.h);
      const id = idRef.current++;
      apply([...items, { id, page, tool: "image", x: 0.3, y: Math.max(0, 0.5 - h / 2), w, h, color: "#000000", size: 0, image: { data, url } }], `Image ajoutée page ${page + 1}.`);
      setSelectedId(id);
      focusItem.current = id;
      setError("");
    } catch {
      setError(`« ${picked.name} » n'a pas pu être lue comme image.`);
    }
  };

  const commitDraft = () => {
    const current = liveDraft.current;
    if (!current) return;
    const text = current.text.trim();
    openDraft(null);
    if (current.id !== undefined) {
      const id = current.id;
      if (!text) {
        removeItem(id);
        return;
      }
      apply(items.map((item) => (item.id === id ? { ...item, text } : item)), "Texte modifié.");
      focusItem.current = id;
      return;
    }
    if (!text) return;
    const id = idRef.current++;
    apply([...items, { id, page, tool: "text", x: current.x, y: current.y, text, color, size: textSize }], `Texte ajouté page ${page + 1}.`);
    setSelectedId(id);
    focusItem.current = id;
  };

  // Supprimer un élément repris du PDF efface l'original ; supprimer un effacement le rétablit.
  const removeItem = (id: number) => {
    const target = items.find((item) => item.id === id);
    const replacement = target ? removedItem(target) : null;
    apply(
      replacement ? items.map((item) => (item.id === id ? replacement : item)) : items.filter((item) => item.id !== id),
      replacement ? "Élément supprimé du PDF." : target?.tool === "erase" ? "Contenu d'origine rétabli." : "Élément supprimé.",
    );
    setSelectedId(null);
    overlayRef.current?.focus();
  };

  const doUndo = () => {
    if (history.past.length === 0) return;
    setHistory(undo);
    setAnnouncement("Dernière action annulée.");
  };
  const doRedo = () => {
    if (history.future.length === 0) return;
    setHistory(redo);
    setAnnouncement("Action rétablie.");
  };

  const changeTextSize = (delta: number) => {
    if (selected && selected.tool === "text") {
      const id = selected.id;
      const next = withTextSize(selected, selected.size + delta);
      setTextSize(next.size);
      apply(items.map((item) => (item.id === id ? next : item)), `Taille du texte : ${next.size} points.`);
    } else {
      setTextSize((size) => Math.max(MIN_TEXT_SIZE, Math.min(MAX_TEXT_SIZE, size + delta)));
    }
  };

  const pickColor = (value: string) => {
    setColor(value);
    if (selected) {
      const id = selected.id;
      apply(items.map((item) => (item.id === id ? { ...item, color: value } : item)));
    }
  };

  const startDrag = (event: React.PointerEvent, item: EditorItem, mode: "move" | "resize") => {
    if (event.button !== 0 || item.tool === "erase") return;
    event.stopPropagation();
    const { u, v } = pointerPosition(event);
    drag.current = { id: item.id, mode, origin: items, offsetX: u - item.x, offsetY: v - item.y, moved: false };
    setSelectedId(item.id);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const moveDrag = (event: React.PointerEvent) => {
    const current = drag.current;
    if (!current) return;
    // Valeurs lues tout de suite : la fonction passée à setHistory s'exécute plus tard.
    const { id, mode, offsetX, offsetY } = current;
    const { u, v } = pointerPosition(event);
    current.moved = true;
    setHistory((state) =>
      replacePresent(
        state,
        state.present.map((item) => {
          if (item.id !== id) return item;
          return mode === "move" ? moveItemTo(item, u - offsetX, v - offsetY) : resizeItemTo(item, u - item.x, v - item.y);
        }),
      ),
    );
  };

  const endDrag = () => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    if (!current.moved) return;
    const origin = current.origin;
    setHistory((state) => commit(state, state.present, origin));
  };

  const onItemKeyDown = (event: React.KeyboardEvent, item: EditorItem) => {
    if (event.target !== event.currentTarget) return;
    const step = event.shiftKey ? 0.02 : 0.005;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const delta = arrows[event.key];
    if (delta && item.tool !== "erase") {
      event.preventDefault();
      const next =
        event.altKey && item.tool !== "text"
          ? resizeItemTo(item, (item.w ?? 0) + delta[0], (item.h ?? 0) + delta[1])
          : moveItemBy(item, delta[0], delta[1]);
      apply(items.map((other) => (other.id === item.id ? next : other)));
      focusItem.current = item.id;
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removeItem(item.id);
    } else if (event.key === "Enter" && item.tool === "text") {
      event.preventDefault();
      openDraft({ id: item.id, x: item.x, y: item.y, text: item.text ?? "", w: item.source?.w });
    } else if (event.key === "Escape") {
      setSelectedId(null);
    }
  };

  const onEditorKeyDown = (event: React.KeyboardEvent) => {
    if (isTyping(event.target) || !(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "z") {
      event.preventDefault();
      if (event.shiftKey) doRedo();
      else doUndo();
    } else if (key === "y") {
      event.preventDefault();
      doRedo();
    }
  };

  const goToPage = (index: number) => {
    const next = Math.max(0, Math.min(numPages - 1, index));
    if (next === page) return;
    openDraft(null);
    setSelectedId(null);
    setPage(next);
  };

  // Éléments qui changent réellement le PDF (un original repris mais intact ne compte pas).
  const changes = items.filter((item) => !isPristine(item));

  const exportPdf = async () => {
    const original = bytesRef.current;
    if (!file || !original || changes.length === 0) return;
    setExporting(true);
    setError("");
    try {
      // 1. Effacer pour de bon le contenu d'origine remplacé, déplacé ou supprimé.
      const areas = sourcesToErase(items);
      const base = areas.length ? await (await import("@/lib/pdf/content-edit")).eraseSources(original, areas) : original;
      // 2. Écrire les éléments par-dessus.
      const { PDFDocument, degrees, rgb } = await loadPdfLib();
      const { embedTextFonts } = await import("@/lib/pdf/shared");
      const { standardFontName } = await import("@/lib/pdf/content-edit");
      const doc = await PDFDocument.load(base);
      const fonts = new Map<string, Awaited<ReturnType<typeof doc.embedFont>>>();
      let unicode: Awaited<ReturnType<typeof embedTextFonts>> | null = null;
      const fontFor = async (item: EditorItem) => {
        if (![...(item.text ?? "")].every(isWinAnsi)) {
          unicode ??= await embedTextFonts(doc);
          return item.font?.bold ? unicode.bold : unicode.regular;
        }
        const name = standardFontName(item.font);
        if (!fonts.has(name)) fonts.set(name, await doc.embedFont(name));
        return fonts.get(name)!;
      };
      const pages = doc.getPages();
      for (const item of changes) {
        const target = pages[item.page];
        if (!target) continue;
        const box = target.getCropBox();
        const angle = target.getRotation().angle;
        const ink = rgb(...hexToRgb01(item.color));
        if (item.tool === "text" && item.text) {
          const origin = toPdfTextOrigin(item, box, angle);
          target.drawText(item.text, { x: origin.x, y: origin.y, size: item.size, font: await fontFor(item), color: ink, rotate: degrees(angle) });
        } else if (item.tool === "highlight") {
          target.drawRectangle({ ...toPdfRect(item, box, angle), color: ink, opacity: 0.4 });
        } else if (item.tool === "rect") {
          target.drawRectangle({ ...toPdfRect(item, box, angle), borderColor: ink, borderWidth: 2 });
        } else if (item.tool === "image" && item.image) {
          const data = item.image.data;
          const embedded = data[0] === 0x89 ? await doc.embedPng(data) : await doc.embedJpg(data);
          // Même convention que le texte : coin bas-gauche affiché, puis rotation de la page.
          const shown = displayedSize(box, angle);
          const corner = toPdfPoint(item.x, item.y + (item.h ?? 0), box, angle);
          target.drawImage(embedded, {
            x: corner.x, y: corner.y, width: (item.w ?? 0) * shown.width, height: (item.h ?? 0) * shown.height, rotate: degrees(angle),
          });
        }
      }
      const bytes = await doc.save();
      if (!mounted.current) return;
      setResult(new Blob([bytes as unknown as ArrayBuffer], { type: "application/pdf" }));
      onUsed?.();
    } catch (reason) {
      if (!mounted.current) return;
      const encrypted = reason instanceof Error && /encrypt/i.test(reason.message);
      setError(
        encrypted
          ? "Ce PDF est protégé : il ne peut pas être modifié tel quel. Déverrouillez-le d'abord avec l'outil « Déverrouiller PDF »."
          : "L'export a échoué : le PDF n'a pas pu être réécrit. Vos modifications sont conservées, vous pouvez réessayer.",
      );
    } finally {
      if (mounted.current) setExporting(false);
    }
  };

  const errorBox = planBlock ? (
    <UpgradeNotice block={planBlock} emphasized />
  ) : error && (
    <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>
  );

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".pdf,application/pdf"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => {
        void loadFile(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  if (result && file) {
    return (
      <div className="fade-up space-y-5 rounded-2xl border border-emerald/30 bg-card p-6 text-center sm:p-8">
        <div role="status">
          <h2 className="text-xl">PDF modifié</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {changes.length} modification{changes.length > 1 ? "s" : ""} · {formatFileSize(result.size)}
          </p>
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => downloadBlob(result, `${file.name.replace(/\.pdf$/i, "") || "document"}_modifié.pdf`)}
            className="btn btn-md btn-primary"
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Télécharger
          </button>
          <button type="button" onClick={() => setResult(null)} className="btn btn-md btn-outline">
            Continuer l'édition
          </button>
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
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setDropping(true); }}
          onDragLeave={() => setDropping(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDropping(false);
            void loadFile(event.dataTransfer.files?.[0]);
          }}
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
            {loading ? "Ouverture du PDF…" : "Déposez un PDF à modifier, ou cliquez pour le choisir"}
          </span>
          {!loading && <span className="text-sm text-muted-foreground">PDF uniquement · le fichier reste dans votre navigateur</span>}
        </button>
        {fileInput}
        {errorBox}
      </div>
    );
  }

  const scale = view && overlayWidth > 0 ? overlayWidth / view.w : 1;
  const shown = view ?? { w: 595, h: 842, url: "" };

  return (
    // onKeyDown ici : raccourcis Ctrl+Z / Ctrl+Y valables dans toute la zone d'édition.
    <div className="space-y-4" onKeyDown={onEditorKeyDown}>
      {fileInput}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,.png,.jpg,.jpeg"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          void addImage(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      <div role="toolbar" aria-label="Outils d'édition" className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2">
        {TOOLS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)} className={`${BAR_BUTTON} ${tool === id ? BAR_ACTIVE : BAR_IDLE}`}>
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </button>
        ))}
        <button type="button" onClick={() => imageInputRef.current?.click()} disabled={!view} className={`${BAR_BUTTON} ${BAR_IDLE}`}>
          <ImagePlus className="h-4 w-4" aria-hidden="true" /> Image
        </button>
        <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <div role="group" aria-label="Couleur" className="flex items-center">
          {INKS.map((ink) => (
            <button
              key={ink.value}
              type="button"
              onClick={() => pickColor(ink.value)}
              aria-label={ink.label}
              aria-pressed={color === ink.value}
              title={ink.label}
              className="flex h-11 w-9 items-center justify-center rounded-full"
            >
              <span
                className={`h-6 w-6 rounded-full border-2 ${color === ink.value ? "border-foreground ring-2 ring-background ring-offset-1 ring-offset-foreground" : "border-border"}`}
                style={{ background: ink.value }}
              />
            </button>
          ))}
        </div>
        <div role="group" aria-label="Taille du texte" className="flex items-center gap-1">
          <button type="button" onClick={() => changeTextSize(-2)} aria-label="Réduire la taille du texte" className={`${BAR_BUTTON} ${BAR_IDLE}`}>
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="min-w-12 text-center text-sm font-semibold tabular-nums text-foreground">
            {selected?.tool === "text" ? selected.size : textSize} pt
          </span>
          <button type="button" onClick={() => changeTextSize(2)} aria-label="Augmenter la taille du texte" className={`${BAR_BUTTON} ${BAR_IDLE}`}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={doUndo} disabled={history.past.length === 0} aria-keyshortcuts="Control+Z Meta+Z" className={`${BAR_BUTTON} ${BAR_IDLE}`}>
          <Undo2 className="h-4 w-4" aria-hidden="true" /> Annuler
        </button>
        <button type="button" onClick={doRedo} disabled={history.future.length === 0} aria-keyshortcuts="Control+Y Meta+Shift+Z" className={`${BAR_BUTTON} ${BAR_IDLE}`}>
          <Redo2 className="h-4 w-4" aria-hidden="true" /> Rétablir
        </button>
        <button type="button" onClick={addAtCenter} disabled={!view || tool === "edit"} className={`${BAR_BUTTON} ${BAR_IDLE}`}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter au centre
        </button>
        <button
          type="button"
          onClick={() => selected && removeItem(selected.id)}
          disabled={!selected}
          aria-keyshortcuts="Delete"
          className={`${BAR_BUTTON} ${BAR_IDLE} hover:text-destructive`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Supprimer
        </button>
        <span className="flex-1" />
        <button type="button" onClick={() => inputRef.current?.click()} className={`${BAR_BUTTON} ${BAR_IDLE}`}>
          <FolderOpen className="h-4 w-4" aria-hidden="true" /> Autre PDF
        </button>
        <button type="button" onClick={exportPdf} disabled={exporting || changes.length === 0} className="btn btn-primary h-11 px-5 text-sm">
          {exporting ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          Exporter
        </button>
      </div>

      <details className="rounded-xl bg-secondary px-4 py-2 text-sm text-muted-foreground">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-foreground">Mode d'emploi et raccourcis clavier</summary>
        <ul className="list-disc space-y-1 pb-3 pl-5">
          <li>« Modifier » : cliquez sur une ligne de texte du PDF pour la corriger (Entrée pour valider), ou sur une image pour la déplacer, la redimensionner ou la supprimer. L'original est réellement effacé du fichier à l'export.</li>
          <li>Le texte modifié reprend la taille, la couleur et le style (gras, italique, avec ou sans empattement) de l'original, dans la police standard la plus proche.</li>
          <li>Ajouter : choisissez Texte, Surligner ou Cadre puis cliquez sur la page (au clavier : « Ajouter au centre ») ; « Image » insère un PNG ou un JPEG.</li>
          <li>Déplacer : glissez l'élément, ou sélectionnez-le (Tab) et utilisez les flèches. Maj + flèche = pas plus grand.</li>
          <li>Redimensionner un surlignage ou un cadre : glissez sa poignée, ou Alt + flèches.</li>
          <li>Modifier un texte : double-clic ou Entrée. Supprimer : touche Suppr. Annuler : Ctrl/⌘ + Z. Rétablir : Ctrl + Y ou ⌘ + Maj + Z.</li>
          <li>Une page numérisée (une simple image) n'a pas de texte modifiable : passez-la d'abord par l'outil OCR.</li>
        </ul>
      </details>

      {errorBox}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      {/* Aperçu de page avec calque d'édition. Fond blanc : c'est une feuille de papier, dans les deux thèmes. */}
      <div className="relative mx-auto max-w-2xl rounded shadow-e3">
        <div
          ref={attachOverlay}
          tabIndex={-1}
          onClick={onOverlayClick}
          aria-label={`Page ${page + 1} sur ${numPages} : ${tool === "edit" ? "cliquez sur un texte ou une image pour le modifier" : "cliquez pour poser un élément"}`}
          role="group"
          className={`relative select-none overflow-hidden rounded bg-white outline-none ${tool === "edit" ? "cursor-default" : "cursor-crosshair"}`}
          style={{ aspectRatio: `${shown.w} / ${shown.h}` }}
        >
          {view && (
            <img src={view.url} alt={`Aperçu de la page ${page + 1}`} className="pointer-events-none h-full w-full object-contain" draggable={false} />
          )}
          {pageLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70" role="status">
              <Loader2 className="h-8 w-8 animate-spin text-slate-600 motion-reduce:animate-none" aria-hidden="true" />
              <span className="sr-only">Affichage de la page {page + 1}…</span>
            </div>
          )}

          {pageLoading || !contentLoading || tool !== "edit" ? null : (
            <p role="status" className="absolute left-2 top-2 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
              Lecture des textes et images…
            </p>
          )}

          {/* L'original remplacé disparaît de l'aperçu (il sera effacé du fichier). */}
          {pageItems.filter((item) => item.source && !isPristine(item)).map((item) => (
            <span
              key={`masque-${item.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute bg-white"
              style={{
                left: `${item.source!.x * 100 - 0.2}%`, top: `${item.source!.y * 100 - 0.2}%`,
                width: `${item.source!.w * 100 + 0.4}%`, height: `${item.source!.h * 100 + 0.4}%`,
              }}
            />
          ))}

          {tool === "edit" && content && !pageLoading && (() => {
            const used = new Set(pageItems.filter((item) => item.source).map((item) => `${item.source!.kind}-${item.source!.index}`));
            return (
              <>
                {content.images.filter((image) => !used.has(`image-${image.index}`)).map((image) => (
                  <button
                    key={`image-${image.index}`}
                    type="button"
                    data-original="image"
                    onClick={(event) => { event.stopPropagation(); void editImage(image); }}
                    aria-label={`Image ${image.index + 1} du PDF : sélectionner pour la déplacer, la redimensionner ou la supprimer`}
                    className="absolute rounded-sm outline-none hover:outline hover:outline-2 hover:outline-dashed hover:outline-sky-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"
                    style={{ left: `${image.x * 100}%`, top: `${image.y * 100}%`, width: `${image.w * 100}%`, height: `${image.h * 100}%` }}
                  />
                ))}
                {content.lines.filter((line) => !used.has(`text-${line.index}`)).map((line) => (
                  <button
                    key={`ligne-${line.index}`}
                    type="button"
                    data-original="text"
                    onClick={(event) => { event.stopPropagation(); editLine(line); }}
                    aria-label={`Texte « ${line.text} » : modifier`}
                    className="absolute cursor-text rounded-sm outline-none hover:bg-sky-500/10 hover:outline hover:outline-1 hover:outline-dashed hover:outline-sky-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"
                    style={{ left: `${line.x * 100}%`, top: `${line.y * 100}%`, width: `${line.w * 100}%`, height: `${line.h * 100}%` }}
                  />
                ))}
              </>
            );
          })()}

          {pageItems.map((item) => {
            const isSelected = item.id === selectedId;
            const pristine = isPristine(item);
            if (item.tool === "erase") {
              if (tool !== "edit") return null;
              return (
                <div
                  key={item.id}
                  data-item={item.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label="Contenu d'origine supprimé. Suppr pour le rétablir."
                  onClick={(event) => { event.stopPropagation(); setSelectedId(item.id); }}
                  onFocus={() => setSelectedId(item.id)}
                  onKeyDown={(event) => onItemKeyDown(event, item)}
                  className={`absolute rounded-sm border border-dashed border-red-500/70 outline-none ${isSelected ? "ring-2 ring-sky-600" : "focus-visible:ring-2 focus-visible:ring-sky-600"}`}
                  style={{ left: `${item.x * 100}%`, top: `${item.y * 100}%`, width: `${(item.w ?? 0) * 100}%`, height: `${(item.h ?? 0) * 100}%` }}
                />
              );
            }
            const isText = item.tool === "text";
            if (draft?.id === item.id) return null;
            return (
              <div
                key={item.id}
                data-item={item.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${TOOL_NAMES[item.tool]}${isText ? ` « ${item.text} »` : ""}${pristine ? " (d'origine)" : ""}. Flèches pour déplacer, Suppr pour supprimer${isText ? ", Entrée pour modifier" : ", Alt et flèches pour redimensionner"}.`}
                onPointerDown={(event) => startDrag(event, item, "move")}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  if (isText) openDraft({ id: item.id, x: item.x, y: item.y, text: item.text ?? "", w: item.source?.w });
                }}
                onFocus={() => setSelectedId(item.id)}
                onKeyDown={(event) => onItemKeyDown(event, item)}
                className={`absolute cursor-move touch-none outline-none ${isSelected ? "ring-2 ring-sky-600 ring-offset-1 ring-offset-white" : "focus-visible:ring-2 focus-visible:ring-sky-600"}`}
                style={{
                  left: `${item.x * 100}%`,
                  top: `${item.y * 100}%`,
                  width: isText ? "auto" : `${(item.w ?? 0) * 100}%`,
                  height: isText ? "auto" : `${(item.h ?? 0) * 100}%`,
                }}
              >
                {isText && (
                  <span
                    className="block whitespace-nowrap"
                    style={{
                      // Original intact : seul l'aperçu de la page s'affiche, le texte sert de poignée.
                      color: pristine ? "transparent" : item.color,
                      fontSize: item.size * scale,
                      lineHeight: 1,
                      fontFamily: cssFontFamily(item.font),
                      fontWeight: item.font?.bold ? 700 : 400,
                      fontStyle: item.font?.italic ? "italic" : "normal",
                    }}
                  >
                    {item.text}
                  </span>
                )}
                {item.tool === "highlight" && <span className="block h-full w-full" style={{ background: item.color, opacity: 0.4 }} />}
                {item.tool === "rect" && <span className="block h-full w-full" style={{ border: `2px solid ${item.color}` }} />}
                {item.tool === "image" && item.image && (
                  <img src={item.image.url} alt="" draggable={false} className={`pointer-events-none block h-full w-full ${pristine ? "opacity-0" : ""}`} />
                )}
                {!isText && isSelected && (
                  <span
                    aria-hidden="true"
                    onPointerDown={(event) => startDrag(event, item, "resize")}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -bottom-4 -right-4 flex h-8 w-8 cursor-nwse-resize touch-none items-center justify-center"
                  >
                    <span className="h-3 w-3 rounded-full border-2 border-white bg-sky-600" />
                  </span>
                )}
              </div>
            );
          })}

          {draft && (
            <form
              onSubmit={(event) => { event.preventDefault(); commitDraft(); }}
              onClick={(event) => event.stopPropagation()}
              className="absolute z-10"
              style={{ left: `min(${draft.x * 100}%, calc(100% - 13.5rem))`, top: `min(${draft.y * 100}%, calc(100% - 3rem))`, width: draft.w ? `max(13rem, ${draft.w * 100}%)` : undefined, maxWidth: `calc(100% - min(${draft.x * 100}%, calc(100% - 13.5rem)))` }}
            >
              <label className="sr-only" htmlFor={`${pageInputId}-texte`}>Texte à écrire sur la page (Entrée pour valider, Échap pour annuler)</label>
              <input
                id={`${pageInputId}-texte`}
                autoFocus
                value={draft.text}
                onChange={(event) => openDraft({ ...draft, text: event.target.value })}
                onBlur={commitDraft}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    const id = draft.id;
                    openDraft(null);
                    if (id !== undefined) focusItem.current = id;
                    else overlayRef.current?.focus();
                  }
                }}
                maxLength={500}
                autoComplete="off"
                placeholder="Votre texte, puis Entrée"
                className={`h-11 rounded-lg border-2 border-sky-600 bg-white px-2 text-base text-slate-900 shadow-e3 outline-none placeholder:text-slate-500 ${draft.w ? "w-full" : "w-52"}`}
              />
            </form>
          )}
        </div>
      </div>

      {numPages > 1 && (
        <nav aria-label="Pages du document" className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => goToPage(page - 1)} disabled={page === 0} aria-label="Page précédente" className={`${BAR_BUTTON} ${BAR_IDLE}`}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <label htmlFor={pageInputId} className="text-sm font-semibold text-muted-foreground">Page</label>
          <input
            id={pageInputId}
            type="number"
            inputMode="numeric"
            min={1}
            max={numPages}
            value={pageField}
            onChange={(event) => {
              setPageField(event.target.value);
              const wanted = Number(event.target.value);
              if (event.target.value && Number.isInteger(wanted) && wanted >= 1 && wanted <= numPages) goToPage(wanted - 1);
            }}
            onBlur={() => setPageField(String(page + 1))}
            className="h-11 w-20 rounded-lg border border-border-strong bg-background px-2 text-center text-sm text-foreground"
          />
          <span className="text-sm font-semibold text-muted-foreground">sur {numPages}</span>
          <button type="button" onClick={() => goToPage(page + 1)} disabled={page === numPages - 1} aria-label="Page suivante" className={`${BAR_BUTTON} ${BAR_IDLE}`}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      )}

      <p className="text-center text-xs text-muted-foreground">
        {file.name} · {changes.length} modification{changes.length > 1 ? "s" : ""}
      </p>
    </div>
  );
}
