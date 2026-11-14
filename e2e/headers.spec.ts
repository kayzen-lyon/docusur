import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

// `vite preview` rejoue les en-têtes de vercel.json : ce test vérifie donc,
// avant tout déploiement, que la politique publiée est bien celle attendue.
const vercel = JSON.parse(readFileSync(join(process.cwd(), "vercel.json"), "utf8")) as { headers: HeaderRule[] };
const published = vercel.headers.find((rule) => rule.source === "/(.*)")?.headers ?? [];

test("les en-têtes de sécurité de vercel.json sont servis sur chaque page", async ({ request }) => {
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

test("la politique de sécurité du contenu interdit scripts tiers, objets et encadrement", async ({ request }) => {
  const csp = (await request.get("/")).headers()["content-security-policy"];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  const scriptSrc = /script-src ([^;]+)/.exec(csp)?.[1] ?? "";
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc).not.toContain("'unsafe-eval'");
  expect(scriptSrc).not.toMatch(/https?:/);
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
