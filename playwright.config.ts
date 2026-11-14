import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout : ils s'exécutent sur le build de production servi
// par `vite preview`, avec les mêmes en-têtes de sécurité qu'en ligne.
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  // Un `test.only` oublié ne doit pas faire passer la CI en ne lançant qu'un test.
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    locale: "fr-FR",
  },
  webServer: {
    command: "npm run build && npm run preview -- --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
