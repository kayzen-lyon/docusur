import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import CgvPage from "@/pages/CgvPage";
import LicencesPage from "@/pages/LicencesPage";
import MentionsLegalesPage from "@/pages/MentionsLegalesPage";
import PolitiqueConfidentialitePage from "@/pages/PolitiqueConfidentialitePage";

const PAGES: Record<string, () => JSX.Element> = {
  "/mentions-legales": MentionsLegalesPage,
  "/politique-de-confidentialite": PolitiqueConfidentialitePage,
  "/cgv": CgvPage,
  "/licences": LicencesPage,
};

/**
 * HTML du corps d'une page légale, rendu par la vraie page. Utilisé uniquement
 * par scripts/prerender.mjs : il évite que les mentions légales n'existent que
 * dans du JavaScript, donc invisibles d'un robot qui ne l'exécute pas.
 */
export function renderLegalMain(path: string): string {
  const Page = PAGES[path];
  if (!Page) return "";
  return renderToStaticMarkup(
    <StaticRouter location={path}>
      <Page />
    </StaticRouter>,
  );
}
