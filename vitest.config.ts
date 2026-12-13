import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  test: {
    // Deux projets de tests :
    //  - l'application : jsdom et src/test/setup.ts ;
    //  - les fonctions /api : Node pur, sans le fichier de préparation du
    //    navigateur (il suppose l'existence de `window`).
    projects: [
      {
        extends: true,
        test: {
          name: "app",
          environment: "jsdom",
          globals: true,
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.{test,spec}.{ts,tsx}"],
        },
      },
      {
        test: {
          name: "api",
          environment: "node",
          include: ["api/**/*.test.ts"],
        },
      },
    ],
  },
});
