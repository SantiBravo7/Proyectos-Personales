import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLOUD_TABLES, type CloudTable, toCloudRow } from "../../src/shared/cloud.ts";

const sql = readFileSync("supabase/migrations/0001_nonna_init.sql", "utf8");

function tableBlock(name: string): string {
  const match = new RegExp(`create table public\\.${name} \\(([\\s\\S]*?)\\n\\);`).exec(sql);
  if (!match?.[1]) throw new Error(`Falta create table public.${name}`);
  return match[1];
}
const columnsOf = (name: string) =>
  tableBlock(name)
    .split("\n")
    .map((line) => /^\s{2}([a-z_]+)\s/.exec(line)?.[1])
    .filter((column): column is string => column !== undefined);

const SAMPLES: Record<CloudTable, Record<string, unknown>> = {
  cash_sessions: {
    id: "s1",
    businessDate: "2026-12-05",
    openedAt: "t",
    openingCents: 0,
    closedAt: null,
    cashSalesCents: null,
    retirosCents: null,
    expectedCents: null,
    countedCents: null,
    differenceCents: null,
    updatedAt: "t",
  },
  comandas: {
    id: "c1",
    sessionId: "s1",
    number: 1,
    businessDate: "2026-12-05",
    createdAt: "t",
    paymentMethod: "efectivo",
    totalCents: 100,
    voidedAt: null,
    voidReason: null,
    updatedAt: "t",
  },
  comanda_lines: {
    id: "l1",
    comandaId: "c1",
    position: 0,
    itemId: "i1",
    itemKind: "dish",
    itemName: "Milanesa",
    itemUnitCents: 100,
    garnishId: null,
    garnishName: null,
    garnishUnitCents: 0,
    quantity: 1,
    lineTotalCents: 100,
  },
  retiros: {
    id: "r1",
    sessionId: "s1",
    businessDate: "2026-12-05",
    createdAt: "t",
    amountCents: 100,
    reason: "Pan",
    updatedAt: "t",
  },
};

describe("esquema de nube", () => {
  it("declara cada tabla con seguridad por filas", () => {
    for (const table of [...CLOUD_TABLES, "device_status", "allowed_identities"]) {
      expect(sql, table).toMatch(new RegExp(`create table public\\.${table} \\(`));
      expect(sql, table).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("toCloudRow solo produce columnas que existen en la tabla", () => {
    for (const table of CLOUD_TABLES) {
      const columns = columnsOf(table);
      const keys = Object.keys(toCloudRow(table, SAMPLES[table]));
      expect(keys.length, table).toBeGreaterThan(0);
      for (const key of keys) expect(columns, `${table}.${key}`).toContain(key);
      // Y al revés: toda columna (salvo synced_at) viaja.
      for (const column of columns.filter((c) => c !== "synced_at")) {
        expect(keys, `${table}.${column}`).toContain(column);
      }
    }
  });

  it("no da permisos a anon ni permite borrar, y separa lectura de escritura", () => {
    expect(sql).not.toMatch(/grant\s[^;]*\sto\s[^;]*\banon\b/i);
    expect(sql).not.toMatch(/for delete/i);
    for (const table of [...CLOUD_TABLES, "device_status"]) {
      expect(sql).toMatch(
        new RegExp(
          `create policy ${table}_select on public\\.${table} for select to authenticated\\s+using \\(public\\.nonna_role\\(\\) in \\('owner', 'device'\\)\\)`,
        ),
      );
      expect(sql).toMatch(
        new RegExp(
          `create policy ${table}_insert on public\\.${table} for insert to authenticated\\s+with check \\(public\\.nonna_role\\(\\) = 'device'\\)`,
        ),
      );
      expect(sql).toMatch(
        new RegExp(
          `create policy ${table}_update on public\\.${table} for update to authenticated\\s+using \\(public\\.nonna_role\\(\\) = 'device'\\) with check \\(public\\.nonna_role\\(\\) = 'device'\\)`,
        ),
      );
    }
  });

  it("el hook rechaza emails no permitidos con 403 y está bien protegido", () => {
    expect(sql).toContain("function public.hook_before_user_created(event jsonb)");
    expect(sql).toMatch(/returns jsonb/);
    expect(sql).toMatch(/'http_code', 403/);
    expect(sql).toContain(
      "grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;",
    );
    expect(sql).toContain(
      "revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;",
    );
  });

  it("las vistas respetan RLS y excluyen comandas anuladas", () => {
    for (const view of ["report_daily_payments", "report_daily_items", "report_daily_retiros"]) {
      expect(sql).toContain(`create view public.${view} with (security_invoker = true) as`);
    }
    const views = sql.slice(sql.indexOf("create view public.report_daily_payments"));
    const withComandas = views
      .split(/(?=create view )/)
      .filter((block) => /(from|join) public\.comandas/.test(block));
    expect(withComandas).toHaveLength(2);
    for (const block of withComandas) {
      const selects = block.split("union all");
      for (const select of selects) expect(select).toContain("voided_at is null");
    }
  });
});

describe("permisos de la API (0002)", () => {
  const grants = readFileSync("supabase/migrations/0002_nonna_grants.sql", "utf8")
    .replace(/--.*$/gm, "")
    .toLowerCase();
  const initial = readFileSync("supabase/migrations/0001_nonna_init.sql", "utf8").toLowerCase();

  it("da acceso a cada tabla y vista que crea 0001, salvo la lista de autorizados", () => {
    const created = [...initial.matchAll(/create (?:table|view) public\.(\w+)/g)].map((m) => m[1]);
    for (const name of created) {
      if (name === "allowed_identities") expect(grants).not.toContain(name);
      else expect(grants).toContain(`public.${name}`);
    }
  });

  it("nunca da delete ni nada a anon", () => {
    expect(grants).not.toMatch(/\b(delete|truncate|anon|all)\b/);
  });
});
