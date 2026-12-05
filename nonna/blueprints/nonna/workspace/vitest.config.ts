import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    exclude: ["**/node_modules/**", "blueprints/**", "out/**", "release/**", ".tmp/**"],
    environment: "node",
    pool: "forks",
    setupFiles: ["tests/setup.ts"],
  },
});
