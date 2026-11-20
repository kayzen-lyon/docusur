/* Mur de captures en perspective, coupé net en biais. Décoratif (aria-hidden).
   La liste des vignettes (480 px) est chargée au repos du navigateur, et le
   mur n'apparaît, en fondu, qu'une fois toutes ses vignettes décodées : pas
   d'images qui arrivent une à une, et le texte du héros reste le contenu
   principal du premier affichage. Le mouvement est en CSS pur et s'arrête
   sous « réduire les animations ». */
import { useEffect, useRef, useState } from "react";
import "./immersive.css";

const COLUMNS = 5;

export function HeroWall() {
  const [images, setImages] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    let cancelled = false;
    let frame = 0;
    const pending = Array.from(grid.querySelectorAll("img"), (img) => img.decode().catch(() => undefined));
    void Promise.all(pending).then(() => {
      // Deux images d'animation : les vignettes sont peintes, encore invisibles.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (!cancelled) setShown(true);
        });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [images]);

  const size = Math.ceil(images.length / COLUMNS);
  const columns = Array.from({ length: COLUMNS }, (_, i) => images.slice(i * size, i * size + size));

  return (
    <div className="ap-hero-wall" aria-hidden="true">
      {images.length > 0 && (
        <div className={shown ? "ap-hero-wall-inner is-shown" : "ap-hero-wall-inner"}>
          <div className="m3d-stage">
            <div ref={gridRef} className="m3d-grid" style={{ gridTemplateColumns: `repeat(${COLUMNS}, 1fr)` }}>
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
