import { useState, type ImgHTMLAttributes } from "react";

type SmartImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "onLoad" | "onError"> & {
  /** Dimensions intrinsèques : obligatoires pour réserver la place (aucun décalage de mise en page). */
  width: number;
  height: number;
  alt: string;
  /** Chargement prioritaire (image visible dès l'arrivée sur la page). */
  priority?: boolean;
};

/**
 * Image chargée à la demande, avec apparition « blur-up » : l'image arrive
 * floutée et légèrement agrandie, puis se précise. Le style vit dans
 * src/styles/polish.css (classe `img-reveal`) et respecte « réduire les
 * animations ». Une image en échec reste visible (texte alternatif).
 */
export function SmartImage({ priority = false, className = "", loading, decoding, ...props }: SmartImageProps) {
  const [state, setState] = useState<"loading" | "loaded" | "error">("loading");
  return (
    <img
      {...props}
      loading={loading ?? (priority ? "eager" : "lazy")}
      decoding={decoding ?? "async"}
      fetchPriority={priority ? "high" : "auto"}
      data-state={state}
      onLoad={() => setState("loaded")}
      onError={() => setState("error")}
      className={`img-reveal ${className}`}
    />
  );
}
