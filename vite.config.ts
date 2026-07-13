import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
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
      includeAssets: ["favicon.ico", "apple-touch-icon.png", "robots.txt"],
      manifest: {
        name: "DocuSûr — Outils PDF souverains",
        short_name: "DocuSûr",
        description: "Suite PDF 100% locale : fusionner, compresser, convertir, signer, protéger. Zéro stockage, conforme RGPD.",
        theme_color: "#002347",
        background_color: "#002347",
        display: "standalone",
        lang: "fr",
        start_url: "/",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Precache le shell applicatif (JS/CSS/HTML). Les gros moteurs et données
        // OCR ne sont PAS precachés (trop lourds) mais mis en cache à la 1re utilisation.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // Les moteurs OCR/WASM lourds sont mis en cache à l'usage (runtimeCaching),
        // pas dans le precache du shell — sinon 28 Mo téléchargés à l'installation.
        globIgnores: ["tess/**", "tessdata/**", "**/*.wasm", "assets/pdf.worker*"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/assets\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\.(wasm|mjs)$/.test(url.pathname) || url.pathname.startsWith("/tess") || url.pathname.startsWith("/tessdata"),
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
