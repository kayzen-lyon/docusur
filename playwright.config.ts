import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout : ils s'exécutent sur le build de production servi
// par `vite preview`, avec les mêmes en-têtes de sécurité qu'en ligne.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  webServer: {
    command: "npm run build && npm run preview -- --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
