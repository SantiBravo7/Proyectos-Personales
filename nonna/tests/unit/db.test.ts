import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../../src/main/db/client.ts";
import * as schema from "../../src/main/db/schema.ts";

// Cada tabla exportada por el esquema, sin lista a mano (si se agrega una, entra sola).
const TABLES = (Object.values(schema) as unknown[]).filter((value): value is SQLiteTable =>
  is(value, SQLiteTable),
);

const NOW = "2026-12-05T12:00:00.000Z";

describe("base local", () => {
  it("crea cada tabla del esquema con exactamente sus columnas", () => {
    expect(TABLES.length).toBeGreaterThan(0);
    const { sqlite, close } = openDatabase(":memory:", "drizzle");
    try {
      for (const table of TABLES) {
        const config = getTableConfig(table);
        const declared = config.columns.map((column) => column.name).sort();
        const real = (
          sqlite.prepare("select name from pragma_table_info(?)").all(config.name) as {
            name: string;
          }[]
        )
          .map((row) => row.name)
          .sort();
        expect(real, config.name).toEqual(declared);
      }
    } finally {
      close();
    }
  });

  it("rechaza una comanda que apunta a una sesión inexistente", () => {
    const { sqlite, close } = openDatabase(":memory:", "drizzle");
    try {
      expect(sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
      const insert = sqlite.prepare(
        "insert into comandas (id, session_id, number, business_date, created_at, payment_method, total_cents, updated_at) values (?, ?, 1, '2026-12-05', ?, 'efectivo', 0, ?)",
      );
      // Se afirma el código extendido de SQLite (estable), no el texto del mensaje.
      let code: string | undefined;
      try {
        insert.run("c-1", "sesion-inexistente", NOW, NOW);
      } catch (error) {
        code = (error as { code?: string }).code;
      }
      expect(code).toBe("SQLITE_CONSTRAINT_FOREIGNKEY");
    } finally {
      close();
    }
  });

  it("reabre un archivo en WAL con los datos intactos", () => {
    const dir = mkdtempSync(join(tmpdir(), "nonna-db-"));
    const file = join(dir, "nonna.db");
    try {
      const first = openDatabase(file, "drizzle");
      first.sqlite
        .prepare(
          "insert into menu_items (id, kind, name, name_key, price_cents, created_at, updated_at) values ('m1', 'dish', 'Milanesa', 'milanesa', 850000, ?, ?)",
        )
        .run(NOW, NOW);
      first.close();

      const second = openDatabase(file, "drizzle");
      const row = second.sqlite.prepare("select name from menu_items where id = 'm1'").get() as
        | { name: string }
        | undefined;
      expect(row?.name).toBe("Milanesa");
      expect(second.sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
      expect(second.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });
});
