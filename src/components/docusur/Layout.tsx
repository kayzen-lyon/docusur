import { Suspense } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { Outlet } from "react-router-dom";
import { ScrollToTop } from "./ScrollToTop";
import { CommandPaletteLoader } from "./CommandPaletteLoader";
import { PwaUpdater } from "./PwaUpdater";
import { Seo } from "./Seo";
import { TopBanner } from "./TopBanner";
import { ScrollProgressBar } from "./ScrollProgressBar";
import { AccessibilityToggle } from "./AccessibilityToggle";
import { isDesktopApp } from "@/lib/native";

export function Layout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Lien d'évitement : premier élément atteint au clavier */}
      <a href="#contenu" className="skip-link">
        Aller au contenu
      </a>
      <Seo />
      <ScrollToTop />
      <CommandPaletteLoader />
      <PwaUpdater />
      {/* Dans l'application Windows, la barre de titre prend cette place. */}
      {!isDesktopApp() && <TopBanner />}
      <ScrollProgressBar />
      <Header />
      {/* Le décalage suit les jetons --topbanner-h et --header-h : si le bandeau
          ou l'en-tête change de hauteur, aucun chevauchement ni saut de mise en page. */}
      <main
        id="contenu"
        tabIndex={-1}
        className="outline-none focus:outline-none focus-visible:shadow-none"
        style={{ paddingTop: "calc(var(--topbanner-h) + var(--header-h))" }}
      >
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
      <AccessibilityToggle />
    </div>
  );
}
