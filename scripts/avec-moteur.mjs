// Lance une commande (tauri, cargo…) avec ce qu'exige la compilation de MuPDF :
//   node scripts/avec-moteur.mjs tauri build
// Il faut libclang, qui n'est pas fourni avec Visual Studio Build Tools. S'il
// n'est pas installé, le paquet Python officiel est placé dans src-tauri/.outils
// (80 Mo, ignoré par git, supprimable).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const OUTILS = path.resolve("src-tauri/.outils");
const EN_TETE = path.resolve("src-tauri/crates/moteur/bindgen.h").replaceAll("\\", "/");

function dossierLibclang() {
  const connus = [
    process.env.LIBCLANG_PATH,
    "C:\\Program Files\\LLVM\\bin",
    path.join(OUTILS, "clang", "native"),
  ];
  const trouve = connus.find((d) => d && existsSync(path.join(d, "libclang.dll")));
  if (trouve) return trouve;
  console.warn("Installation de libclang dans src-tauri/.outils…");
  execFileSync("python", ["-m", "pip", "install", "--quiet", "--target", OUTILS, "libclang==18.1.1"], { stdio: "inherit" });
  return path.join(OUTILS, "clang", "native");
}

const [commande, ...suite] = process.argv.slice(2);
if (!commande) {
  console.error("Usage : node scripts/avec-moteur.mjs <commande> [arguments]");
  process.exit(2);
}
const { status } = spawnSync(commande, suite.map((a) => (/\s/.test(a) ? `"${a}"` : a)), {
  stdio: "inherit",
  // Sous Windows, « tauri » est un fichier .cmd.
  shell: true,
  env: {
    ...process.env,
    LIBCLANG_PATH: dossierLibclang(),
    BINDGEN_EXTRA_CLANG_ARGS: `-include "${EN_TETE}"`,
  },
});
process.exit(status ?? 1);
