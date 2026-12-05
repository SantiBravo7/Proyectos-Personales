import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Tablero web. "--mode mock" compila con datos de prueba en .tmp/web-mock (solo para pruebas e2e);
// el modo normal compila a dist-web, que es lo único que se publica en Cloudflare.
// Vite carga VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY desde .env en la raíz (envDir).
export default defineConfig(({ mode }) => ({
  root: resolve("web"),
  envDir: resolve("."),
  plugins: [react(), tailwindcss()],
  define: {
    __NONNA_MOCK__: JSON.stringify(mode === "mock"),
  },
  build: {
    outDir: mode === "mock" ? resolve(".tmp/web-mock") : resolve("dist-web"),
    emptyOutDir: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
}));
