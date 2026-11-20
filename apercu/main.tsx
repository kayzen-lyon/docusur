/* Aperçu isolé de l'accueil « immersif ». Rien ici n'est importé par le site :
   ce dossier réutilise le vrai menu, les vraies sections et les vraies
   données, et n'ajoute que les mises en scène à valider. */
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/index.css";
import "@/styles/polish.css";
import "./apercu.css";
import { Accueil } from "./Accueil";
import { Gabarit, VersLeSite } from "./Gabarit";

createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <TooltipProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/apercu" element={<Gabarit />}>
            <Route index element={<Accueil />} />
          </Route>
          <Route path="*" element={<VersLeSite />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </MotionConfig>,
);
