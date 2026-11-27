import { useEffect, useId, useState } from "react";
import { ChevronsLeftRight } from "lucide-react";

/** Formats qu'un navigateur affiche sans conversion. */
const DISPLAYABLE = /^image\/(jpeg|png|webp|gif|bmp|avif)$/;

export function isComparableImage(blob: Blob | undefined): blob is Blob {
  return !!blob && DISPLAYABLE.test(blob.type);
}

interface Loaded {
  before: string;
  after: string;
  width: number;
  height: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image illisible"));
    image.src = url;
  });
}

/**
 * Avant / après d'une image, avec un curseur (inspiré de l'« Image Comparison
 * Slider » de Wensity UI). Ne s'affiche que si les deux images ont les mêmes
 * dimensions : une image tournée ou redimensionnée ne se compare pas ainsi.
 * Le curseur est un vrai champ `range`, utilisable au clavier.
 */
export function ImageCompare({ before, after }: { before: Blob; after: Blob }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [position, setPosition] = useState(50);
  const labelId = useId();

  useEffect(() => {
    const beforeUrl = URL.createObjectURL(before);
    const afterUrl = URL.createObjectURL(after);
    let alive = true;
    Promise.all([loadImage(beforeUrl), loadImage(afterUrl)])
      .then(([a, b]) => {
        if (!alive) return;
        const same = Math.abs(a.naturalWidth - b.naturalWidth) <= 1 && Math.abs(a.naturalHeight - b.naturalHeight) <= 1;
        if (same) setLoaded({ before: beforeUrl, after: afterUrl, width: b.naturalWidth, height: b.naturalHeight });
      })
      .catch(() => {
        /* Image illisible : pas de comparaison, le résultat reste téléchargeable. */
      });
    return () => {
      alive = false;
      URL.revokeObjectURL(beforeUrl);
      URL.revokeObjectURL(afterUrl);
    };
  }, [before, after]);

  if (!loaded) return null;

  return (
    <figure className="space-y-3">
      <div
        className="relative mx-auto max-h-[420px] overflow-hidden rounded-xl border border-border bg-secondary"
        style={{ aspectRatio: `${loaded.width} / ${loaded.height}`, maxWidth: `min(100%, ${(420 * loaded.width) / loaded.height}px)` }}
      >
        <img src={loaded.after} alt="Image après traitement" className="absolute inset-0 h-full w-full object-contain" />
        <img
          src={loaded.before}
          alt="Image d'origine"
          className="absolute inset-0 h-full w-full object-contain"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-card shadow-e2"
          style={{ left: `${position}%` }}
        >
          <span className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-navy shadow-e3">
            <ChevronsLeftRight className="h-4 w-4" />
          </span>
        </span>
        <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-navy-deep/80 px-2.5 py-1 font-display text-[11px] font-bold text-white">
          Avant
        </span>
        <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-primary px-2.5 py-1 font-display text-[11px] font-bold text-primary-foreground">
          Après
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          aria-labelledby={labelId}
          aria-valuetext={`${position} % de l'image d'origine visible`}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
      <figcaption id={labelId} className="text-center text-xs text-muted-foreground">
        Faites glisser (ou utilisez les flèches du clavier) pour comparer l'original et le résultat.
      </figcaption>
    </figure>
  );
}
