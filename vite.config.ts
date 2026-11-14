import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { readFileSync } from "node:fs";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// `vite preview` applique les mêmes en-têtes de sécurité que la production
// (vercel.json) : une politique de sécurité du contenu trop stricte se voit
// ainsi en local, avant le déploiement, et non chez les utilisateurs.
const vercelConfig = JSON.parse(readFileSync(path.resolve(__dirname, "vercel.json"), "utf8")) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const securityHeaders = Object.fromEntries(
  (vercelConfig.headers.find((rule) => rule.source === "/(.*)")?.headers ?? []).map((h) => [h.key, h.value]),
);

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  preview: {
    headers: securityHeaders,
  },
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.svg", "favicon-32.png", "apple-touch-icon.png", "robots.txt"],
      manifest: {
        name: "DocuSûr — Boîte à outils documents",
        short_name: "DocuSûr",
        description: "PDF, images, Word, Excel, PowerPoint : fusionner, convertir, compresser, numériser, protéger. Tout se traite sur votre appareil.",
        theme_color: "#132944",
        background_color: "#ffffff",
        display: "standalone",
        lang: "fr",
        id: "/",
        scope: "/",
        start_url: "/",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Precache le shell applicatif (JS/CSS/HTML). Les gros moteurs et données
        // OCR ne sont PAS precachés (trop lourds) mais mis en cache à la 1re utilisation.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // Les moteurs OCR/WASM lourds sont mis en cache à l'usage (runtimeCaching),
        // pas dans le precache du shell — sinon 28 Mo téléchargés à l'installation.
        // Les polices DejaVu (1,4 Mo) ne servent qu'aux conversions texte vers PDF :
        // elles sont mises en cache à la première utilisation, pas à l'installation.
        // Même logique pour les bibliothèques lourdes propres à un seul outil
        // (HEIC, tableurs, PowerPoint, QR code) : inutile de les imposer à
        // l'installation ; leur nom haché permet un cache définitif à l'usage.
        globIgnores: [
          "tess/**", "tessdata/**", "**/*.wasm", "assets/pdf.worker*", "fonts/DejaVu*", "og-image.jpg",
          "assets/heic2any*", "assets/xlsx*", "assets/pptxgen*", "assets/jsQR*",
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: "/index.html",
        // Ces adresses sont de vrais fichiers : le service worker ne doit pas
        // répondre par la page d'accueil à leur place.
        navigateFallbackDenylist: [/^\/assets\//, /^\/tess/, /^\/fonts\//, /^\/sitemap\.xml$/, /^\/robots\.txt$/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\.(wasm|mjs)$/.test(url.pathname) || url.pathname.startsWith("/tess") || url.pathname.startsWith("/tessdata") || url.pathname.startsWith("/fonts/DejaVu") || /^\/assets\/(heic2any|xlsx|pptxgen|jsQR)/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "docusur-engines",
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    // mupdf/qpdf chargent leur .wasm dynamiquement — laisser Vite les exclure du pré-bundling
    exclude: ["mupdf"],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          "pdf-lib": ["pdf-lib"],
          "xlsx": ["xlsx"],
        },
      },
    },
    chunkSizeWarningLimit: 2000,
  },
}));
