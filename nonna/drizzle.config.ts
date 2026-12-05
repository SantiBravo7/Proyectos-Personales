import { defineConfig } from "drizzle-kit";

// Solo genera SQL a partir del esquema: no se conecta a ninguna base y no lee variables de entorno.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/main/db/schema.ts",
  out: "./drizzle",
});
