import { defineWorkspace } from "vitest/config";

// Deux projets de tests :
//  - l'application (vitest.config.ts) : jsdom et src/test/setup.ts ;
//  - les fonctions /api : Node pur, sans le fichier de préparation du
//    navigateur (il suppose l'existence de `window`).
export default defineWorkspace([
  "./vitest.config.ts",
  {
    test: {
      name: "api",
      environment: "node",
      include: ["api/**/*.test.ts"],
    },
  },
]);
