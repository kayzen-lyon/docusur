/* Mur de captures en perspective, coupé net en biais. Décoratif (aria-hidden).
   Monté au repos du navigateur, avec des vignettes de 480 px : le titre de la
   page reste l'élément le plus lourd du premier affichage. Le mouvement est en
   CSS pur et s'arrête sous « réduire les animations ». */
import { useEffect, useState } from "react";
import { WALL } from "./captures";
import "./immersive.css";

const COLUMNS = 5;

export function HeroWall() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const id = idle(() => setReady(true));
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
  }, []);

  const size = Math.ceil(WALL.length / COLUMNS);
  const columns = Array.from({ length: COLUMNS }, (_, i) => WALL.slice(i * size, i * size + size));

  return (
    <div className="ap-hero-wall" aria-hidden="true">
      {ready && (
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
