import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { VitePWA } from "vite-plugin-pwa";
import { renderShell } from "./src/lib/seo/html.ts";

// `vite preview` applique les mêmes en-têtes de sécurité que la production
// (vercel.json) : une politique de sécurité du contenu trop stricte se voit
// ainsi en local, avant le déploiement, et non chez les utilisateurs.
const vercelConfig = JSON.parse(readFileSync(path.resolve(__dirname, "vercel.json"), "utf8")) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
//
// Deux écarts assumés, parce que l'aperçu local est servi en HTTP simple :
// `Strict-Transport-Security` n'a de sens qu'en HTTPS, et la directive
// `upgrade-insecure-requests` ferait réclamer en HTTPS, selon le navigateur,
// des fichiers que `localhost` ne sert qu'en HTTP.
const securityHeaders = Object.fromEntries(
  (vercelConfig.headers.find((rule) => rule.source === "/((?!heic-frame).*)")?.headers ?? [])
    .filter((h) => h.key !== "Strict-Transport-Security")
    .map((h) => [h.key, h.key === "Content-Security-Policy" ? h.value.replace(/;\s*upgrade-insecure-requests/, "") : h.value]),
);

/**
 * Empreinte des fichiers servis sous un nom stable (moteurs et données OCR,
 * polices DejaVu). Leur nom ne change pas d'une version à l'autre : c'est
 * cette empreinte, placée dans le nom du cache, qui force les navigateurs à
 * les retélécharger quand leur contenu change.
 */
function stableAssetsFingerprint(): string {
  const hash = createHash("sha256");
  for (const folder of ["public/tess", "public/tessdata", "public/fonts"]) {
    const absolute = path.resolve(__dirname, folder);
    if (!existsSync(absolute)) continue;
    for (const name of readdirSync(absolute).sort()) {
      if (folder === "public/fonts" && !name.startsWith("DejaVu")) continue;
      hash.update(`${folder}/${name}:${statSync(path.join(absolute, name)).size};`);
    }
  }
  return hash.digest("hex").slice(0, 8);
}

const OCR_CACHE = `docusur-ocr-${stableAssetsFingerprint()}`;
const ASSETS_CACHE = "docusur-assets";
const SHELL_FILE = "app-shell.html";
const SW_CLEANUP_FILE = "sw-cleanup.js";

/**
 * Deux fichiers ajoutés au build, avant que le service worker soit généré :
 *
 *  - `app-shell.html` : copie de la page produite par Vite, `#root` vide.
 *    C'est elle que le service worker sert pour toute navigation. Les pages
 *    prérendues (scripts/prerender.mjs) sont écrites ensuite et ne sont pas
 *    précachées : leur contenu peut changer sans invalider le cache, et une
 *    application installée n'affiche jamais le contenu statique d'une autre
 *    page avant de démarrer.
 *  - `sw-cleanup.js` : supprime, à l'activation d'un nouveau service worker,
 *    les caches `docusur-*` d'anciennes versions (Workbox ne nettoie que son
 *    précache).
 */
function docusurBuildFiles(): Plugin {
  let outDir = "dist";
  return {
    name: "docusur-build-files",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    generateBundle() {
      const keep = JSON.stringify([OCR_CACHE, ASSETS_CACHE]);
      this.emitFile({
        type: "asset",
        fileName: SW_CLEANUP_FILE,
        source: [
          "// Généré par vite.config.ts — supprime les caches d'anciennes versions.",
          `const KEEP = ${keep};`,
          'self.addEventListener("activate", (event) => {',
          "  event.waitUntil(",
          "    caches.keys().then((names) =>",
          '      Promise.all(names.filter((name) => name.startsWith("docusur-") && !KEEP.includes(name)).map((name) => caches.delete(name))),',
          "    ),",
          "  );",
          "});",
          "",
        ].join("\n"),
      });
    },
    writeBundle() {
      const index = path.join(outDir, "index.html");
      writeFileSync(path.join(outDir, SHELL_FILE), renderShell(readFileSync(index, "utf8")));
    },
  };
}

/**
 * Refuse de mettre en cache une réponse HTML à la place d'un moteur ou d'une
 * donnée : si le serveur répondait un jour par une page à une adresse en
 * `.wasm` ou `.traineddata`, elle resterait servie depuis le cache pendant
 * des semaines. La fonction est recopiée telle quelle dans le service
 * worker : elle ne doit dépendre d'aucune variable extérieure.
 */
const refuseHtmlResponses = {
  cacheWillUpdate: async ({ response }: { response: Response }) => {
    if (!response || response.status !== 200) return null;
    const contentType = response.headers.get("content-type") || "";
    return contentType.includes("text/html") ? null : response;
  },
};

/**
 * `vite preview` ne sert `dist/<route>/index.html` que si l'adresse finit par
 * `/` : sans barre finale, chaque route prérendue recevait l'accueil. En
 * production, Cloudflare sert la page prérendue à l'adresse sans barre finale
 * (`html_handling: "drop-trailing-slash"` dans wrangler.jsonc) : l'aperçu fait
 * de même.
 */
function previewPrerenderedRoutes(): Plugin {
  return {
    name: "docusur-preview-prerendered-routes",
    configurePreviewServer(server) {
      const outDir = path.resolve(server.config.root, server.config.build.outDir);
      server.middlewares.use((req, _res, next) => {
        const [pathname, query] = (req.url ?? "").split("?");
        if (pathname && pathname !== "/" && !pathname.endsWith("/") && !path.extname(pathname)) {
          let decoded: string;
          try {
            decoded = decodeURIComponent(pathname);
          } catch {
            return next();
          }
          if (existsSync(path.join(outDir, decoded, "index.html"))) {
            req.url = `${pathname}/index.html${query === undefined ? "" : `?${query}`}`;
          }
        }
        next();
      });
    },
  };
}

const NINETY_DAYS = 60 * 60 * 24 * 90;

// https://vitejs.dev/config/
/**
 * Les pages sont prérendues : le HTML et la feuille de style suffisent au premier affichage.
 * En priorité basse, le JavaScript ne leur dispute plus le réseau au chargement.
 */
function scriptsEnPrioriteBasse(): Plugin {
  return {
    name: "scripts-en-priorite-basse",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html.replace(/<(script type="module"|link rel="modulepreload")(?![^>]*fetchpriority)/g, '<$1 fetchpriority="low"'),
    },
  };
}

export default defineConfig({
  preview: {
    headers: securityHeaders,
  },
  server: {
    // Fichiers de compilation Rust, verrouillés pendant la fabrication.
    watch: { ignored: ["**/src-tauri/**"] },
    // `localhost` et non `::` : le serveur de développement n'a pas à être
    // joignable depuis le réseau local.
    host: "localhost",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    docusurBuildFiles(),
    previewPrerenderedRoutes(),
    scriptsEnPrioriteBasse(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.ico", "favicon-32.png", "apple-touch-icon.png", "brand/embleme-96.webp", "robots.txt"],
      manifest: {
        name: "DocuSûr — Boîte à outils documents",
        short_name: "DocuSûr",
        description: "PDF, images, Word, Excel, PowerPoint : fusionner, convertir, compresser, numériser, protéger. Tout se traite sur votre appareil.",
        theme_color: "#132944",
        background_color: "#ffffff",
        display: "standalone",
        display_override: ["standalone", "minimal-ui"],
        orientation: "any",
        lang: "fr",
        dir: "ltr",
        id: "/",
        scope: "/",
        start_url: "/",
        categories: ["productivity", "utilities"],
        // Un raccourci ouvre toujours une nouvelle fenêtre : en réutiliser une
        // ferait perdre le document en cours de traitement dans celle-ci.
        launch_handler: { client_mode: ["navigate-new", "auto"] },
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        // Raccourcis du menu de l'application installée. `check-prerender`
        // vérifie que chacun mène à une page d'outil existante.
        // Ni `file_handlers` ni `share_target` : l'application n'a pas de code
        // pour recevoir un fichier au lancement, les déclarer serait mentir.
        shortcuts: [
          { name: "Fusionner PDF", url: "/outils/fusionner", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Compresser PDF", url: "/outils/compresser", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "PDF en JPG", url: "/outils/pdf-jpg", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Protéger PDF", url: "/outils/proteger", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
        ],
      },
      workbox: {
        // Precache : le code de l'application, ses styles, ses icônes, et la
        // coquille HTML. Les pages prérendues (une par route) ne le sont pas :
        // hors connexion, toute navigation reçoit la coquille, puis React
        // affiche la page — les chunks de chaque page sont, eux, précachés.
        globPatterns: ["**/*.{js,css,ico,png,svg,woff2}", SHELL_FILE],
        // Les moteurs OCR/WASM lourds sont mis en cache à l'usage (runtimeCaching),
        // pas dans le precache du shell — sinon 28 Mo téléchargés à l'installation.
        // Les polices DejaVu (1,4 Mo) ne servent qu'aux conversions texte vers PDF :
        // elles sont mises en cache à la première utilisation, pas à l'installation.
        // Même logique pour les bibliothèques lourdes propres à un seul outil
        // (HEIC, tableurs, PowerPoint, QR code) : inutile de les imposer à
        // l'installation ; leur nom haché permet un cache définitif à l'usage.
        globIgnores: [
          "tess/**", "tessdata/**", "**/*.wasm", "assets/pdf.worker*", "fonts/DejaVu*", "og-image.jpg",
          "assets/heic2any*", "heic-frame/**", "assets/xlsx*", "assets/pptxgen*", "assets/jsQR*",
          SW_CLEANUP_FILE, "placeholder.svg",
        ],
        // Le plus gros fichier précaché pèse environ 700 ko : au-delà de
        // 1,5 Mo, un fichier ne doit pas entrer dans le précache par mégarde.
        maximumFileSizeToCacheInBytes: 1.5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        importScripts: [SW_CLEANUP_FILE],
        navigateFallback: `/${SHELL_FILE}`,
        // Ces adresses sont de vrais fichiers : le service worker ne doit pas
        // répondre par la coquille à leur place. La dernière règle couvre tout
        // chemin terminé par une extension (sitemap.xml, robots.txt, llms.txt…) ;
        // aucune route de l'application n'en porte.
        navigateFallbackDenylist: [
          /^\/api\//, /^\/heic-frame/, /^\/assets\//, /^\/tess/, /^\/fonts\//, /^\/\.well-known\//, /\/[^/]+\.[a-z0-9]+$/i,
        ],
        runtimeCaching: [
          {
            // Fichiers à nom stable : le nom du cache porte leur empreinte.
            urlPattern: ({ url }) => url.pathname.startsWith("/tess/") || url.pathname.startsWith("/tessdata/") || url.pathname.startsWith("/fonts/DejaVu"),
            handler: "CacheFirst",
            options: {
              cacheName: OCR_CACHE,
              expiration: { maxEntries: 24, maxAgeSeconds: NINETY_DAYS },
              cacheableResponse: { statuses: [200] },
              plugins: [refuseHtmlResponses],
            },
          },
          {
            // Fichiers à nom haché (moteurs WebAssembly, bibliothèques lourdes) :
            // un nom, un contenu — le cache peut les garder indéfiniment.
            urlPattern: ({ url }) => /\.(wasm|mjs)$/.test(url.pathname) || /^\/assets\/(heic2any|xlsx|pptxgen|jsQR)/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: ASSETS_CACHE,
              expiration: { maxEntries: 40, maxAgeSeconds: NINETY_DAYS },
              cacheableResponse: { statuses: [200] },
              plugins: [refuseHtmlResponses],
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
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
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          // Animation et primitives d'interface : elles changent rarement, alors
          // que le code de l'application change à chaque version. Isolées, elles
          // restent en cache chez l'utilisateur d'un déploiement à l'autre.
          // Mesuré le 14/11/2026 : chunk d'entrée 114,1 → 50,7 ko gzip, pour un
          // JavaScript initial total inchangé (166,7 → 166,4 ko gzip).
          "ui-vendor": ["framer-motion", "@radix-ui/react-dialog", "@radix-ui/react-progress", "@radix-ui/react-tooltip"],          "pdf-lib": ["pdf-lib"],
          "xlsx": ["xlsx"],
        },
      },
    },
    chunkSizeWarningLimit: 2000,
  },
});
