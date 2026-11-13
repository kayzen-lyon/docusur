import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { purgeExpired } from "./lib/session-history";

// L'historique récent est annoncé comme conservé une heure : la purge doit
// donc réellement avoir lieu, et pas seulement un filtrage à l'affichage.
// Un navigateur sans IndexedDB (navigation privée stricte) ne doit pas
// empêcher l'application de démarrer.
purgeExpired().catch(() => undefined);

createRoot(document.getElementById("root")!).render(<App />);
