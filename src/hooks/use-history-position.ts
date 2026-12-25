import { useEffect, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Position dans l'historique, tenue par React Router dans `history.state.idx`. */
export function useHistoryPosition() {
  const location = useLocation();
  const type = useNavigationType();
  const [position, setPosition] = useState({ index: 0, last: 0 });
  useEffect(() => {
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    // Une nouvelle page efface ce qui suivait ; un retour, non.
    setPosition((before) => ({ index, last: type === "PUSH" ? index : Math.max(before.last, index) }));
  }, [location, type]);
  return { canGoBack: position.index > 0, canGoForward: position.index < position.last };
}
