import { defineConfig } from "@playwright/test";

// E2E del tablero web: compila en modo mock (sin Supabase, sin red) y lo sirve en :4173.
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /web\..+\.spec\.ts$/,
  testIgnore: "**/blueprints/**",
  outputDir: ".tmp/playwright/web",
  timeout: 30_000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4173",
    viewport: { width: 390, height: 844 },
  },
  projects: [{ name: "chromium-movil", use: { browserName: "chromium" } }],
  webServer: {
    command: "pnpm web:build:mock && pnpm web:preview:mock",
    url: "http://localhost:4173",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
