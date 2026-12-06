import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DbHandle, openDatabase } from "../../src/main/db/client.ts";
import { outbox } from "../../src/main/db/schema.ts";
import { closeSession, createRetiro, openSession } from "../../src/main/services/cash.ts";
import { createComanda, voidComanda } from "../../src/main/services/comandas.ts";
import { createMenuItem } from "../../src/main/services/menu.ts";
import {
  backoffMs,
  createRestTransport,
  flushOnce,
  getSetting,
  getSyncStatus,
  SyncHttpError,
  type SyncTransport,
} from "../../src/main/services/sync.ts";
import type { MenuItem, MenuKind, Result } from "../../src/shared/ipc.ts";
import { type FakeSupabase, startFakeSupabase } from "../helpers/fake-supabase.ts";

const NOW = new Date(2026, 11, 5, 12, 0);
const CREDS = { anonKey: "anon-key", email: "pc@nonna.test", password: "secreto" };

let handle: DbHandle;
let fake: FakeSupabase;
let dish: MenuItem;
let garnish: MenuItem;

function data<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}
const item = (kind: MenuKind, name: string, priceCents: number) =>
  data(createMenuItem(handle.db, { kind, name, priceCents }, NOW));

beforeEach(async () => {
  handle = openDatabase(":memory:", "drizzle");
  fake = await startFakeSupabase(CREDS);
  dish = item("dish", "Milanesa", 850_000);
  garnish = item("garnish", "Papas fritas", 200_000);
});
afterEach(async () => {
  handle.close();
  await fake.close();
});

const queued = () => handle.db.select().from(outbox).all();
const entities = () => queued().map((row) => row.entity);
const transport = () => createRestTransport({ url: fake.url, ...CREDS });
const flush = (now = NOW, t: SyncTransport = transport()) =>
  flushOnce({ db: handle.db, transport: t, now, deviceId: "dev-1", appVersion: "1.0.0" });

function sellOne() {
  data(openSession(handle.db, { openingCents: 0 }, NOW));
  return data(
    createComanda(
      handle.db,
      {
        paymentMethod: "efectivo",
        lines: [{ itemId: dish.id, garnishId: garnish.id, quantity: 2 }],
      },
      NOW,
    ),
  );
}

describe("outbox", () => {
  it("encola cada cambio junto con el cambio", () => {
    expect(queued()).toHaveLength(0); // el menú no sube a la nube
    const comanda = sellOne();
    expect(entities()).toEqual(["cash_sessions", "comandas", "comanda_lines"]);

    data(createRetiro(handle.db, { amountCents: 100, reason: "Pan" }, NOW));
    data(voidComanda(handle.db, { id: comanda.id, reason: null }, NOW));
    data(closeSession(handle.db, { countedCents: 0 }, NOW));
    expect(entities()).toEqual([
      "cash_sessions",
      "comandas",
      "comanda_lines",
      "retiros",
      "comandas",
      "cash_sessions",
    ]);
    const voidedPayload = JSON.parse(queued()[4]?.payload ?? "{}") as { voided_at: string | null };
    expect(voidedPayload.voided_at).not.toBeNull();
  });

  it("un cambio rechazado no deja nada en el outbox", () => {
    sellOne();
    const before = queued().length;
    expect(
      createComanda(
        handle.db,
        {
          paymentMethod: "efectivo",
          lines: [{ itemId: crypto.randomUUID(), garnishId: null, quantity: 1 }],
        },
        NOW,
      ).ok,
    ).toBe(false);
    expect(createRetiro(handle.db, { amountCents: 999_999_999, reason: "x" }, NOW).ok).toBe(false);
    expect(queued()).toHaveLength(before);
  });
});

describe("flushOnce", () => {
  it("sube todo con upsert por id, vacía el outbox y anota el éxito", async () => {
    const comanda = sellOne();
    const result = await flush();
    expect(result.ok).toBe(true);
    expect(queued()).toHaveLength(0);
    expect(getSetting(handle.db, "sync.lastSuccessAt")).toBe(NOW.toISOString());
    expect(fake.rows("comandas")).toMatchObject([{ id: comanda.id, total_cents: 2_100_000 }]);
    expect(fake.rows("comanda_lines")).toHaveLength(1);
    expect(fake.rows("device_status")).toMatchObject([
      { device_id: "dev-1", app_version: "1.0.0", pending_count: 0 },
    ]);

    const upserts = fake.requests.filter((r) => r.path.startsWith("/rest/v1/cash_sessions"));
    expect(upserts[0]?.path).toBe("/rest/v1/cash_sessions?on_conflict=id");
    expect(upserts[0]?.headers.prefer).toBe("resolution=merge-duplicates,return=minimal");
  });

  it("subir dos veces deja una fila por id con el último contenido", async () => {
    const comanda = sellOne();
    await flush();
    data(voidComanda(handle.db, { id: comanda.id, reason: "error" }, NOW));
    await flush();
    await flush();
    const rows = fake.rows("comandas");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: comanda.id, void_reason: "error" });
  });

  it("colapsa varios cambios de la misma fila en uno solo", async () => {
    const comanda = sellOne();
    data(voidComanda(handle.db, { id: comanda.id, reason: null }, NOW));
    await flush();
    const comandaUpserts = fake.requests.filter((r) => r.path.startsWith("/rest/v1/comandas"));
    expect(JSON.parse(comandaUpserts[0]?.body ?? "[]")).toHaveLength(1);
  });

  it("si la nube falla conserva todo y agenda el reintento", async () => {
    sellOne();
    const count = queued().length;
    fake.failNext(1, 503);
    const result = await flush();
    expect(result.ok).toBe(false);
    const rows = queued();
    expect(rows).toHaveLength(count);
    for (const row of rows) {
      expect(row.attempts).toBe(1);
      expect(row.lastError).toContain("503");
      expect(row.nextAttemptAt).toBe(new Date(NOW.getTime() + backoffMs(1)).toISOString());
    }
    expect(getSyncStatus(handle.db)).toMatchObject({ online: false, pendingCount: count });

    // Antes del plazo no reintenta; después, sí, y sube.
    expect((await flush(new Date(NOW.getTime() + 1000))).sent).toBe(0);
    expect((await flush(new Date(NOW.getTime() + backoffMs(1)))).ok).toBe(true);
    expect(queued()).toHaveLength(0);
    expect(getSetting(handle.db, "sync.lastError")).toBeNull();
  });

  it("sube en orden: sesiones, comandas, líneas, retiros", async () => {
    sellOne();
    data(createRetiro(handle.db, { amountCents: 100, reason: "Pan" }, NOW));
    await flush();
    const order = fake.requests
      .filter((r) => r.path.startsWith("/rest/v1/"))
      .map((r) => /\/rest\/v1\/([a-z_]+)/.exec(r.path)?.[1]);
    expect(order).toEqual([
      "cash_sessions",
      "comandas",
      "comanda_lines",
      "retiros",
      "device_status",
    ]);
  });

  it("ante un 401 pide un token nuevo una vez y reintenta; jamás usa service_role", async () => {
    sellOne();
    fake.failNext(1, 401);
    const result = await flush();
    expect(result.ok).toBe(true);
    const logins = fake.requests.filter((r) => r.path.includes("/auth/v1/token"));
    expect(logins).toHaveLength(2);
    for (const request of fake.requests) {
      expect(JSON.stringify(request)).not.toContain("service_role");
    }
  });

  it("un servidor caído no lanza", async () => {
    sellOne();
    const dead = createRestTransport({ url: "http://127.0.0.1:9", ...CREDS });
    const result = await flush(NOW, dead);
    expect(result.ok).toBe(false);
    expect(queued().length).toBeGreaterThan(0);
  });
});

describe("transporte", () => {
  it("rechaza una clave service_role", () => {
    const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
    expect(() =>
      createRestTransport({ url: fake.url, ...CREDS, anonKey: `x.${payload}.y` }),
    ).toThrow();
  });

  it("falla con SyncHttpError si las credenciales son malas", async () => {
    const bad = createRestTransport({ url: fake.url, ...CREDS, password: "otra" });
    await expect(bad.upsert("comandas", [], "id")).rejects.toBeInstanceOf(SyncHttpError);
  });

  it("backoffMs duplica hasta el tope", () => {
    expect(backoffMs(1)).toBe(30_000);
    expect(backoffMs(2)).toBe(60_000);
    expect(backoffMs(20)).toBe(1_800_000);
  });
});
