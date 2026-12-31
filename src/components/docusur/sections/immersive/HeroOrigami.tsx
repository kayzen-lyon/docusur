/* Emplacement de l'illustration animée du héros. Sa hauteur est réservée
   (immersive.css) et la scène n'est chargée qu'au repos du navigateur : le
   texte reste le contenu principal du premier affichage, et le script de
   démarrage n'est pas alourdi. */
import { useEffect, useState, type ComponentType } from "react";
import "./immersive.css";

export function HeroOrigami() {
  const [Scene, setScene] = useState<ComponentType | null>(null);

  useEffect(() => {
    let cancelled = false;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const id = idle(() => {
      // Hors ligne ou chunk indisponible : l'emplacement reste vide.
      import("./OrigamiScene").then(
        (module) => {
          if (!cancelled) setScene(() => module.OrigamiScene);
        },
        () => undefined,
      );
    });
    return () => {
      cancelled = true;
      (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
    };
  }, []);

  return <div className="ap-hero-scene">{Scene && <Scene />}</div>;
}
