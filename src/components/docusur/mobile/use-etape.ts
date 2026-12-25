import { useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

/**
 * Étape d'un écran (feuille ouverte, page en cours de réglage…), gardée dans
 * l'adresse : la touche Retour d'Android la referme au lieu de quitter l'écran.
 */
export function useEtape(cle = "etape") {
  const [parametres] = useSearchParams();
  const navigate = useNavigate();
  const etape = parametres.get(cle);

  const ouvrir = useCallback((valeur: string, remplacer = false) => {
    const suite = new URLSearchParams(window.location.search);
    suite.set(cle, valeur);
    navigate({ search: `?${suite}` }, { replace: remplacer });
  }, [cle, navigate]);
  const fermer = useCallback(() => navigate(-1), [navigate]);

  return { etape, ouvrir, fermer };
}
