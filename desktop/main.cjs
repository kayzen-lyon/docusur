// DocuSûr pour Windows : la même application que le site, servie depuis les
// fichiers installés (dossier « app », copie de dist). Aucun serveur, aucune
// connexion nécessaire : les documents restent sur l'ordinateur.
const { app, BrowserWindow, Menu, protocol, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

const SCHEME = "app";
const HOST = "docusur";
const ORIGIN = `${SCHEME}://${HOST}`;
const ROOT = app.isPackaged
  ? path.join(process.resourcesPath, "app")
  : path.join(__dirname, "..", "dist");

// La même politique de sécurité que le site (public/_headers).
const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; script-src-attr 'none'; " +
  "worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "media-src 'self'; font-src 'self' data:; connect-src 'self' data: blob:; frame-src 'none'; " +
  "manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".gz": "application/gzip",
  ".pdf": "application/pdf",
};

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

async function readFirst(candidates) {
  for (const file of candidates) {
    try {
      return { file, body: await fs.readFile(file) };
    } catch { /* fichier suivant */ }
  }
  return null;
}

// Chaque page du site est prérendue (dist/<route>/index.html). Une adresse
// inconnue reçoit la coquille de l'application, qui affiche sa page 404.
async function serve(request) {
  const url = new URL(request.url);
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const target = path.normalize(path.join(ROOT, rel));
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
    return new Response("Interdit", { status: 403 });
  }
  const found = await readFirst(
    path.extname(rel)
      ? [target]
      : [path.join(target, "index.html"), `${target}.html`, path.join(ROOT, "app-shell.html")],
  );
  if (!found) return new Response("Introuvable", { status: 404 });
  const type = TYPES[path.extname(found.file).toLowerCase()] ?? "application/octet-stream";
  const headers = { "Content-Type": type };
  if (type.startsWith("text/html")) headers["Content-Security-Policy"] = CSP;
  return new Response(found.body, { headers });
}

function isInternal(url) {
  return url.startsWith(`${ORIGIN}/`) || url === ORIGIN;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 400,
    minHeight: 500,
    title: "DocuSûr",
    backgroundColor: "#ffffff",
    autoHideMenuBar: true,
    icon: path.join(ROOT, "icon-512.png"),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });

  // Liens externes (site, e-mail, code source) : navigateur par défaut.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternal(url)) return { action: "allow" };
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  // Un fichier lâché hors d'une zone de dépôt ne doit pas remplacer l'application.
  win.webContents.on("will-navigate", (event, url) => {
    if (isInternal(url)) return;
    event.preventDefault();
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
  });
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());

  win.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle(SCHEME, serve);
    // Aucune permission sensible (caméra, micro, position…) n'est utile.
    app.on("web-contents-created", (_e, contents) => {
      contents.session.setPermissionRequestHandler((_wc, permission, done) =>
        done(permission === "clipboard-sanitized-write" || permission === "fullscreen"),
      );
    });
    createWindow();
  });

  app.on("window-all-closed", () => app.quit());
}
