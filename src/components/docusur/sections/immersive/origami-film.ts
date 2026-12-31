/* Film du héros (17 s, en boucle) : quatre fichiers deviennent un PDF signé,
   puis la feuille se plie en bouclier. Le dessin est dans OrigamiScene.tsx ;
   ici, chaque image ne dépend que du temps : draw(t) place tous les éléments.

   La face visible d'un morceau plié est calculée (DOMMatrix) au lieu de
   s'en remettre à backface-visibility, que Chrome gère mal en 3D imbriquée. */

/* ── La feuille et ses plis ─────────────────────────────────────────────── */
export type Point = [number, number];
export interface Piece {
  id: string;
  points: Point[];
  /** Couleur du verso. */
  back: string;
}

export const SHEET_W = 520;
export const SHEET_H = 368;
const MIDDLE = SHEET_W / 2;
const FOLD = 130; // pli vertical des volets
const SHOULDER = 34; // hauteur du pli des épaules du bouclier
const PERSPECTIVE = 1500; // même valeur que .ori-view dans origami.css

const side = (name: "left" | "right", dark: string, light: string) => {
  const mirror = name === "right";
  const piece = (id: string, back: string, points: Point[]): Piece => ({
    id: `${name}-${id}`,
    back,
    points: points.map(([x, y]) => [mirror ? SHEET_W - x : x, y]),
  });
  return {
    name,
    sign: mirror ? -1 : 1,
    x: mirror ? SHEET_W - FOLD : FOLD,
    flap: piece("flap", dark, [[FOLD, SHOULDER], [FOLD, SHEET_H - FOLD], [0, SHEET_H], [0, 0]]),
    // Coins repliés avec leur volet : la base tient à la feuille, le reste au volet.
    bottom: [
      piece("bottom-base", light, [[FOLD, SHEET_H - FOLD], [FOLD, SHEET_H], [MIDDLE, SHEET_H]]),
      piece("bottom-flap", dark, [[FOLD, SHEET_H - FOLD], [FOLD, SHEET_H], [0, SHEET_H]]),
    ],
    top: [
      piece("top-base", light, [[FOLD, 0], [FOLD, SHOULDER], [MIDDLE, 0]]),
      piece("top-flap", dark, [[FOLD, 0], [FOLD, SHOULDER], [0, 0]]),
    ],
  };
};
export const SIDES = [side("left", "#1f3b61", "#3b699d"), side("right", "#b7481f", "#e27b45")];
export const CENTRE: Piece = {
  id: "centre",
  back: "#fff",
  points: [
    [FOLD, SHOULDER], [MIDDLE, 0], [SHEET_W - FOLD, SHOULDER],
    [SHEET_W - FOLD, SHEET_H - FOLD], [MIDDLE, SHEET_H], [FOLD, SHEET_H - FOLD],
  ],
};

export const box = (points: Point[]) => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

/* ── Les quatre fichiers, de dessous vers dessus ────────────────────────── */
export const FILES = [
  { id: "jpg", label: "JPG", color: "#8a5a12", x: -176, y: -140, turn: -9, sign: -1, rank: 0 },
  { id: "xlsx", label: "XLSX", color: "#1f6b4a", x: -150, y: 158, turn: 7, sign: 1, rank: 0 },
  { id: "docx", label: "DOCX", color: "#2f5a8c", x: 158, y: -158, turn: 8, sign: -1, rank: 1 },
  { id: "pdf", label: "PDF", color: "#b7481f", x: 178, y: 140, turn: -7, sign: 1, rank: 1 },
];
export const LAYERS = 6; // feuilles de chaque pile, à la compression

const CAPTIONS: [number, string][] = [
  [0, "Quatre fichiers, quatre formats"],
  [2.1, "Convertis en PDF"],
  [4.1, "Fusionnés en un seul document"],
  [5.7, "Compressés : de 8,4 à 2,1\u00a0Mo (exemple)"],
  [7.5, "Signé"],
  [9.6, "Protégé, sans quitter votre appareil"],
];
const DURATION = 17;
const STILL = 14.6; // « réduire les animations » : le bouclier terminé

/* ── Outils de mouvement ────────────────────────────────────────────────── */
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const sinDeg = (deg: number) => Math.max(0, Math.sin((deg * Math.PI) / 180));
/** Valeurs clés [temps, valeur], adoucies entre chacune. */
const keys = (t: number, list: [number, number][]) => {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    if (t <= list[i][0]) return mix(list[i - 1][1], list[i][1], ease(part(t, list[i - 1][0], list[i][0])));
  }
  return list[list.length - 1][1];
};
/** Rotation autour de la droite qui passe par deux points de la feuille. */
const around = (x1: number, y1: number, x2: number, y2: number, deg: number) =>
  `translate3d(${x1}px,${y1}px,0) rotate3d(${x2 - x1},${y2 - y1},0,${deg}deg) translate3d(${-x1}px,${-y1}px,0)`;

export function startFilm(root: HTMLElement) {
  const one = <T extends Element = HTMLElement>(selector: string, within: Element = root) =>
    within.querySelector<T>(selector) as T;
  const all = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
  const show = (el: HTMLElement, visible: boolean) => {
    el.style.display = visible ? "" : "none";
  };

  const scene = one(".ori-scene");
  const worlds = all(".ori-world");
  const caption = one(".ori-caption p");
  const cards = all(".ori-card").map((el) => ({ el, tags: Array.from(el.querySelectorAll<HTMLElement>(".ori-tag")) }));
  const cardShadows = all(".ori-card-shadow");
  const layers = all(".ori-layer");
  const seam = one(".ori-seam");
  const sheet = one(".ori-sheet");
  const sheetShadow = one(".ori-sheet-shadow");
  const sheetShadowShape = one("i", sheetShadow);
  const flat = one(".ori-flat");
  const folds = one(".ori-folds");
  const rule = one<SVGPathElement>(".ori-rule", flat);
  const ink = one<SVGUseElement>(".ori-ink", flat);
  const pen = one(".ori-pen");
  const stroke = one<SVGPathElement>("#ori-signature");
  const strokeLength = stroke.getTotalLength();
  ink.setAttribute("stroke-dasharray", `${strokeLength} ${strokeLength}`);

  const find = ({ id, points }: Piece) => {
    const el = one(`[data-piece="${id}"]`);
    const { x, y } = box(points);
    const middle = {
      x: points.reduce((sum, p) => sum + p[0], 0) / points.length,
      y: points.reduce((sum, p) => sum + p[1], 0) / points.length,
    };
    return { el, x, y, middle, back: one(".ori-back", el), glint: one(".ori-glint", el), shade: one(".ori-shade", el) };
  };
  const centre = find(CENTRE);
  const sides = SIDES.map((s) => ({
    sign: s.sign,
    x: s.x,
    flap: find(s.flap),
    bottom: one(`[data-corner="${s.name}-bottom"]`),
    bottomBase: find(s.bottom[0]),
    bottomFlap: find(s.bottom[1]),
    top: one(`[data-corner="${s.name}-top"]`),
    topBase: find(s.top[0]),
    topFlap: find(s.top[1]),
    crease: one(`[data-crease="${s.name}"]`),
  }));

  /** Place un morceau, montre la face tournée vers le visiteur et l'ombre selon la lumière. */
  const place = (
    piece: ReturnType<typeof find>, parent: DOMMatrix, local: string,
    frontShade: number, backShade: number, relief = 0,
  ) => {
    piece.el.style.transform = `translate3d(${-piece.x}px,${-piece.y}px,0) ${local} translate3d(${piece.x}px,${piece.y}px,0)`;
    const matrix = parent.multiply(new DOMMatrix(local));
    const p = matrix.transformPoint({ ...piece.middle, z: 0 });
    const q = matrix.transformPoint({ ...piece.middle, z: 1 });
    const n = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
    const isBack = n.x * -p.x + n.y * -p.y + n.z * (PERSPECTIVE - p.z) < 0;
    show(piece.back, isBack);
    const light = ((isBack ? -1 : 1) * (n.x * -0.55 + n.y * -0.3 + n.z * 0.78)) / Math.hypot(n.x, n.y, n.z);
    piece.shade.style.opacity = String((isBack ? backShade : frontShade) + relief * Math.max(0, 0.86 - light) * 0.3);
  };

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let scale = 1;
  let shownCaption = -1;
  const pointer = { x: 0, y: 0 };
  const look = { x: 0, y: 0 };

  const drawFiles = (t: number, puff: number, squash: number) => {
    const visible = t < 6.95;
    FILES.forEach((file, i) => {
      const { el, tags } = cards[i];
      const shadow = cardShadows[i];
      show(el, visible);
      show(shadow, visible);
      if (!visible) return;
      const isPdf = file.id === "pdf"; // déjà au bon format : il sursaute sans se retourner
      const arrive = part(t, 0.05 + i * 0.2, 1.05 + i * 0.2);
      const landed = easeOut(arrive);
      const flip = isPdf ? 0 : ease(part(t, 2.05 + i * 0.24, 2.95 + i * 0.24));
      const hop = isPdf ? Math.sin(Math.PI * part(t, 3, 3.6)) * 34 : Math.sin(Math.PI * flip) * 130;
      const join = ease(part(t, 4 + (1 - file.rank) * 0.1, 5.05 + (1 - file.rank) * 0.1));
      const flight = Math.sin(Math.PI * join) * (60 + file.rank * 70);
      const x = mix(file.x, file.sign * 130, join);
      const y = mix(file.y, 0, join);
      const turn = mix(file.turn, 0, join) + (1 - landed) * file.sign * 38;
      const size = mix(0.7, 1, join);
      const z = 2 + (1 - landed) * 620 + hop + flight + file.rank * join * (6 + puff * 96);
      el.style.opacity = String(part(arrive, 0, 0.25));
      el.style.transform = `translate3d(${x}px,${y + (1 - landed) * 90}px,${z}px) rotateZ(${turn}deg) scale(${size * (1 + squash)}) rotateY(${flip * 180}deg) translate(-130px,-184px)`;
      for (const tag of tags) tag.style.opacity = String(1 - part(t, 4.1, 4.5));
      const height = z / 130;
      shadow.style.width = `${260 * size}px`;
      shadow.style.height = `${SHEET_H * size}px`;
      shadow.style.opacity = `calc(var(--ori-shade)*${part(arrive, 0.3, 1) * Math.max(0.25, 1 - height * 0.5)})`;
      shadow.style.transform = `translate3d(${x + 8 + height * 18}px,${y + 12 + height * 26}px,.5px) rotateZ(${turn}deg) scaleX(${Math.max(0.12, Math.abs(Math.cos(flip * Math.PI)))}) translate(-50%,-50%)`;
    });
    // Épaisseur des deux piles, le temps de la compression.
    layers.forEach((el, i) => {
      const thick = t > 5.1 && t < 6.6;
      show(el, thick);
      if (thick) el.style.transform = `translate3d(${i < LAYERS ? -260 : 0}px,-184px,${3 + ((i % LAYERS) + 1) * puff * 13.5}px)`;
    });
    const glow = Math.sin(Math.PI * part(t, 5, 5.7)) + Math.sin(Math.PI * part(t, 6.12, 6.75));
    seam.style.opacity = String(glow);
    seam.style.transform = `translateZ(${12 + puff * 100}px) scaleY(${0.2 + 0.8 * clamp(glow)})`;
  };

  const drawFolds = (t: number, base: DOMMatrix) => {
    const relief = ease(part(t, 11.95, 12.9));
    show(centre.el, t < 11.3);
    place(centre, base, "translateZ(0px)", 0, 0);
    sides.forEach((s, i) => {
      const late = i * 0.35;
      const flap = ease(part(t, 9.6 + late, 10.4 + late)) * 179.5;
      const bottom = ease(part(t, 10.75 + i * 0.22, 11.4 + i * 0.22)) * 179.5;
      const top = ease(part(t, 11.3 + i * 0.12, 11.85 + i * 0.12)) * 178;
      // Une arête au milieu donne son volume au bouclier.
      const ridge = `translate3d(${MIDDLE}px,0px,3.6px) rotateY(${-s.sign * 19 * relief}deg) translate3d(${-MIDDLE}px,0px,-3.6px) `;
      const flapTurn = `translate3d(${s.x}px,0px,${flap / 120}px) rotateY(${s.sign * flap}deg) translate3d(${-s.x}px,0px,0px)`;
      const bottomTurn = `${ridge}translateZ(${bottom / 40}px) ${around(s.x, SHEET_H - FOLD, MIDDLE, SHEET_H, s.sign * bottom)}`;
      const topTurn = `translateZ(${-top / 60}px) ${around(s.x, SHOULDER, MIDDLE, 0, s.sign * top)}`;
      const inBottom = base.multiply(new DOMMatrix(bottomTurn));
      const inTop = base.multiply(new DOMMatrix(topTurn));
      const shade = sinDeg(flap) * 0.3;
      s.bottom.style.transform = bottomTurn;
      s.top.style.transform = topTurn;
      place(s.flap, base, ridge + flapTurn, shade, shade, relief);
      place(s.bottomFlap, inBottom, flapTurn, shade, shade + sinDeg(bottom) * 0.2);
      place(s.bottomBase, inBottom, "translateZ(0px)", 0, sinDeg(bottom) * 0.3, relief);
      place(s.topFlap, inTop, ridge + flapTurn, shade, shade + sinDeg(top) * 0.3);
      place(s.topBase, inTop, "translateZ(0px)", 0, 0);
      show(s.bottomFlap.el, bottom < 177);
      show(s.top, top < 177);
      s.crease.style.opacity = String(part(t, 9.35, 9.55) * (1 - part(t, 9.6 + late, 9.8 + late)));
      const glint = `translateX(${mix(-130, 130, part(t, 12.9 + i * 0.25, 13.9 + i * 0.25))}%)`;
      s.flap.glint.style.transform = glint;
      s.bottomBase.glint.style.transform = glint;
    });
  };

  const drawSheet = (t: number, world: string, squash: number) => {
    const visible = t >= 6.6;
    show(sheet, visible);
    show(sheetShadow, visible);
    if (!visible) return;
    const folding = t >= 9.35;
    show(flat, !folding);
    show(folds, folding);
    rule.style.opacity = String(part(t, 6.8, 7.3));
    ink.setAttribute("stroke-dashoffset", String(strokeLength * (1 - ease(part(t, 7.65, 9.05)))));

    const lift = ease(part(t, 11.3, 12.7));
    const leave = ease(part(t, 16.1, 16.9));
    const float = lift * Math.sin((t - 12.4) * 1.5);
    const pivot = keys(t, [[11.3, 0], [12.2, -34], [13.4, 14], [15, -10], [16.1, 0]]) + leave * 90;
    const transform = `translate3d(0px,${lift * -14 + float * 7}px,${9 + lift * 130}px) rotateY(${pivot}deg) scale(${(1 + lift * 0.2) * (1 - leave * 0.25) * (1 + squash)}) translate(-260px,-184px)`;
    sheet.style.opacity = String(1 - part(t, 16.6, 16.9));
    sheet.style.transform = transform;

    const closed = (ease(part(t, 9.6, 10.4)) + ease(part(t, 9.95, 10.75))) / 2;
    const corner = ease(part(t, 10.75, 11.6)) * 35.3;
    const shoulder = ease(part(t, 11.3, 12)) * 9.2;
    sheetShadow.style.opacity = `calc(var(--ori-shade)*${(1 - lift * 0.3) * (1 - leave)})`;
    sheetShadow.style.transform = `translate3d(${10 + lift * 16}px,${14 + lift * 74}px,.6px) scale(${mix(1, 0.5, closed) * (1 + lift * 0.23)},${1 - lift * 0.12}) translate(-50%,-50%)`;
    sheetShadowShape.style.clipPath = `polygon(0 ${shoulder}%,50% 0,100% ${shoulder}%,100% ${100 - corner}%,50% 100%,0 ${100 - corner}%)`;

    if (folding) drawFolds(t, new DOMMatrix(world).multiply(new DOMMatrix(transform)));
  };

  const drawPen = (t: number) => {
    const writing = t > 7.1 && t < 9.5;
    show(pen, writing);
    if (!writing) return;
    const tip = stroke.getPointAtLength(strokeLength * ease(part(t, 7.65, 9.05)));
    const away = 1 - ease(part(t, 7.1, 7.62)) + ease(part(t, 9.08, 9.5));
    pen.style.opacity = String(1 - part(away, 0.5, 1));
    pen.style.transform = `translate3d(${tip.x - 260 + away * 160}px,${tip.y - 184 + away * 60}px,${11 + away * 120}px) rotateZ(38deg) rotateY(-34deg)`;
  };

  const draw = (t: number) => {
    // Caméra : elle plonge pour montrer l'épaisseur, s'approche de la signature, puis se redresse.
    const tilt = keys(t, [[0, 26], [4, 26], [5.6, 56], [6.6, 56], [7.6, 20], [9.6, 30], [11.2, 26], [12.6, 4]]);
    const spin = keys(t, [[0, -5], [4, -5], [5.6, -17], [6.6, -17], [7.6, -3], [9.6, -6], [12.6, 0]]);
    const zoom = keys(t, [[0, 1], [4.2, 1], [5.4, 1.02], [6.6, 1.02], [7.7, 1.07], [9.1, 1.07], [9.9, 1.04], [12.8, 1]]);
    const x = keys(t, [[6.7, 0], [7.7, -6], [9.1, -6], [9.9, 0]]);
    const y = keys(t, [[6.7, 0], [7.7, -50], [9.1, -50], [9.9, 0]]);
    const world = `scale(${scale * zoom}) rotateX(${tilt - look.y * 5}deg) rotateY(${look.x * 6}deg) rotateZ(${spin}deg) translate3d(${x}px,${y}px,0px)`;
    for (const el of worlds) el.style.transform = world;

    // Compression : les piles gonflent, puis se tassent d'un coup avec un léger rebond.
    const puff = keys(t, [[4.9, 0], [5.6, 1], [6, 1]]) * (1 - easeOut(part(t, 6, 6.22)));
    const settle = part(t, 6.22, 6.9);
    const squash = Math.sin(settle * Math.PI * 2) * (1 - settle) * 0.035;
    drawFiles(t, puff, squash);
    drawSheet(t, world, squash);
    drawPen(t);

    const index = CAPTIONS.filter(([start]) => t >= start).length - 1;
    if (index !== shownCaption) {
      shownCaption = index;
      caption.textContent = CAPTIONS[index][1];
      if (!calm.matches) {
        caption.animate(
          [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
          { duration: 320, easing: "ease-out" },
        );
      }
    }
  };

  /* ── Lecture : à l'arrêt en pause, hors écran et onglet masqué ─────────── */
  let time = calm.matches ? STILL : 0;
  let paused = calm.matches;
  let onScreen = false;
  let last = 0;
  let frame = 0;
  const loop = (now: number) => {
    time = (time + Math.min(0.05, Math.max(0, now - last) / 1000)) % DURATION;
    last = now;
    look.x += (pointer.x - look.x) * 0.07;
    look.y += (pointer.y - look.y) * 0.07;
    draw(time);
    frame = requestAnimationFrame(loop);
  };
  const update = () => {
    cancelAnimationFrame(frame);
    if (paused || !onScreen || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };

  const hero = root.closest<HTMLElement>(".ap-hero") ?? root;
  const resize = new ResizeObserver(() => {
    // Plafond : au-delà, le papier agrandi devient flou sur les très grands écrans.
    scale = Math.min(1.3, scene.clientWidth / 690, scene.clientHeight / 640);
    draw(time);
  });
  const intersection = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  });
  resize.observe(scene);
  intersection.observe(scene);
  hero.addEventListener("pointermove", onPointer);
  document.addEventListener("visibilitychange", update);

  return {
    setPaused(value: boolean) {
      paused = value;
      update();
    },
    stop() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      intersection.disconnect();
      hero.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", update);
    },
  };
}
