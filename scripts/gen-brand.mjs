// Génère, à partir du logo source (brand/logo-source.jpeg), tous les fichiers
// de marque : logos détourés (WebP et PNG), favicons, icônes d'application et
// images de partage pour les réseaux sociaux.
// À relancer après tout changement de logo : node scripts/gen-brand.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const pub = join(root, 'public');
const brand = join(pub, 'brand');
const SOURCE = join(root, 'brand', 'logo-source.jpeg');

const NAVY = '#243044';
const ORANGE = '#C9531F';
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** Remplace le fond clair du JPEG par de la transparence, bords adoucis. */
async function removeBackground() {
  const { data, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // Distance au blanc : le fond (≈ 245–255) devient transparent.
    const distance = 255 - Math.min(r, g, b);
    const alpha = Math.max(0, Math.min(1, (distance - 14) / 46));
    if (alpha === 0) continue;
    // Retire la part de blanc mêlée aux pixels de bord.
    const unmix = (c) => Math.max(0, Math.min(255, Math.round((c - (1 - alpha) * 255) / alpha)));
    out[o] = unmix(r);
    out[o + 1] = unmix(g);
    out[o + 2] = unmix(b);
    out[o + 3] = Math.round(alpha * 255);
  }
  return { data: out, width, height };
}

/** Repère l'emblème (bloc du haut) et le logo complet (emblème + nom). */
function findBoxes({ data, width, height }) {
  const rowHasInk = new Array(height).fill(false);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 128) {
        rowHasInk[y] = true;
        break;
      }
    }
  }
  const bands = [];
  let start = -1;
  for (let y = 0; y <= height; y++) {
    if (y < height && rowHasInk[y]) {
      if (start < 0) start = y;
    } else if (start >= 0) {
      if (y - start > 20) bands.push([start, y - 1]);
      start = -1;
    }
  }
  if (bands.length < 2) throw new Error(`Logo non reconnu : ${bands.length} bloc(s) trouvé(s), 2 attendus.`);
  const columns = (top, bottom) => {
    let left = width;
    let right = 0;
    for (let y = top; y <= bottom; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 128) {
          if (x < left) left = x;
          if (x > right) right = x;
        }
      }
    }
    return { left, top, width: right - left + 1, height: bottom - top + 1 };
  };
  const emblemBand = bands[0];
  const lastBand = bands[bands.length - 1];
  return { emblem: columns(emblemBand[0], emblemBand[1]), full: columns(emblemBand[0], lastBand[1]) };
}

/** Pose une image détourée au centre d'un carré, avec une marge relative. */
async function onSquare(image, size, { background = CLEAR, fill = 0.8, radius = 0 } = {}) {
  const inner = Math.round(size * fill);
  const resized = await sharp(image).resize(inner, inner, { fit: 'contain', background: CLEAR }).png().toBuffer();
  const layers = [];
  if (background !== CLEAR && radius > 0) {
    const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${Math.round(size * radius)}" fill="#ffffff"/></svg>`;
    layers.push({ input: Buffer.from(tile) });
  }
  layers.push({ input: resized, gravity: 'centre' });
  const base = radius > 0 ? CLEAR : background;
  return sharp({ create: { width: size, height: size, channels: 4, background: base } }).composite(layers).png().toBuffer();
}

/** Fichier ICO contenant plusieurs PNG (16, 32 et 48 pixels). */
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const { size, buffer } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buffer.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.buffer)]);
}

const shareBackground = (width, height) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <radialGradient id="halo" cx="50%" cy="45%" r="65%">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#EEF3F6"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#halo)"/>
  <rect y="${height - 14}" width="${width}" height="14" fill="${ORANGE}"/>
</svg>`;

const FONT = `font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif"`;

async function shareLandscape(fullLogo) {
  const width = 1200;
  const height = 630;
  const logo = await sharp(fullLogo).resize(400, 400, { fit: 'contain', background: CLEAR }).png().toBuffer();
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ${FONT}>
    <rect x="520" y="150" width="3" height="316" fill="${NAVY}" fill-opacity="0.12"/>
    <text x="570" y="236" font-size="56" font-weight="800" fill="${NAVY}" letter-spacing="-1.5">La boîte à outils</text>
    <text x="570" y="304" font-size="56" font-weight="800" fill="${NAVY}" letter-spacing="-1.5">pour vos documents,</text>
    <text x="570" y="372" font-size="56" font-weight="800" fill="${ORANGE}" letter-spacing="-1.5">qui n’envoie rien.</text>
    <text x="570" y="434" font-size="25" font-weight="400" fill="${NAVY}" fill-opacity="0.8">PDF, images, Word, Excel, PowerPoint :</text>
    <text x="570" y="468" font-size="25" font-weight="400" fill="${NAVY}" fill-opacity="0.8">tout se traite dans votre navigateur.</text>
    <text x="570" y="548" font-size="19" font-weight="700" fill="${NAVY}" fill-opacity="0.55" letter-spacing="2.5">CONÇU À LYON PAR KAYZEN</text>
  </svg>`;
  return sharp(Buffer.from(shareBackground(width, height)))
    .composite([
      { input: logo, left: 70, top: 108 },
      { input: Buffer.from(text), left: 0, top: 0 },
    ])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

async function shareSquare(fullLogo) {
  const size = 1200;
  const logo = await sharp(fullLogo).resize(640, 640, { fit: 'contain', background: CLEAR }).png().toBuffer();
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ${FONT} text-anchor="middle">
    <text x="600" y="900" font-size="54" font-weight="800" fill="${NAVY}" letter-spacing="-1.5">La boîte à outils pour vos documents,</text>
    <text x="600" y="970" font-size="54" font-weight="800" fill="${ORANGE}" letter-spacing="-1.5">qui n’envoie rien.</text>
    <text x="600" y="1050" font-size="28" font-weight="400" fill="${NAVY}" fill-opacity="0.8">PDF, images, Word, Excel, PowerPoint — dans votre navigateur.</text>
    <text x="600" y="1120" font-size="20" font-weight="700" fill="${NAVY}" fill-opacity="0.55" letter-spacing="2.5">CONÇU À LYON PAR KAYZEN</text>
  </svg>`;
  return sharp(Buffer.from(shareBackground(size, size)))
    .composite([
      { input: logo, left: 280, top: 130 },
      { input: Buffer.from(text), left: 0, top: 0 },
    ])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

async function main() {
  mkdirSync(brand, { recursive: true });
  const cutout = await removeBackground();
  const boxes = findBoxes(cutout);
  const raw = { raw: { width: cutout.width, height: cutout.height, channels: 4 } };
  const emblem = await sharp(cutout.data, raw).extract(boxes.emblem).png().toBuffer();
  const full = await sharp(cutout.data, raw).extract(boxes.full).png().toBuffer();

  // Logos détourés : WebP pour le site, PNG pour les usages hors site.
  // AVIF en premier choix (≈ 30 % plus léger), WebP en repli : <picture> choisit.
  for (const width of [1200, 600, 300]) {
    const resized = sharp(full).resize({ width });
    await resized.clone().webp({ quality: 92, alphaQuality: 100 }).toFile(join(brand, `logo-docusur-${width}.webp`));
    await resized.clone().avif({ quality: 70, effort: 6 }).toFile(join(brand, `logo-docusur-${width}.avif`));
  }
  await sharp(full).resize({ width: 1200 }).png().toFile(join(brand, 'logo-docusur.png'));
  for (const size of [512, 192, 144, 96, 64, 48]) {
    const square = await onSquare(emblem, size, { fill: 1 });
    await sharp(square).webp({ quality: 92, alphaQuality: 100 }).toFile(join(brand, `embleme-${size}.webp`));
    await sharp(square).avif({ quality: 72, effort: 6 }).toFile(join(brand, `embleme-${size}.avif`));
  }
  writeFileSync(join(brand, 'embleme.png'), await onSquare(emblem, 512, { fill: 1 }));
  // Logo sur fond blanc, pour les annuaires et profils qui refusent la transparence.
  await sharp(await onSquare(full, 1200, { background: WHITE, fill: 0.72 }))
    .webp({ quality: 92 })
    .toFile(join(brand, 'logo-docusur-fond-blanc.webp'));

  // Favicons : emblème sur pastille blanche arrondie, lisible sur onglet clair ou sombre.
  const favicon = (size) => onSquare(emblem, size, { background: WHITE, fill: 0.78, radius: 0.22 });
  const ico = [];
  for (const size of [16, 32, 48, 96]) {
    const buffer = await favicon(size);
    writeFileSync(join(pub, `favicon-${size}.png`), buffer);
    if (size <= 48) ico.push({ size, buffer });
  }
  writeFileSync(join(pub, 'favicon.ico'), buildIco(ico));

  // Icônes d'application (fond blanc plein : iOS et Android arrondissent eux-mêmes).
  writeFileSync(join(pub, 'apple-touch-icon.png'), await onSquare(emblem, 180, { background: WHITE, fill: 0.7 }));
  writeFileSync(join(pub, 'icon-192.png'), await onSquare(emblem, 192, { background: WHITE, fill: 0.74 }));
  writeFileSync(join(pub, 'icon-512.png'), await onSquare(emblem, 512, { background: WHITE, fill: 0.74 }));
  // Icône masquable : motif réduit pour rester dans la zone de sécurité.
  writeFileSync(join(pub, 'icon-maskable-512.png'), await onSquare(emblem, 512, { background: WHITE, fill: 0.56 }));
  writeFileSync(join(pub, 'mstile-150.png'), await onSquare(emblem, 150, { background: WHITE, fill: 0.66 }));

  // Images de partage : paysage (Facebook, LinkedIn, X) et carrée (WhatsApp, Instagram).
  writeFileSync(join(pub, 'og-image.jpg'), await shareLandscape(full));
  writeFileSync(join(pub, 'og-image-carre.jpg'), await shareSquare(full));

  console.log(`Marque générée. Emblème ${boxes.emblem.width}×${boxes.emblem.height}, logo ${boxes.full.width}×${boxes.full.height}.`);
}

main().catch((error) => {
  console.error('Génération de la marque impossible :', error.message);
  process.exit(1);
});
