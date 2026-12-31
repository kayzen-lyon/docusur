/* Dessin de la scène du héros : tapis de découpe, quatre fichiers, feuille à
   plier et stylo. Le mouvement est dans origami-film.ts. Illustration
   décorative (aria-hidden), résumée pour les lecteurs d'écran ; les documents
   et le poids affichés sont des exemples. */
import { memo, useEffect, useRef, useState } from "react";
import { CENTRE, FILES, LAYERS, SHEET_H, SHEET_W, SIDES, box, startFilm, type Piece } from "./origami-film";
import "./origami.css";

const Drawings = () => (
  <svg width="0" height="0" className="ori-defs">
    <defs>
      <symbol id="ori-photo" viewBox="0 0 240 240" preserveAspectRatio="xMidYMid slice">
        <rect width="240" height="240" fill="#f0c9a8" />
        <rect y="176" width="240" height="64" fill="#b7704a" />
        <rect y="172" width="240" height="5" fill="#fbe9da" />
        <rect x="26" y="26" width="92" height="112" rx="3" fill="#fff" />
        <rect x="32" y="32" width="38" height="100" fill="#9cc3e4" />
        <rect x="74" y="32" width="38" height="100" fill="#b5d3ec" />
        <path d="M32 112q18-22 38-8v28H32zM74 104q20-14 38 6v22H74z" fill="#4f8a6d" />
        <path d="M32 176l38 0 60 64H60z" fill="#d79468" opacity=".55" />
        <path d="M176 30v44" stroke="#1f3b61" strokeWidth="3" />
        <path d="M152 92q2-22 24-22t24 22z" fill="#1f3b61" />
        <rect x="128" y="136" width="92" height="48" rx="14" fill="#b7481f" />
        <rect x="118" y="154" width="22" height="42" rx="10" fill="#9c3b18" />
        <rect x="208" y="154" width="22" height="42" rx="10" fill="#9c3b18" />
        <rect x="134" y="168" width="80" height="22" rx="7" fill="#d2663a" />
        <path d="M128 196v12M220 196v12" stroke="#5c2a15" strokeWidth="5" />
        <path d="M44 214h28l-4 22H48z" fill="#fff" />
        <path d="M58 214q-26-16-20-44 20 10 20 44zM58 214q0-36 22-50 8 28-22 50z" fill="#2e6b50" />
      </symbol>
      <symbol id="ori-lines" viewBox="0 0 200 60">
        <g fill="#d5dde6">
          <rect width="200" height="8" rx="4" />
          <rect y="17" width="188" height="8" rx="4" />
          <rect y="34" width="196" height="8" rx="4" />
          <rect y="51" width="122" height="8" rx="4" />
        </g>
      </symbol>

      {/* Fichiers d'origine */}
      <symbol id="ori-from-jpg" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <use href="#ori-photo" x="12" y="12" width="236" height="344" />
      </symbol>
      <symbol id="ori-from-docx" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <rect width="260" height="44" fill="#2f5a8c" />
        <g fill="#fff">
          <rect x="18" y="17" width="44" height="10" rx="5" />
          <rect x="72" y="17" width="30" height="10" rx="5" opacity=".6" />
          <rect x="112" y="17" width="38" height="10" rx="5" opacity=".6" />
        </g>
        <text className="ori-title" x="30" y="92">Lettre</text>
        <use href="#ori-lines" x="30" y="114" width="200" height="60" />
        <use href="#ori-lines" x="30" y="196" width="200" height="60" />
      </symbol>
      <symbol id="ori-from-xlsx" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <rect width="260" height="44" fill="#1f6b4a" />
        <text className="ori-sheet-name" x="18" y="29">Budget</text>
        <path
          d="M0 78H260M0 112H260M0 146H260M0 180H260M0 214H260M0 248H260M0 282H260M0 316H260M44 44V368M116 44V368M188 44V368"
          stroke="#cfd8e2"
          strokeWidth="1.5"
        />
        <rect y="44" width="44" height="324" fill="#eef3f0" />
        <rect x="116" y="112" width="72" height="34" fill="#d9efe4" stroke="#1f6b4a" strokeWidth="3" />
        <g fill="#9fb0c2">
          <rect x="54" y="57" width="46" height="8" rx="4" />
          <rect x="126" y="57" width="40" height="8" rx="4" />
          <rect x="198" y="57" width="44" height="8" rx="4" />
          <rect x="54" y="91" width="50" height="8" rx="4" />
          <rect x="126" y="91" width="34" height="8" rx="4" />
          <rect x="198" y="91" width="30" height="8" rx="4" />
          <rect x="54" y="125" width="38" height="8" rx="4" />
          <rect x="126" y="125" width="44" height="8" rx="4" fill="#1f6b4a" />
          <rect x="198" y="125" width="40" height="8" rx="4" />
          <rect x="54" y="159" width="48" height="8" rx="4" />
          <rect x="126" y="159" width="30" height="8" rx="4" />
          <rect x="198" y="159" width="46" height="8" rx="4" />
        </g>
        <g fill="#1f6b4a">
          <rect x="60" y="244" width="24" height="44" />
          <rect x="96" y="222" width="24" height="66" opacity=".75" />
          <rect x="132" y="234" width="24" height="54" opacity=".6" />
          <rect x="168" y="204" width="24" height="84" />
          <rect x="204" y="226" width="24" height="62" opacity=".75" />
        </g>
      </symbol>

      {/* Les mêmes, en PDF */}
      <symbol id="ori-pdf-jpg" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <use href="#ori-photo" x="26" y="30" width="208" height="176" />
        <use href="#ori-lines" x="26" y="226" width="200" height="60" />
      </symbol>
      <symbol id="ori-pdf-xlsx" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <text className="ori-title" x="26" y="58">Budget</text>
        <rect x="26" y="78" width="208" height="28" fill="#1f3b61" />
        <g fill="#eef2f6">
          <rect x="26" y="134" width="208" height="28" />
          <rect x="26" y="190" width="208" height="28" />
        </g>
        <g fill="#d5dde6">
          <rect x="36" y="116" width="70" height="8" rx="4" />
          <rect x="176" y="116" width="46" height="8" rx="4" />
          <rect x="36" y="144" width="54" height="8" rx="4" />
          <rect x="176" y="144" width="46" height="8" rx="4" />
          <rect x="36" y="172" width="80" height="8" rx="4" />
          <rect x="176" y="172" width="46" height="8" rx="4" />
          <rect x="36" y="200" width="62" height="8" rx="4" />
          <rect x="176" y="200" width="46" height="8" rx="4" />
        </g>
      </symbol>
      <symbol id="ori-pdf-docx" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <rect x="28" y="34" width="38" height="6" rx="3" fill="#b7481f" />
        <text className="ori-title" x="28" y="72">Lettre</text>
        <use href="#ori-lines" x="28" y="94" width="200" height="60" />
        <use href="#ori-lines" x="28" y="167" width="200" height="60" />
        <use href="#ori-lines" x="28" y="240" width="200" height="60" />
      </symbol>
      <symbol id="ori-pdf-pdf" viewBox="0 0 260 368">
        <rect width="260" height="368" fill="#fff" />
        <rect x="28" y="34" width="38" height="6" rx="3" fill="#b7481f" />
        <text className="ori-title" x="28" y="72">Bail</text>
        <use href="#ori-lines" x="28" y="96" width="200" height="60" />
        <g fill="#eef2f6">
          <rect x="28" y="176" width="204" height="26" rx="4" />
          <rect x="28" y="208" width="204" height="26" rx="4" />
        </g>
        <g fill="#d5dde6">
          <rect x="38" y="185" width="74" height="8" rx="4" />
          <rect x="172" y="185" width="48" height="8" rx="4" />
          <rect x="38" y="217" width="54" height="8" rx="4" />
          <rect x="172" y="217" width="48" height="8" rx="4" />
        </g>
        <text className="ori-label" x="28" y="268">Signature</text>
      </symbol>
      <path
        id="ori-signature"
        d="M296 322c10-26 24-44 33-40 10 5-11 42-20 43-8 0 6-22 18-24 9-1-2 21 7 21 10 0 13-21 21-20 6 1-6 20 3 20 11 0 18-44 31-47 9-1-13 48-3 48 10-1 14-22 24-21 7 1-5 20 4 20 12-1 20-17 34-19 10-1 16 5 30 1"
      />
    </defs>
  </svg>
);

const Page = ({ drawing }: { drawing: string }) => (
  <svg viewBox="0 0 260 368">
    <use href={`#${drawing}`} />
  </svg>
);

/* Les deux pages fusionnées, avec la ligne et la signature. */
const Spread = ({ left = 0, top = 0 }: { left?: number; top?: number }) => (
  <svg viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} style={{ left, top }}>
    <use href="#ori-pdf-docx" width="260" height="368" />
    <use href="#ori-pdf-pdf" x="260" width="260" height="368" />
    <path className="ori-rule" d="M288 336H492" stroke="#9fb0c2" strokeWidth="2" />
    <use
      className="ori-ink"
      href="#ori-signature"
      fill="none"
      stroke="#1f3b61"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const FoldedPiece = ({ piece }: { piece: Piece }) => {
  const { x, y, width, height } = box(piece.points);
  const clipPath = `polygon(${piece.points.map((p) => `${p[0] - x}px ${p[1] - y}px`).join()})`;
  return (
    <div className="ori-piece" data-piece={piece.id} style={{ left: x, top: y, width, height, clipPath }}>
      <Spread left={-x} top={-y} />
      <b className="ori-back" style={{ backgroundColor: piece.back }}>
        <i className="ori-glint" />
      </b>
      <i className="ori-shade" />
    </div>
  );
};

/* Mémorisé : une fois en place, seul le film modifie ces éléments. */
const Stage = memo(() => (
  <div className="ori-stage" aria-hidden="true">
    <Drawings />
    <div className="ori-view ori-floor">
      <div className="ori-world">
        <div className="ori-mat" />
        {FILES.map((file) => (
          <div key={file.id} className="ori-shadow ori-card-shadow">
            <i />
          </div>
        ))}
        <div className="ori-shadow ori-sheet-shadow" style={{ width: SHEET_W, height: SHEET_H }}>
          <i />
        </div>
      </div>
    </div>
    <div className="ori-view ori-scene">
      <div className="ori-world">
        {Array.from({ length: LAYERS * 2 }, (_, i) => (
          <div key={i} className="ori-layer" />
        ))}
        {FILES.map((file) => (
          <div key={file.id} className="ori-card ori-3d">
            <div className="ori-face">
              <Page drawing={file.id === "pdf" ? "ori-pdf-pdf" : `ori-from-${file.id}`} />
              <span className="ori-tag" style={{ backgroundColor: file.color }}>{file.label}</span>
            </div>
            <div className="ori-face ori-face-back">
              <Page drawing={`ori-pdf-${file.id}`} />
              <span className="ori-tag" style={{ backgroundColor: "#b7481f" }}>PDF</span>
            </div>
          </div>
        ))}
        <div className="ori-seam" />
        <div className="ori-sheet ori-3d">
          <div className="ori-flat">
            <Spread />
          </div>
          <div className="ori-folds ori-3d">
            <FoldedPiece piece={CENTRE} />
            {SIDES.map((side) => (
              <div key={side.name} className="ori-3d">
                <div className="ori-3d" data-corner={`${side.name}-bottom`}>
                  {side.bottom.map((piece) => <FoldedPiece key={piece.id} piece={piece} />)}
                </div>
                <div className="ori-3d" data-corner={`${side.name}-top`}>
                  {side.top.map((piece) => <FoldedPiece key={piece.id} piece={piece} />)}
                </div>
                <FoldedPiece piece={side.flap} />
                <div className="ori-crease" data-crease={side.name} style={{ left: side.x - 1, height: SHEET_H }} />
              </div>
            ))}
          </div>
        </div>
        <div className="ori-pen">
          <svg viewBox="0 0 210 26" width="210" height="26">
            <path d="M0 13L30 5v16z" fill="#f3bd49" />
            <path d="M0 13h22" stroke="#7a5510" strokeWidth="1.5" />
            <rect x="30" y="3" width="20" height="20" rx="3" fill="#c98f1e" />
            <rect x="50" y="1" width="150" height="24" rx="12" fill="#1f3b61" />
            <rect x="62" y="5" width="126" height="5" rx="2.5" fill="#fff" opacity=".28" />
            <rect x="150" y="1" width="9" height="24" fill="#f3bd49" />
          </svg>
        </div>
      </div>
    </div>
  </div>
));
Stage.displayName = "OrigamiStage";

export function OrigamiScene() {
  const rootRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<ReturnType<typeof startFilm> | null>(null);
  // « Réduire les animations » : l'image fixe s'affiche, le bouton permet de lancer le film.
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!rootRef.current) return;
    const film = startFilm(rootRef.current);
    filmRef.current = film;
    return () => film.stop();
  }, []);

  useEffect(() => {
    filmRef.current?.setPaused(paused);
  }, [paused]);

  return (
    <div ref={rootRef} className="ori">
      <p className="sr-only">
        Illustration animée : quatre fichiers sont convertis en PDF, fusionnés, compressés et signés, puis la feuille se
        plie en bouclier.
      </p>
      <Stage />
      <div className="ori-caption">
        <p aria-hidden="true" />
        <button
          type="button"
          aria-label={paused ? "Lancer l'animation" : "Mettre l'animation en pause"}
          onClick={() => setPaused((value) => !value)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={paused ? "M4 2l10 6-10 6z" : "M3 2h3.6v12H3zM9.4 2H13v12H9.4z"} />
          </svg>
        </button>
      </div>
    </div>
  );
}
