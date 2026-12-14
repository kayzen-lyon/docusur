import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/docusur/ErrorBoundary";
import { Layout } from "@/components/docusur/Layout";
import { isPremiumEnabled } from "@/lib/premium/plans";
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
// Offre Premium (VITE_PREMIUM_ENABLED) : drapeau absent, la page Tarifs est
// celle d'origine et les routes /premium n'existent pas (page 404 habituelle).
const PREMIUM_ENABLED = isPremiumEnabled();
const TarifsPage = lazy(() => (PREMIUM_ENABLED ? import("./pages/TarifsPremiumPage") : import("./pages/TarifsPage")));
const PremiumPage = lazy(() => import("./pages/PremiumPage"));
const PremiumActivationPage = lazy(() => import("./pages/PremiumActivationPage"));
const LicencesPage = lazy(() => import("./pages/LicencesPage"));
const InstallPage = lazy(() => import("./pages/InstallPage"));
const AutomationsPage = lazy(() => import("./pages/AutomationsPage"));
const NotFound = lazy(() => import("./pages/NotFound"));

const App = () => (
  // `reducedMotion="user"` : les animations respectent le réglage
  // « réduire les animations » du système, y compris celles en boucle.
  <MotionConfig reducedMotion="user">
    <TooltipProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Layout />}>
                <Route index element={<Index />} />
                <Route path="outils" element={<ToolsPage />} />
                <Route path="outils/:id" element={<ToolPage />} />
                <Route path="automatisations" element={<AutomationsPage />} />
                <Route path="tarifs" element={<TarifsPage />} />
                {PREMIUM_ENABLED && <Route path="premium" element={<PremiumPage />} />}
                {PREMIUM_ENABLED && <Route path="premium/activation" element={<PremiumActivationPage />} />}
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
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </MotionConfig>
);

export default App;
