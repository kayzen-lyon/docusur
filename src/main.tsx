import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./styles/polish.css";
import "./styles/chrome.css";
import { isDesktopApp, isNativeApp } from "./lib/native";
import { purgeExpired } from "./lib/session-history";

// L'historique récent est annoncé comme conservé une heure : la purge doit
// donc réellement avoir lieu, et pas seulement un filtrage à l'affichage.
// Un navigateur sans IndexedDB (navigation privée stricte) ne doit pas
// empêcher l'application de démarrer.
purgeExpired().catch(() => undefined);

// Filet de sécurité : une promesse rejetée hors de React (moteur wasm, canvas,
// worker) est journalisée au lieu de disparaître en silence. L'interface
// affiche déjà ses propres messages d'erreur pour chaque traitement.
window.addEventListener("unhandledrejection", (event) => {
  console.error("Promesse rejetée non interceptée :", event.reason);
});

if (isDesktopApp()) document.documentElement.classList.add("bureau");
if (isNativeApp()) document.documentElement.classList.add("mobile");

createRoot(document.getElementById("root")!).render(<App />);
