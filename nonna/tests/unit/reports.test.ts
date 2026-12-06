import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DbHandle, openDatabase } from "../../src/main/db/client.ts";
import { closeSession, createRetiro, openSession } from "../../src/main/services/cash.ts";
import { createComanda, voidComanda } from "../../src/main/services/comandas.ts";
import { createMenuItem } from "../../src/main/services/menu.ts";
import { getReport } from "../../src/main/services/reports.ts";
import type { MenuItem, MenuKind, PaymentMethod, Result } from "../../src/shared/ipc.ts";
import type { Report } from "../../src/shared/reports.ts";

const NOON = new Date(2026, 11, 5, 12, 0);
const AFTER_MIDNIGHT = new Date(2026, 11, 6, 0, 40);

let handle: DbHandle;
let dish: MenuItem;
let garnish: MenuItem;
let drink: MenuItem;

function data<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}
function item(kind: MenuKind, name: string, priceCents: number): MenuItem {
  return data(createMenuItem(handle.db, { kind, name, priceCents }, NOON));
}

beforeEach(() => {
  handle = openDatabase(":memory:", "drizzle");
  dish = item("dish", "Milanesa", 850_000);
  garnish = item("garnish", "Papas fritas", 200_000);
  drink = item("drink", "Agua", 100_000);
});
afterEach(() => handle.close());

const sell = (
  paymentMethod: PaymentMethod,
  itemId: string,
  garnishId: string | null = null,
  quantity = 1,
  now = NOON,
) =>
  data(createComanda(handle.db, { paymentMethod, lines: [{ itemId, garnishId, quantity }] }, now));
const report = (period: string, key: string) => getReport(handle.db, { period, key });
const day = (key = "2026-12-05"): Report => data(report("day", key));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("informes", () => {
  it("el total es la suma de los medios de pago y de los ítems", () => {
    data(openSession(handle.db, { openingCents: 0 }, NOON));
    sell("efectivo", dish.id, garnish.id, 2);
    sell("transferencia", dish.id);
    sell("tarjeta", drink.id, null, 3);
    const r = day();
    expect(r.totalCents).toBeGreaterThan(0);
    expect(r.totalCents).toBe(sum(Object.values(r.byPayment).map((m) => m.totalCents)));
    expect(r.totalCents).toBe(sum(r.items.map((i) => i.totalCents)));
    expect(r.comandasCount).toBe(3);
  });

  it("excluye las comandas anuladas", () => {
    data(openSession(handle.db, { openingCents: 0 }, NOON));
    const kept = sell("efectivo", drink.id);
    const voided = sell("efectivo", dish.id, garnish.id, 4);
    data(voidComanda(handle.db, { id: voided.id, reason: null }, NOON));
    const r = day();
    expect(r.totalCents).toBe(kept.totalCents);
    expect(r.items.map((i) => i.name)).toEqual(["Agua"]);
  });

  it("cuenta las guarniciones como ítems aparte", () => {
    data(openSession(handle.db, { openingCents: 0 }, NOON));
    sell("efectivo", dish.id, garnish.id, 3);
    sell("efectivo", dish.id, null, 2);
    const items = day().items;
    expect(items.find((i) => i.name === "Milanesa")).toMatchObject({ kind: "dish", quantity: 5 });
    expect(items.find((i) => i.name === "Papas fritas")).toMatchObject({
      kind: "garnish",
      quantity: 3,
    });
  });

  it("el mes incluye todos sus días y ninguno de los vecinos", () => {
    for (const date of [
      new Date(2026, 10, 30, 12),
      new Date(2026, 11, 1, 12),
      new Date(2026, 11, 31, 12),
      new Date(2027, 0, 1, 12),
    ]) {
      data(openSession(handle.db, { openingCents: 0 }, date));
      sell("efectivo", drink.id, null, 1, date);
      data(closeSession(handle.db, { countedCents: 0 }, date));
    }
    const month = data(report("month", "2026-12"));
    expect([month.from, month.to]).toEqual(["2026-12-01", "2026-12-31"]);
    expect(month.totalCents).toBe(2 * drink.priceCents);
    expect(data(report("year", "2026")).totalCents).toBe(3 * drink.priceCents);
  });

  it("una comanda de después de medianoche cuenta en el día de la apertura", () => {
    data(openSession(handle.db, { openingCents: 0 }, NOON));
    sell("efectivo", drink.id, null, 1, AFTER_MIDNIGHT);
    expect(day("2026-12-05").totalCents).toBe(100_000);
    expect(day("2026-12-06").totalCents).toBe(0);
  });

  it("ordena por tipo y nombre, nunca por cantidad", () => {
    data(openSession(handle.db, { openingCents: 0 }, NOON));
    const other = item("dish", "Albóndigas", 700_000);
    sell("efectivo", drink.id, null, 9);
    sell("efectivo", dish.id, garnish.id, 5);
    sell("efectivo", other.id, null, 1);
    expect(day().items.map((i) => `${i.kind}:${i.name}`)).toEqual([
      "dish:Albóndigas",
      "dish:Milanesa",
      "garnish:Papas fritas",
      "drink:Agua",
    ]);
  });

  it("suma retiros y lista los cierres del período", () => {
    data(openSession(handle.db, { openingCents: 500_000 }, NOON));
    data(createRetiro(handle.db, { amountCents: 100_000, reason: "Pan" }, NOON));
    data(closeSession(handle.db, { countedCents: 400_000 }, NOON));
    const r = day();
    expect(r.retiros).toEqual({ count: 1, totalCents: 100_000 });
    expect(r.closings).toHaveLength(1);
    expect(r.closings[0]?.differenceCents).toBe(0);
  });

  it("rechaza períodos inválidos", () => {
    for (const [period, key] of [
      ["week", "2026-12-05"],
      ["day", "2026-12"],
      ["month", "2026-13"],
      ["year", "26"],
    ]) {
      const result = report(period as string, key as string);
      expect(result.ok ? null : result.error.code).toBe("VALIDATION");
    }
  });
});
