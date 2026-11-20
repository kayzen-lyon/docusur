/* Défilement d'outils : deux rangées de captures réelles qui défilent en sens
   opposés, pause au survol et au focus. Chaque carte mène à l'outil.
   La seconde moitié de chaque rangée est une copie décorative (boucle sans
   couture) : masquée aux lecteurs d'écran et sortie de l'ordre de tabulation. */
import { Link } from "react-router-dom";
import { TOOL_SHOTS } from "./captures";

const PER_ROW = 8;
const ROWS = [
  TOOL_SHOTS.filter((_, index) => index % 2 === 0).slice(0, PER_ROW),
  TOOL_SHOTS.filter((_, index) => index % 2 === 1).slice(0, PER_ROW),
];

export function Defilement() {
  return (
    <section className="ap-reel" aria-label="Aperçu des outils">
      {ROWS.map((row, r) => (
        <div className={r % 2 ? "ap-reel-row ap-reel-row--back" : "ap-reel-row"} key={r}>
          <ul className="ap-reel-track">
            {[false, true].flatMap((copy) =>
              row.map(({ tool, src }) => (
                <li className="ap-reel-card" key={`${tool.id}-${copy}`} aria-hidden={copy || undefined}>
                  <Link to={`/outils/${tool.id}`} tabIndex={copy ? -1 : undefined}>
                    <div className="ap-reel-shot">
                      <img src={src} alt="" width={480} height={270} loading="lazy" decoding="async" />
                    </div>
                    <div className="ap-reel-body">
                      <span className="ap-reel-kind">{tool.category}</span>
                      <p className="ap-reel-name">{tool.name}</p>
                    </div>
                  </Link>
                </li>
              )),
            )}
          </ul>
        </div>
      ))}
    </section>
  );
}
