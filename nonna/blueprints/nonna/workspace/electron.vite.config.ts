import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

// Salidas fijas (ver blueprint §19.6, reconciliación de valores):
// out/main/index.js (ESM) · out/preload/index.cjs (CJS, preload con sandbox)
// out/renderer/index.html
export default defineConfig({
  main: {
    build: {
      outDir: "out/main",
      rollupOptions: {
        input: { index: resolve("src/main/index.ts") },
        external: ["better-sqlite3"],
        output: { format: "es", entryFileNames: "[name].js" },
      },
    },
  },
  preload: {
    build: {
      outDir: "out/preload",
      rollupOptions: {
        input: { index: resolve("src/preload/index.ts") },
        output: { format: "cjs", entryFileNames: "[name].cjs" },
      },
    },
  },
  renderer: {
    root: "src/renderer",
    plugins: [react(), tailwindcss()],
    build: {
      outDir: resolve("out/renderer"),
      rollupOptions: {
        input: { index: resolve("src/renderer/index.html") },
      },
    },
  },
});
