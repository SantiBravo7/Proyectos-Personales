import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DbHandle, openDatabase } from "../../src/main/db/client.ts";
import { cashSessions, comandas, retiros } from "../../src/main/db/schema.ts";
import {
  closeSession,
  createRetiro,
  getCurrentSession,
  listRetiros,
  listSessions,
  openSession,
} from "../../src/main/services/cash.ts";
import { businessDateOf, formatDateTime, isClockBehind, rangeFor } from "../../src/shared/dates.ts";
import type { PaymentMethod, Result } from "../../src/shared/ipc.ts";

const NIGHT = new Date(2026, 11, 5, 23, 30);
const NEXT_DAY = new Date(2026, 11, 6, 1, 15);

let handle: DbHandle;
beforeEach(() => {
  handle = openDatabase(":memory:", "drizzle");
});
afterEach(() => handle.close());

function data<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}

const code = (result: Result<unknown>) => (result.ok ? null : result.error.code);
const open = (openingCents: number) => openSession(handle.db, { openingCents }, NIGHT);
const retiro = (amountCents: number, reason = "Verdulería") =>
  createRetiro(handle.db, { amountCents, reason }, NIGHT);

// El servicio de comandas llega en E1-T6: acá se insertan directo.
let number = 0;
function sale(sessionId: string, method: PaymentMethod, totalCents: number, voided = false) {
  number += 1;
  const timestamp = NIGHT.toISOString();
  handle.db
    .insert(comandas)
    .values({
      id: crypto.randomUUID(),
      sessionId,
      number,
      businessDate: businessDateOf(NIGHT),
      createdAt: timestamp,
      paymentMethod: method,
      totalCents,
      voidedAt: voided ? timestamp : null,
      updatedAt: timestamp,
    })
    .run();
}

describe("caja", () => {
  it("abre con la fecha local del equipo", () => {
    expect(data(getCurrentSession(handle.db))).toBeNull();
    const { session } = data(open(0));
    expect(session).toMatchObject({ businessDate: "2026-12-05", openingCents: 0, closedAt: null });
    expect(handle.db.select().from(cashSessions).all()).toHaveLength(1);
  });

  it("no permite dos cajas abiertas", () => {
    data(open(0));
    expect(code(open(500))).toBe("SESSION_ALREADY_OPEN");
    expect(handle.db.select().from(cashSessions).all()).toHaveLength(1);
  });

  it("rechaza retiros sin fondos, sin motivo o con la caja cerrada", () => {
    expect(code(retiro(100))).toBe("NO_OPEN_SESSION");
    data(open(10_000));
    expect(code(retiro(10_001))).toBe("INSUFFICIENT_CASH");
    expect(code(retiro(100, "   "))).toBe("VALIDATION");
    expect(code(retiro(0))).toBe("VALIDATION");
    expect(handle.db.select().from(retiros).all()).toEqual([]);
    expect(data(retiro(10_000, "  Hielo "))).toMatchObject({ reason: "Hielo" });
  });

  it("cierra con el efectivo esperado y la diferencia", () => {
    const { session } = data(open(10_000));
    sale(session.id, "efectivo", 30_000);
    sale(session.id, "efectivo", 20_000);
    sale(session.id, "efectivo", 7_000, true);
    sale(session.id, "transferencia", 30_000);
    data(retiro(15_000));

    expect(data(getCurrentSession(handle.db))).toMatchObject({
      byPayment: { efectivo: 50_000, transferencia: 30_000, tarjeta: 0 },
      retirosCents: 15_000,
      expectedCashCents: 45_000,
      comandasCount: 3,
    });
    const closed = data(closeSession(handle.db, { countedCents: 44_000 }, NEXT_DAY));
    expect(closed).toMatchObject({
      cashSalesCents: 50_000,
      retirosCents: 15_000,
      expectedCents: 45_000,
      countedCents: 44_000,
      differenceCents: -1_000,
    });
    expect(data(getCurrentSession(handle.db))).toBeNull();
    expect(data(listSessions(handle.db, { limit: 10 }))).toEqual([closed]);
    expect(data(listRetiros(handle.db, { sessionId: session.id }))).toHaveLength(1);
    expect(code(closeSession(handle.db, { countedCents: 0 }, NEXT_DAY))).toBe("NO_OPEN_SESSION");
  });

  it("conserva la fecha de apertura aunque cruce la medianoche", () => {
    data(open(1_000));
    const late = data(createRetiro(handle.db, { amountCents: 100, reason: "x" }, NEXT_DAY));
    expect(late.businessDate).toBe("2026-12-05");
    const closed = data(closeSession(handle.db, { countedCents: 900 }, NEXT_DAY));
    expect(closed.businessDate).toBe("2026-12-05");
  });
});

describe("fechas", () => {
  it("detecta el reloj atrasado más de 5 minutos", () => {
    const latest = new Date(2026, 11, 5, 12, 0).toISOString();
    expect(isClockBehind(new Date(2026, 11, 5, 11, 54), latest)).toBe(true);
    expect(isClockBehind(new Date(2026, 11, 5, 11, 55), latest)).toBe(false);
    expect(isClockBehind(new Date(2026, 11, 5, 13, 0), latest)).toBe(false);
    expect(isClockBehind(new Date(2026, 11, 5, 11, 0), null)).toBe(false);
  });

  it("arma rangos inclusivos y formatea", () => {
    expect(rangeFor("day", "2026-12-05")).toEqual({ from: "2026-12-05", to: "2026-12-05" });
    expect(rangeFor("month", "2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(rangeFor("month", "2028-02").to).toBe("2028-02-29");
    expect(rangeFor("year", "2026")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(formatDateTime(NEXT_DAY.toISOString())).toBe("06/12/2026 01:15");
  });
});
