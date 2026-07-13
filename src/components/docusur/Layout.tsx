import { Header } from "./Header";
import { Footer } from "./Footer";
import { Outlet } from "react-router-dom";
import { ScrollToTop } from "./ScrollToTop";
import { CookieBanner } from "./CookieBanner";
import { CommandPalette } from "./CommandPalette";

export function Layout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <ScrollToTop />
      <CommandPalette />
      <Header />
      <main>
        <Outlet />
      </main>
      <Footer />
      <CookieBanner />
    </div>
  );
}
