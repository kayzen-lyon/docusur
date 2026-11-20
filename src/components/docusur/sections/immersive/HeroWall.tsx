/* Mur de captures en perspective, coupé net en biais. Décoratif (aria-hidden).
   Monté au repos du navigateur, avec des vignettes de 480 px dont la liste est
   chargée à ce moment-là : le titre de la page reste l'élément le plus lourd
   du premier affichage. Le mouvement est en CSS pur et s'arrête sous
   « réduire les animations ». */
import { useEffect, useState } from "react";
import "./immersive.css";

const COLUMNS = 5;

export function HeroWall() {
  const [images, setImages] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const id = idle(() => {
      // Hors ligne ou chunk indisponible : le mur reste un aplat navy.
      import("./wall-images").then(
        (module) => {
          if (!cancelled) setImages(module.WALL);
        },
        () => undefined,
      );
    });
    return () => {
      cancelled = true;
      (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
    };
  }, []);

  const size = Math.ceil(images.length / COLUMNS);
  const columns = Array.from({ length: COLUMNS }, (_, i) => images.slice(i * size, i * size + size));

  return (
    <div className="ap-hero-wall" aria-hidden="true">
      {images.length > 0 && (
        <div className="ap-hero-wall-inner">
          <div className="m3d-stage">
            <div className="m3d-grid" style={{ gridTemplateColumns: `repeat(${COLUMNS}, 1fr)` }}>
              {columns.map((column, i) => (
                <div key={i} className="m3d-col">
                  {column.map((src) => (
                    <img key={src} src={src} alt="" width={480} height={270} decoding="async" />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
