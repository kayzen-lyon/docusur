import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/docusur/ErrorBoundary";
import { Layout } from "@/components/docusur/Layout";
import { FAMILIES } from "@/lib/seo/families";
import { isDesktopApp, isNativeApp } from "@/lib/native";
import Index from "./pages/Index";

// L'accueil est chargé d'emblée ; les autres pages le sont à la demande,
// pour que la première visite ne télécharge pas tout le site.
const ToolsPage = lazy(() => import("./pages/ToolsPage"));
const ToolPage = lazy(() => import("./pages/ToolPage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const CgvPage = lazy(() => import("./pages/CgvPage"));
const MentionsLegalesPage = lazy(() => import("./pages/MentionsLegalesPage"));
const PolitiqueConfidentialitePage = lazy(() => import("./pages/PolitiqueConfidentialitePage"));
const TarifsPage = lazy(() => import("./pages/TarifsPage"));
const LicencesPage = lazy(() => import("./pages/LicencesPage"));
const InstallPage = lazy(() => import("./pages/InstallPage"));
const AutomationsPage = lazy(() => import("./pages/AutomationsPage"));
const MetiersPage = lazy(() => import("./pages/MetiersPage"));
const MetierPage = lazy(() => import("./pages/MetierPage"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Barre de titre, menu du clic droit… : seulement dans l'application Windows.
const Bureau = isDesktopApp() ? lazy(() => import("@/components/docusur/bureau/Bureau")) : null;

// Application Android : ses propres écrans, sans l'habillage du site.
const AppMobile = isNativeApp() ? lazy(() => import("@/components/docusur/mobile/AppMobile")) : null;

const App = () => (
  // `reducedMotion="user"` : les animations respectent le réglage
  // « réduire les animations » du système, y compris celles en boucle.
  <MotionConfig reducedMotion="user">
    <TooltipProvider>
      <BrowserRouter>
        {/* Hors de ErrorBoundary : la fenêtre se ferme même si une page échoue. */}
        {Bureau && <Suspense fallback={null}><Bureau /></Suspense>}
        <ErrorBoundary>
          <Suspense fallback={null}>
            {AppMobile ? <AppMobile /> : (
            <Routes>
              <Route path="/" element={<Layout />}>
                {/* L'accueil présente le site : l'application installée s'ouvre sur les outils. */}
                <Route index element={isDesktopApp() ? <Navigate to="/outils" replace /> : <Index />} />
                <Route path="outils" element={<ToolsPage />} />
                {FAMILIES.map((family) => (
                  <Route key={family.path} path={family.path.slice(1)} element={<ToolsPage key={family.path} family={family} />} />
                ))}
                <Route path="outils/:id" element={<ToolPage />} />
                <Route path="automatisations" element={<AutomationsPage />} />
                <Route path="tarifs" element={<TarifsPage />} />
                <Route path="metiers" element={<MetiersPage />} />
                <Route path="metiers/:slug" element={<MetierPage />} />
                <Route path="securite" element={<SecurityPage />} />
                <Route path="a-propos" element={<AboutPage />} />
                <Route path="cgv" element={<CgvPage />} />
                <Route path="mentions-legales" element={<MentionsLegalesPage />} />
                <Route path="politique-de-confidentialite" element={<PolitiqueConfidentialitePage />} />
                <Route path="licences" element={<LicencesPage />} />
                <Route path="installer" element={<InstallPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
            )}
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </MotionConfig>
);

export default App;
