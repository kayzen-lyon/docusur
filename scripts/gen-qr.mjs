// Génère les trois QR codes de la carte de contact (site, plan, avis) en SVG
// pour le site et en PNG 1024 px pour l'impression, ainsi que la vCard.
// Source des données : src/lib/contact-card.ts (Node lit le TypeScript).
// À relancer après tout changement de coordonnées : node scripts/gen-qr.mjs
import QRCode from 'qrcode';
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTACT_CARD, QR_PANELS, buildVcard } from '../src/lib/contact-card.ts';

const pub = join(process.cwd(), 'public');
const qrDir = join(pub, 'qr');
// Bleu nuit du logo : contraste de 14:1 sur blanc, lu par tous les lecteurs.
const DARK = '#1E2A3B';
const LIGHT = '#FFFFFF';

/**
 * SVG du QR code : un seul tracé, sans taille fixe (le conteneur décide),
 * `shape-rendering="crispEdges"` pour des modules nets à toute échelle.
 */
async function qrSvg(text) {
  const svg = await QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'Q',
    margin: 2,
    color: { dark: DARK, light: LIGHT },
  });
  return svg
    .replace(/\s(width|height)="\d+"/g, '')
    .replace('<svg ', '<svg role="img" preserveAspectRatio="xMidYMid meet" ')
    .replace(/\n/g, '');
}

async function main() {
  mkdirSync(qrDir, { recursive: true });
  for (const panel of QR_PANELS) {
    const svg = await qrSvg(panel.href);
    const titled = svg.replace(/(<svg[^>]*>)/, `$1<title>QR code : ${panel.description}</title>`);
    writeFileSync(join(qrDir, `${panel.id}.svg`), titled);
    await sharp(Buffer.from(svg), { density: 600 })
      .resize(1024, 1024, { kernel: 'nearest' })
      .png({ compressionLevel: 9, palette: true })
      .toFile(join(qrDir, `${panel.id}.png`));
  }
  writeFileSync(join(pub, CONTACT_CARD.vcardPath.replace(/^\//, '')), buildVcard());
  console.log(`QR codes (${QR_PANELS.map((panel) => panel.id).join(', ')}) et vCard générés.`);
}

main().catch((error) => {
  console.error('Génération des QR codes impossible :', error.message);
  process.exit(1);
});
