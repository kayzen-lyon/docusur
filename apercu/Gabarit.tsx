/* Gabarit de l'aperçu : le vrai menu et la vraie recherche du site, le
   contenu, puis le pied de page proposé. */
import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { Header } from "@/components/docusur/Header";
import { CommandPalette } from "@/components/docusur/CommandPalette";
import { PiedDePage } from "./PiedDePage";

/** Toute autre adresse que l'aperçu appartient au vrai site : on la recharge. */
export function VersLeSite() {
  useEffect(() => {
    window.location.replace(window.location.href);
  }, []);
  return null;
}

export function Gabarit() {
  return (
    <div className="dv-apercu min-h-screen bg-background text-foreground">
      <CommandPalette />
      <Header />
      <main id="contenu" tabIndex={-1} className="outline-none focus:outline-none focus-visible:shadow-none">
        <Outlet />
      </main>
      <PiedDePage />
    </div>
  );
}
