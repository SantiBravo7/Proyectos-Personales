import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DbHandle, openDatabase } from "../../src/main/db/client.ts";
import { comandaLines, comandas } from "../../src/main/db/schema.ts";
import { closeSession, openSession } from "../../src/main/services/cash.ts";
import {
  createComanda,
  getComanda,
  listComandas,
  voidComanda,
} from "../../src/main/services/comandas.ts";
import { createMenuItem, setMenuItemActive, updateMenuItem } from "../../src/main/services/menu.ts";
import { addToCart, cartTotalCents, changeQuantity, removeLine } from "../../src/shared/cart.ts";
import type { ComandaQuery, MenuItem, MenuKind, Result } from "../../src/shared/ipc.ts";

const NIGHT = new Date(2026, 11, 5, 23, 30);
const NEXT_DAY = new Date(2026, 11, 6, 1, 15);

let handle: DbHandle;
let dish: MenuItem;
let garnish: MenuItem;
let drink: MenuItem;

function data<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}
const code = (result: Result<unknown>) => (result.ok ? null : result.error.code);

function item(kind: MenuKind, name: string, priceCents: number): MenuItem {
  return data(createMenuItem(handle.db, { kind, name, priceCents }, NIGHT));
}

beforeEach(() => {
  handle = openDatabase(":memory:", "drizzle");
  dish = item("dish", "Milanesa", 850_000);
  garnish = item("garnish", "Papas fritas", 200_000);
  drink = item("drink", "Agua", 100_000);
});
afterEach(() => handle.close());

const openCash = () => data(openSession(handle.db, { openingCents: 0 }, NIGHT));
const closeCash = () => data(closeSession(handle.db, { countedCents: 0 }, NEXT_DAY));
const line = (itemId: string, garnishId: string | null = null, quantity = 1) => ({
  itemId,
  garnishId,
  quantity,
});
const sell = (lines: unknown[], now = NIGHT) =>
  createComanda(handle.db, { paymentMethod: "efectivo", lines }, now);
const list = (query: Partial<ComandaQuery> = {}) =>
  data(
    listComandas(handle.db, {
      fromDate: null,
      toDate: null,
      query: "",
      paymentMethod: null,
      includeVoided: true,
      limit: 50,
      offset: 0,
      ...query,
    }),
  );
const rowCount = () =>
  handle.db.select().from(comandas).all().length +
  handle.db.select().from(comandaLines).all().length;

describe("comandas", () => {
  it("guarda el total y la foto de nombres y precios", () => {
    openCash();
    const comanda = data(sell([line(dish.id, garnish.id, 2)]));
    expect(comanda).toMatchObject({ number: 1, totalCents: 2_100_000, sessionClosed: false });
    expect(comanda.lines).toMatchObject([
      {
        itemName: "Milanesa",
        garnishName: "Papas fritas",
        itemUnitCents: 850_000,
        garnishUnitCents: 200_000,
        lineTotalCents: 2_100_000,
      },
    ]);

    const change = { id: dish.id, name: "Milanesa", priceCents: 990_000, sortOrder: 0 };
    data(updateMenuItem(handle.db, change, NIGHT));
    expect(data(getComanda(handle.db, { id: comanda.id }))).toEqual(comanda);
  });

  it("numera por sesión y usa la fecha de apertura", () => {
    openCash();
    data(sell([line(dish.id)]));
    const second = data(sell([line(drink.id)], NEXT_DAY));
    expect(second).toMatchObject({ number: 2, businessDate: "2026-12-05" });
    closeCash();
    openCash();
    expect(data(sell([line(drink.id)])).number).toBe(1);
  });

  it("exige la caja abierta", () => {
    expect(code(sell([line(dish.id)]))).toBe("NO_OPEN_SESSION");
    expect(rowCount()).toBe(0);
  });

  it("rechaza líneas inválidas sin escribir nada", () => {
    openCash();
    const off = item("dish", "Tarta", 1);
    data(setMenuItemActive(handle.db, { id: off.id, active: false }, NIGHT));
    const cases: [unknown[], string][] = [
      [[line(dish.id), line(off.id)], "INACTIVE_ITEM"],
      [[line(drink.id, garnish.id)], "VALIDATION"],
      [[line(dish.id, null, 0)], "VALIDATION"],
      [[line(garnish.id)], "VALIDATION"],
      [[line(dish.id, drink.id)], "VALIDATION"],
      [[line(crypto.randomUUID())], "NOT_FOUND"],
      [[], "VALIDATION"],
    ];
    for (const [lines, expected] of cases) {
      expect(code(sell(lines))).toBe(expected);
    }
    expect(rowCount()).toBe(0);
  });

  it("anula una sola vez y conserva la fila", () => {
    openCash();
    const { id } = data(sell([line(dish.id)]));
    const input = { id, reason: "Error de carga" };
    const voided = data(voidComanda(handle.db, input, NEXT_DAY));
    expect(voided).toMatchObject({ voidedAt: NEXT_DAY.toISOString(), voidReason: input.reason });
    expect(data(getComanda(handle.db, { id }))).toEqual(voided);
    expect(code(voidComanda(handle.db, input, NEXT_DAY))).toBe("ALREADY_VOIDED");
    expect(list({ includeVoided: false }).total).toBe(0);
    expect(list().total).toBe(1);
  });

  it("no anula comandas de una caja cerrada", () => {
    openCash();
    const { id } = data(sell([line(dish.id)]));
    closeCash();
    expect(code(voidComanda(handle.db, { id, reason: null }, NEXT_DAY))).toBe("SESSION_CLOSED");
    expect(data(getComanda(handle.db, { id }))).toMatchObject({
      voidedAt: null,
      sessionClosed: true,
    });
  });

  it("filtra por número o nombre y pagina", () => {
    openCash();
    data(sell([line(dish.id, garnish.id)]));
    data(sell([line(drink.id)], NEXT_DAY));
    expect(list().items.map((c) => c.number)).toEqual([2, 1]);
    expect(list({ query: "PAPAS" }).items.map((c) => c.number)).toEqual([1]);
    expect(list({ query: "2" }).items.map((c) => c.number)).toEqual([2]);
    expect(list({ query: "%" }).total).toBe(0);
    expect(list({ limit: 1, offset: 1 })).toMatchObject({ total: 2, items: [{ number: 1 }] });
    expect(list({ paymentMethod: "tarjeta" }).total).toBe(0);
    expect(list({ fromDate: "2026-12-06" }).total).toBe(0);
  });
});

describe("carrito", () => {
  it("agrupa la misma combinación, limita la cantidad y quita líneas", () => {
    let cart = addToCart([], dish, garnish);
    cart = addToCart(cart, dish, garnish);
    cart = addToCart(cart, dish, null);
    expect(cart.map((l) => l.quantity)).toEqual([2, 1]);
    expect(cartTotalCents(cart)).toBe(2_950_000);
    expect(changeQuantity(cart, 0, 500)[0]?.quantity).toBe(99);
    expect(changeQuantity(cart, 1, -5)[1]?.quantity).toBe(1);
    expect(removeLine(cart, 0)).toHaveLength(1);
  });
});
