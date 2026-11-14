// Génère les icônes de l'application et l'image de partage, à la charte KAYZEN
// (navy #132944, or #F3BD49, terracotta #B7481F), à partir de SVG écrits ici.
// À relancer après toute modification : node scripts/gen-icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pub = join(process.cwd(), 'public');

const NAVY = '#132944';
const GOLD = '#F3BD49';
const TERRACOTTA = '#B7481F';

// Bouclier coché. `scale` réduit le motif pour la zone de sécurité des
// icônes masquables (le système peut rogner jusqu'à 20 % de chaque bord).
const shield = (scale = 1) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none" stroke="${GOLD}"
     stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
    <path d="M256 92 L384 140 V252 C384 338 330 396 256 424 C182 396 128 338 128 252 V140 Z"/>
    <path d="M200 258 L240 298 L316 214"/>
  </g>`;

const icon = ({ radius, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="${NAVY}"/>${shield(scale)}
</svg>`;

const ogImage = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="light" cx="88%" cy="0%" r="55%">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="warm" cx="0%" cy="100%" r="60%">
      <stop offset="0" stop-color="${TERRACOTTA}" stop-opacity="0.45"/>
      <stop offset="1" stop-color="${TERRACOTTA}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="${NAVY}"/>
  <rect width="1200" height="630" fill="url(#light)"/>
  <rect width="1200" height="630" fill="url(#warm)"/>
  <g transform="translate(80 84) scale(0.22)">
    <rect width="512" height="512" rx="112" fill="#ffffff" fill-opacity="0.08" stroke="#ffffff" stroke-opacity="0.18" stroke-width="6"/>
    ${shield(0.78)}
  </g>
  <g font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif">
    <text x="216" y="158" font-size="50" font-weight="800" fill="#ffffff">DocuS<tspan fill="${GOLD}">ûr</tspan></text>
    <text x="80" y="330" font-size="76" font-weight="800" fill="#ffffff" letter-spacing="-2">La boîte à outils documents</text>
    <text x="80" y="420" font-size="76" font-weight="800" fill="${GOLD}" letter-spacing="-2">qui n’envoie rien.</text>
    <text x="80" y="508" font-size="31" font-weight="400" fill="#ffffff" fill-opacity="0.78">PDF, images, Word, Excel, PowerPoint : tout se traite dans votre navigateur.</text>
    <text x="80" y="566" font-size="24" font-weight="700" fill="#ffffff" fill-opacity="0.6" letter-spacing="3">GRATUIT · SANS COMPTE · CONÇU À LYON PAR KAYZEN</text>
  </g>
</svg>`;

async function main() {
  const rounded = Buffer.from(icon({ radius: 112, scale: 1 }));
  const fullBleed = Buffer.from(icon({ radius: 0, scale: 1 }));
  const maskable = Buffer.from(icon({ radius: 0, scale: 0.72 }));

  writeFileSync(join(pub, 'favicon.svg'), icon({ radius: 112, scale: 1 }));
  await sharp(rounded).resize(32, 32).png().toFile(join(pub, 'favicon-32.png'));
  // favicon.ico : demandé d'office par certains navigateurs. Un fichier ICO
  // peut contenir une image PNG telle quelle, derrière un en-tête de 22 octets.
  const png48 = await sharp(rounded).resize(48, 48).png().toBuffer();
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); // type : icône
  header.writeUInt16LE(1, 4); // une image
  header.writeUInt8(48, 6); // largeur
  header.writeUInt8(48, 7); // hauteur
  header.writeUInt16LE(1, 10); // plans
  header.writeUInt16LE(32, 12); // bits par pixel
  header.writeUInt32LE(png48.length, 14);
  header.writeUInt32LE(22, 18); // position des données
  writeFileSync(join(pub, 'favicon.ico'), Buffer.concat([header, png48]));
  await sharp(rounded).resize(192, 192).png().toFile(join(pub, 'icon-192.png'));
  await sharp(rounded).resize(512, 512).png().toFile(join(pub, 'icon-512.png'));
  await sharp(maskable).resize(512, 512).png().toFile(join(pub, 'icon-maskable-512.png'));
  // iOS arrondit lui-même l'icône : fond plein, sans coins.
  await sharp(fullBleed).resize(180, 180).png().toFile(join(pub, 'apple-touch-icon.png'));
  await sharp(Buffer.from(ogImage)).jpeg({ quality: 88 }).toFile(join(pub, 'og-image.jpg'));
  console.log('Icônes et image de partage générées dans public/');
}
main();
