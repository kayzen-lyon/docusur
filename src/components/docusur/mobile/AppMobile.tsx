import { lazy, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { useThemeMode } from "@/components/docusur/ThemeToggle";
import { ScrollToTop } from "@/components/docusur/ScrollToTop";
import Accueil from "./Accueil";
import { AvisEnregistrement } from "./AvisEnregistrement";
import { BarreHaut } from "./BarreHaut";
import { Navigation } from "./Navigation";
import "./mobile.css";

const Outils = lazy(() => import("./Outils"));
const Documents = lazy(() => import("./Documents"));
const Reglages = lazy(() => import("./Reglages"));
const Scanner = lazy(() => import("./scanner/Scanner"));
const ToolPage = lazy(() => import("@/pages/ToolPage"));
const AutomationsPage = lazy(() => import("@/pages/AutomationsPage"));
const SecurityPage = lazy(() => import("@/pages/SecurityPage"));
const CgvPage = lazy(() => import("@/pages/CgvPage"));
const MentionsLegalesPage = lazy(() => import("@/pages/MentionsLegalesPage"));
const PolitiqueConfidentialitePage = lazy(() => import("@/pages/PolitiqueConfidentialitePage"));
const LicencesPage = lazy(() => import("@/pages/LicencesPage"));

const PRINCIPAUX = new Set(["/", "/outils", "/documents", "/reglages"]);

const Fenetre = registerPlugin<{ fond(options: { couleur: string }): Promise<void> }>("Fenetre");

/** Couleur du thème en hexadécimal, telle qu'Android l'attend. */
function couleurDuFond(): string {
  const [r, v, b] = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? ["255", "255", "255"]).map(Number);
  return `#${[r, v, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function Cadre() {
  const { pathname, search } = useLocation();
  const sombre = useThemeMode() === "dark";
  const scanner = pathname === "/scanner";
  // Seule la vue de l'appareil photo est sombre ; la suite du scanner suit le thème.
  const camera = scanner && ["camera", null].includes(new URLSearchParams(search).get("etape"));
  const principal = PRINCIPAUX.has(pathname);

  // Heure et batterie : claires sur fond sombre, sombres sur fond clair.
  useEffect(() => {
    void SystemBars.setStyle({ style: sombre || camera ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);
    // Sous Android ancien, la page s'arrête aux barres du système : la fenêtre prend sa couleur.
    void Fenetre.fond({ couleur: camera ? "#0b1420" : couleurDuFond() }).catch(() => undefined);
  }, [sombre, camera]);

  return (
    <div className="cadre" data-navigation={scanner ? "aucune" : principal ? "complete" : "tablette"}>
      <ScrollToTop />
      {!scanner && <Navigation />}
      <main id="contenu" tabIndex={-1} className="outline-none focus:outline-none focus-visible:shadow-none">
        <Suspense fallback={null}><Outlet /></Suspense>
      </main>
      <AvisEnregistrement />
    </div>
  );
}

/** Pages du site reprises telles quelles, sous la barre de l'application. */
const Texte = ({ titre }: { titre: string }) => (
  <div className="page-site">
    <BarreHaut titre={titre} retour />
    <Outlet />
  </div>
);

export default function AppMobile() {
  return (
    <Routes>
      <Route element={<Cadre />}>
        <Route index element={<Accueil />} />
        <Route path="outils" element={<Outils />} />
        <Route path="outils/scanner-camera" element={<Navigate to="/scanner" replace />} />
        <Route path="outils/:id" element={<ToolPage />} />
        <Route path="scanner" element={<Scanner />} />
        <Route path="documents" element={<Documents />} />
        <Route path="reglages" element={<Reglages />} />
        <Route element={<Texte titre="Automatisations" />}><Route path="automatisations" element={<AutomationsPage />} /></Route>
        <Route element={<Texte titre="Sécurité" />}><Route path="securite" element={<SecurityPage />} /></Route>
        <Route element={<Texte titre="Conditions de vente" />}><Route path="cgv" element={<CgvPage />} /></Route>
        <Route element={<Texte titre="Mentions légales" />}><Route path="mentions-legales" element={<MentionsLegalesPage />} /></Route>
        <Route element={<Texte titre="Confidentialité" />}><Route path="politique-de-confidentialite" element={<PolitiqueConfidentialitePage />} /></Route>
        <Route element={<Texte titre="Licences" />}><Route path="licences" element={<LicencesPage />} /></Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
