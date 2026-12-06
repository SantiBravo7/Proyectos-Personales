import { describe, expect, it } from "vitest";
import { resolveAccess } from "../../web/src/auth.ts";
import { fetchAll, isStale, loadReport } from "../../web/src/data.ts";
import { createMockSource, mockState, VOIDED_ITEM } from "../../web/src/mock.ts";
import { businessDateOf } from "../../src/shared/dates.ts";

const NOW = new Date(2026, 11, 5, 15, 0);

describe("loadReport sobre el mock", () => {
  it("los totales cierran entre medios de pago e ítems", async () => {
    const report = await loadReport(createMockSource(NOW), "day", businessDateOf(NOW));
    const byPayment = Object.values(report.byPayment).reduce((s, m) => s + m.totalCents, 0);
    expect(report.totalCents).toBeGreaterThan(0);
    expect(report.totalCents).toBe(byPayment);
    expect(report.totalCents).toBe(report.items.reduce((s, i) => s + i.totalCents, 0));
    expect(report.byPayment.efectivo.totalCents).toBeGreaterThan(0);
    expect(report.byPayment.transferencia.totalCents).toBeGreaterThan(0);
    expect(report.byPayment.tarjeta.totalCents).toBeGreaterThan(0);
    expect(report.retiros.count).toBe(1);
    expect(report.closings).toHaveLength(1);
  });

  it("deja afuera lo anulado y cuenta las guarniciones", async () => {
    const report = await loadReport(createMockSource(NOW), "month", "2026-12");
    expect(report.items.map((i) => i.name)).not.toContain(VOIDED_ITEM);
    expect(report.items.some((i) => i.kind === "garnish")).toBe(true);
  });

  it("el mock tiene la comanda anulada para el tablero", async () => {
    const list = await createMockSource(NOW).comandas(businessDateOf(NOW));
    expect(list.some((c) => c.voidedAt !== null && c.lines[0]?.itemName === VOIDED_ITEM)).toBe(
      true,
    );
  });
});

describe("fetchAll", () => {
  it("devuelve cada fila una sola vez a través de varias páginas", async () => {
    const source = Array.from({ length: 2350 }, (_, i) => i);
    const calls: [number, number][] = [];
    const rows = await fetchAll<number>(async (from, to) => {
      calls.push([from, to]);
      return { data: source.slice(from, to + 1), error: null };
    });
    expect(rows).toEqual(source);
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("con exactamente una página pide una más para confirmar el final", async () => {
    const source = Array.from({ length: 1000 }, (_, i) => i);
    const rows = await fetchAll<number>(async (from, to) => ({
      data: source.slice(from, to + 1),
      error: null,
    }));
    expect(rows).toHaveLength(1000);
  });

  it("propaga el error de la nube", async () => {
    await expect(
      fetchAll<number>(async () => ({ data: null, error: { message: "sin permiso" } })),
    ).rejects.toThrow("sin permiso");
  });
});

describe("resolveAccess", () => {
  const probe = (session: boolean, role: string | null) => ({
    getSession: async () => session,
    role: async () => role,
  });
  it("distingue sin sesión, dueño y denegado", async () => {
    expect(await resolveAccess(probe(false, null))).toBe("signed-out");
    expect(await resolveAccess(probe(true, "owner"))).toBe("owner");
    expect(await resolveAccess(probe(true, "device"))).toBe("denied");
    expect(await resolveAccess(probe(true, null))).toBe("denied");
  });
});

describe("isStale", () => {
  it("es true sin dato o con más de 24 horas", () => {
    const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
    expect(isStale(null, NOW)).toBe(true);
    expect(isStale(hoursAgo(25), NOW)).toBe(true);
    expect(isStale(hoursAgo(1), NOW)).toBe(false);
  });
});

describe("mockState", () => {
  it("interpreta el parámetro estado", () => {
    expect(mockState("").access).toBe("owner");
    expect(mockState("?estado=sin-sesion").access).toBe("signed-out");
    expect(mockState("?estado=sin-acceso").access).toBe("denied");
    expect(mockState("?estado=desactualizado").lastSyncAgeMs).toBeGreaterThan(24 * 3_600_000);
  });
});
