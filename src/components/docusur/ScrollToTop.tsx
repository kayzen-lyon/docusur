import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * À chaque changement de page : retour en haut, et focus déplacé sur le
 * contenu principal. Sans cela, un lecteur d'écran ou un utilisateur au
 * clavier reste sur le lien cliqué, sans savoir que la page a changé.
 * Le premier affichage est laissé tel quel.
 */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const firstRender = useRef(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.getElementById("contenu")?.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}
