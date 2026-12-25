import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Le site est servi par Cloudflare avec public/_headers ; `vite preview` rejoue
// vercel.json. Comparer les deux vérifie, avant tout déploiement, que la
// politique testée est bien celle qui est publiée.
const lines = readFileSync(join(process.cwd(), "public/_headers"), "utf8").split(/\r?\n/);
const start = lines.indexOf("/*") + 1;
const published = lines.slice(start, lines.indexOf("", start)).map((line) => {
  const separator = line.indexOf(":");
  return { key: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() };
});

test("les en-têtes de sécurité publiés sont servis sur chaque page", async ({ request }) => {
  expect(published.length).toBeGreaterThan(5);
  for (const path of ["/", "/outils/fusionner", "/cette-page-n-existe-pas"]) {
    const headers = (await request.get(path)).headers();
    for (const { key, value } of published) {
      // Sans objet sur un aperçu local en HTTP simple (voir vite.config.ts).
      if (key === "Strict-Transport-Security") continue;
      const expected = key === "Content-Security-Policy" ? value.replace(/;\s*upgrade-insecure-requests/, "") : value;
      expect(headers[key.toLowerCase()], `${key} sur ${path}`).toBe(expected);
    }
  }
});

test("la politique de sécurité du contenu n'admet que le script du compte, ni objets ni encadrement", async ({ request }) => {
  const csp = (await request.get("/")).headers()["content-security-policy"];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  const scriptSrc = /script-src ([^;]+)/.exec(csp)?.[1] ?? "";
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc).not.toContain("'unsafe-eval'");
  expect(scriptSrc.match(/https?:\S+/g)).toEqual(["https://compte.kayzen-lyon.com"]);
});

test("la politique publiée garde HSTS et upgrade-insecure-requests pour la production", () => {
  const byKey = Object.fromEntries(published.map((header) => [header.key, header.value]));
  expect(byKey["Strict-Transport-Security"]).toMatch(/max-age=\d{8}/);
  expect(byKey["Content-Security-Policy"]).toContain("upgrade-insecure-requests");
  expect(byKey["X-Frame-Options"]).toBe("DENY");
  expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
});

test("le manifeste de l'application installable est cohérent", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.lang).toBe("fr");
  expect(manifest.start_url).toBe("/");
  expect(manifest.shortcuts).toHaveLength(4);
  for (const shortcut of manifest.shortcuts as { url: string }[]) {
    expect((await request.get(shortcut.url)).status(), shortcut.url).toBe(200);
  }
});
