import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Maximize } from "lucide-react";
import { BarreHaut } from "../BarreHaut";
import { estConvexe, PLEINE_IMAGE, type Coins, type Point } from "@/lib/mobile/geometrie";

const NOMS = ["en haut à gauche", "en haut à droite", "en bas à droite", "en bas à gauche"];
const ZOOM = 3;
const LOUPE = 112;
const borner = (v: number) => Math.min(1, Math.max(0, v));

interface RecadrageProps {
  photo: Blob;
  coins: Coins;
  valider: (coins: Coins) => void;
}

/** Les quatre coins se déplacent au doigt ; une loupe montre ce que le doigt cache. */
export function Recadrage({ photo, coins: depart, valider }: RecadrageProps) {
  const [coins, setCoins] = useState(depart);
  const [tenu, setTenu] = useState<number | null>(null);
  const [url, setUrl] = useState("");
  const [rapport, setRapport] = useState(3 / 4);
  const cadre = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const adresse = URL.createObjectURL(photo);
    setUrl(adresse);
    return () => URL.revokeObjectURL(adresse);
  }, [photo]);

  const placer = (index: number, point: Point) => {
    const suite = coins.map((coin, i) => (i === index ? { x: borner(point.x), y: borner(point.y) } : coin)) as Coins;
    // Des coins croisés donneraient une page retournée.
    if (estConvexe(suite)) setCoins(suite);
  };
  const glisser = (event: PointerEvent, index: number) => {
    if (tenu !== index || !cadre.current) return;
    const boite = cadre.current.getBoundingClientRect();
    placer(index, { x: (event.clientX - boite.left) / boite.width, y: (event.clientY - boite.top) / boite.height });
  };
  const auClavier = (event: KeyboardEvent, index: number) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0];
    if (!dx && !dy) return;
    event.preventDefault();
    placer(index, { x: coins[index].x + dx / 100, y: coins[index].y + dy / 100 });
  };

  const boite = cadre.current?.getBoundingClientRect();
  return (
    <div className="ecran-actions">
      <BarreHaut titre="Recadrer" retour>
        <button type="button" className="bouton-rond" aria-label="Garder toute la photo" onClick={() => setCoins(PLEINE_IMAGE)}><Maximize className="h-5 w-5" aria-hidden="true" /></button>
      </BarreHaut>
      <div className="zone-image">
        <div ref={cadre} className="recadrage" style={{ "--rapport": rapport } as CSSProperties}>
          {url && <img src={url} alt="Photo d'origine" draggable={false} onLoad={(event) => setRapport(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight)} />}
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><polygon points={coins.map(({ x, y }) => `${x},${y}`).join(" ")} /></svg>
          {coins.map((coin, index) => (
            <button
              key={NOMS[index]}
              type="button"
              className="poignee"
              aria-label={`Coin ${NOMS[index]} : flèches pour le déplacer`}
              style={{ left: `${coin.x * 100}%`, top: `${coin.y * 100}%` }}
              onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setTenu(index); }}
              onPointerMove={(event) => glisser(event, index)}
              onPointerUp={() => setTenu(null)}
              onPointerCancel={() => setTenu(null)}
              onKeyDown={(event) => auClavier(event, index)}
            />
          ))}
        </div>
        {tenu !== null && boite && (
          <span className={`loupe ${coins[tenu].x < 0.5 ? "right-4" : "left-4"}`} aria-hidden="true" style={{
            backgroundImage: `url(${url})`,
            backgroundSize: `${boite.width * ZOOM}px ${boite.height * ZOOM}px`,
            backgroundPosition: `${LOUPE / 2 - coins[tenu].x * boite.width * ZOOM}px ${LOUPE / 2 - coins[tenu].y * boite.height * ZOOM}px`,
          }} />
        )}
      </div>
      <div className="barre-actions"><button type="button" className="btn btn-lg btn-primary flex-1" onClick={() => valider(coins)}>Valider</button></div>
    </div>
  );
}
