import { defineConfig } from "@playwright/test";

// E2E de escritorio: maneja la app Electron ya compilada (pnpm build) con _electron.launch.
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /desktop\..+\.spec\.ts$/,
  testIgnore: "**/blueprints/**",
  outputDir: ".tmp/playwright/desktop",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: "list",
});
