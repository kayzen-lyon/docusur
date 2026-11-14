/**
 * Emblème DocuSûr (bouclier), servi en AVIF avec repli WebP et une source
 * deux fois plus dense pour les écrans Retina. Fichiers générés par
 * scripts/gen-brand.mjs dans public/brand/.
 */
const AVAILABLE = [48, 64, 96, 144, 192] as const;

function pick(target: number): number {
  return AVAILABLE.find((size) => size >= target) ?? AVAILABLE[AVAILABLE.length - 1];
}

export function BrandEmblem({ size = 32, priority = false, className = "" }: { size?: number; priority?: boolean; className?: string }) {
  const x1 = pick(size);
  const x2 = pick(size * 2);
  const srcSet = (format: "avif" | "webp") => `/brand/embleme-${x1}.${format} 1x, /brand/embleme-${x2}.${format} 2x`;
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet("avif")} />
      <img
        src={`/brand/embleme-${x2}.webp`}
        srcSet={srcSet("webp")}
        alt=""
        width={size}
        height={size}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        className={`svg-depth ${className}`}
      />
    </picture>
  );
}
