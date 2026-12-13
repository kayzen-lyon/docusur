import { Suspense } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { Outlet } from "react-router-dom";
import { ScrollToTop } from "./ScrollToTop";
import { CommandPaletteLoader } from "./CommandPaletteLoader";
import { PwaUpdater } from "./PwaUpdater";
import { Seo } from "./Seo";

export function Layout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Lien d'évitement : premier élément atteint au clavier */}
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:font-display focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Aller au contenu
      </a>
      <Seo />
      <ScrollToTop />
      <CommandPaletteLoader />
      <PwaUpdater />
      <Header />
      <main id="contenu" tabIndex={-1} className="outline-none focus:outline-none focus-visible:shadow-none">
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 md:px-6 py-20" role="status" aria-live="polite">
              <span className="sr-only">Chargement de la page…</span>
              <div className="mx-auto h-10 w-2/3 max-w-md rounded-full bg-secondary animate-pulse" />
              <div className="mx-auto mt-6 h-4 w-1/2 max-w-sm rounded-full bg-secondary animate-pulse" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
