import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Star, Workflow, X } from "lucide-react";
import { tools } from "@/constants/tools";
import { useFavorites } from "@/hooks/use-tool-prefs";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { categoryStyle } from "@/lib/ux/category-style";
import { buildSearchIndex, searchTools } from "@/lib/ux/search";
import { BarreHaut } from "./BarreHaut";

const accepts = Object.fromEntries(Object.entries(toolConfigs).map(([id, config]) => [id, config.accept]));
const index = buildSearchIndex(tools, accepts);
const FAMILLES = [...new Set(tools.map((outil) => outil.category))];
const TOUT = "Tout";
const FAVORIS = "Favoris";

const LigneOutil = ({ outil }: { outil: (typeof tools)[number] }) => {
  const style = categoryStyle(outil.category);
  return (
    <li>
      <Link to={`/outils/${outil.id}`} className="ligne">
        <span className={`pastille ${style.tint} ${style.text}`}><outil.icon className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 truncate">{outil.name}</span>
      </Link>
    </li>
  );
};

export default function Outils() {
  const favoris = useFavorites();
  const [recherche, setRecherche] = useState("");
  const [famille, setFamille] = useState(TOUT);

  const trouves = useMemo(() => (recherche.trim() ? searchTools(index, recherche) : null), [recherche]);
  const groupes = famille === FAVORIS
    ? [{ nom: FAVORIS, outils: tools.filter((outil) => favoris.includes(outil.id)) }]
    : FAMILLES.filter((nom) => famille === TOUT || nom === famille).map((nom) => ({ nom, outils: tools.filter((outil) => outil.category === nom) }));

  return (
    <div className="ecran">
      <BarreHaut titre="Outils" />
      <div className="barre-recherche">
        <label className="champ-recherche">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Rechercher un outil</span>
          <input value={recherche} onChange={(event) => setRecherche(event.target.value)} placeholder="Que voulez-vous faire ?" enterKeyHint="search" autoComplete="off" />
          {recherche && <button type="button" className="bouton-rond -mr-3" aria-label="Effacer" onClick={() => setRecherche("")}><X className="h-5 w-5" aria-hidden="true" /></button>}
        </label>
        {!trouves && (
          <div className="puces" role="group" aria-label="Familles d'outils">
            {[TOUT, ...(favoris.length > 0 ? [FAVORIS] : []), ...FAMILLES].map((nom) => (
              <button key={nom} type="button" className="puce" aria-pressed={famille === nom} onClick={() => { setFamille(nom); window.scrollTo(0, 0); }}>
                {nom === FAVORIS && <Star className="h-4 w-4 fill-current" aria-hidden="true" />}{nom}
              </button>
            ))}
          </div>
        )}
      </div>

      {trouves ? (
        <>
          <p role="status" className={trouves.length ? "sr-only" : "py-10 text-center text-muted-foreground"}>
            {trouves.length ? `${trouves.length} outils trouvés` : "Aucun outil trouvé. Essayez un mot plus court."}
          </p>
          <ul className="liste liste-colonnes">{trouves.map((outil) => <LigneOutil key={outil.id} outil={outil} />)}</ul>
        </>
      ) : (
        <>
          {groupes.map(({ nom, outils }) => (
            <section key={nom} aria-label={nom}>
              {famille === TOUT && <div className="titre-section"><h2>{nom}</h2></div>}
              <ul className="liste liste-colonnes">{outils.map((outil) => <LigneOutil key={outil.id} outil={outil} />)}</ul>
            </section>
          ))}
          {famille === TOUT && (
            <Link to="/automatisations" className="action-large mt-4">
              <span className="pastille bg-navy/10 text-navy"><Workflow className="h-5 w-5" aria-hidden="true" /></span>
              <span className="flex-1 font-semibold">Enchaîner plusieurs outils</span>
            </Link>
          )}
        </>
      )}
    </div>
  );
}
