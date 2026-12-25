import { FolderOpen, Home, LayoutGrid, ScanLine, Settings2, type LucideIcon } from "lucide-react";
import { Link, NavLink } from "react-router-dom";

const ONGLETS: { vers: string; nom: string; icone: LucideIcon }[] = [
  { vers: "/", nom: "Accueil", icone: Home },
  { vers: "/outils", nom: "Outils", icone: LayoutGrid },
  { vers: "/documents", nom: "Documents", icone: FolderOpen },
  { vers: "/reglages", nom: "Réglages", icone: Settings2 },
];

const Onglet = ({ vers, nom, icone: Icone }: (typeof ONGLETS)[number]) => (
  <NavLink to={vers} end={vers === "/"} replace className="onglet">
    <span className="onglet-pastille"><Icone className="h-6 w-6" aria-hidden="true" /></span>
    {nom}
  </NavLink>
);

/** Barre du bas sur téléphone, barre latérale sur tablette. Le scanner est au centre, sous le pouce. */
export function Navigation() {
  return (
    <nav aria-label="Principale" className="navigation">
      {ONGLETS.slice(0, 2).map((onglet) => <Onglet key={onglet.vers} {...onglet} />)}
      <Link to="/scanner" className="onglet onglet-scanner">
        <span className="declencheur-nav"><ScanLine className="h-7 w-7" aria-hidden="true" /></span>
        Scanner
      </Link>
      {ONGLETS.slice(2).map((onglet) => <Onglet key={onglet.vers} {...onglet} />)}
    </nav>
  );
}
