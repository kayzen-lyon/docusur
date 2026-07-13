// Génère les icônes PWA (maskable) à partir d'un SVG DocuSûr : bouclier + éclair.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pub = join(process.cwd(), 'public');

// Fond navy plein bord à bord (safe-zone maskable), éclair rouge, monogramme.
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#002347"/>
  <path d="M256 96 L360 140 L360 250 C360 330 312 388 256 416 C200 388 152 330 152 250 L152 140 Z"
        fill="none" stroke="#2f6fd0" stroke-width="18" stroke-linejoin="round"/>
  <path d="M272 176 L212 278 L252 278 L240 344 L306 236 L262 236 Z" fill="#e23b42"/>
</svg>`;

async function main() {
  const buf512 = Buffer.from(svg(512));
  await sharp(buf512).resize(192, 192).png().toFile(join(pub, 'icon-192.png'));
  await sharp(buf512).resize(512, 512).png().toFile(join(pub, 'icon-512.png'));
  // apple-touch-icon avec léger padding géré par le fond plein
  await sharp(buf512).resize(180, 180).png().toFile(join(pub, 'apple-touch-icon.png'));
  console.log('Icônes PWA générées dans public/');
}
main();
