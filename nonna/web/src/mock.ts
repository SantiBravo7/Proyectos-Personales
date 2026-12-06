import { businessDateOf } from "../../src/shared/dates.ts";
import type { CashSession, Comanda, ComandaLine, PaymentMethod } from "../../src/shared/ipc.ts";
import type { DailyItemRow, DailyPaymentRow, DailyRetiroRow } from "../../src/shared/reports.ts";
import type { DashboardSource } from "./data.ts";

// Datos de prueba del tablero. Solo entra al bundle de la compilación `--mode mock`.

export const MOCK_MARKER = "nonna-mock-session";
export const VOIDED_ITEM = "Plato anulado de prueba";

const DAY_MS = 24 * 60 * 60 * 1000;

type MockLine = {
  name: string;
  kind: "dish" | "drink";
  unit: number;
  garnish?: { name: string; unit: number };
  quantity: number;
};

function line(position: number, spec: MockLine): ComandaLine {
  const garnishUnit = spec.garnish?.unit ?? 0;
  return {
    id: `mock-line-${position}-${spec.name}`,
    position,
    itemId: `item-${spec.name}`,
    itemKind: spec.kind,
    itemName: spec.name,
    itemUnitCents: spec.unit,
    garnishId: spec.garnish ? `item-${spec.garnish.name}` : null,
    garnishName: spec.garnish?.name ?? null,
    garnishUnitCents: garnishUnit,
    quantity: spec.quantity,
    lineTotalCents: (spec.unit + garnishUnit) * spec.quantity,
  };
}

function makeComandas(now: Date): Comanda[] {
  const specs: { method: PaymentMethod; voided: boolean; lines: MockLine[] }[] = [
    {
      method: "efectivo",
      voided: false,
      lines: [
        {
          name: "Milanesa",
          kind: "dish",
          unit: 850_000,
          garnish: { name: "Papas fritas", unit: 200_000 },
          quantity: 2,
        },
      ],
    },
    {
      method: "transferencia",
      voided: false,
      lines: [{ name: "Pollo al spiedo", kind: "dish", unit: 900_000, quantity: 1 }],
    },
    {
      method: "tarjeta",
      voided: false,
      lines: [{ name: "Agua", kind: "drink", unit: 100_000, quantity: 3 }],
    },
    {
      method: "efectivo",
      voided: true,
      lines: [{ name: VOIDED_ITEM, kind: "dish", unit: 500_000, quantity: 1 }],
    },
  ];
  return specs.map((spec, index) => {
    const lines = spec.lines.map((l, position) => line(position, l));
    const createdAt = new Date(now.getTime() - (specs.length - index) * 60_000).toISOString();
    return {
      id: `mock-comanda-${index + 1}`,
      sessionId: "mock-session",
      number: index + 1,
      businessDate: businessDateOf(now),
      createdAt,
      paymentMethod: spec.method,
      totalCents: lines.reduce((sum, l) => sum + l.lineTotalCents, 0),
      voidedAt: spec.voided ? createdAt : null,
      voidReason: spec.voided ? "Error de carga" : null,
      sessionClosed: false,
      lines,
    };
  });
}

// Mismas cuentas que las vistas report_daily_*: nada de lo anulado.
function dailyRows(comandas: Comanda[]) {
  const payments = new Map<string, DailyPaymentRow>();
  const items = new Map<string, DailyItemRow>();
  for (const c of comandas.filter((x) => x.voidedAt === null)) {
    const pay = payments.get(c.paymentMethod) ?? {
      businessDate: c.businessDate,
      paymentMethod: c.paymentMethod,
      comandas: 0,
      totalCents: 0,
    };
    pay.comandas += 1;
    pay.totalCents += c.totalCents;
    payments.set(c.paymentMethod, pay);
    for (const l of c.lines) {
      const add = (kind: DailyItemRow["kind"], name: string, cents: number) => {
        const key = `${kind}|${name}`;
        const row = items.get(key) ?? {
          businessDate: c.businessDate,
          kind,
          name,
          quantity: 0,
          totalCents: 0,
        };
        row.quantity += l.quantity;
        row.totalCents += cents * l.quantity;
        items.set(key, row);
      };
      add(l.itemKind, l.itemName, l.itemUnitCents);
      if (l.garnishId !== null && l.garnishName !== null) {
        add("garnish", l.garnishName, l.garnishUnitCents);
      }
    }
  }
  return { payments: [...payments.values()], items: [...items.values()] };
}

export function createMockSource(
  now: Date,
  lastSyncAt: string | null = now.toISOString(),
): DashboardSource {
  const comandas = makeComandas(now);
  const { payments, items } = dailyRows(comandas);
  const date = businessDateOf(now);
  const retiros: DailyRetiroRow[] = [{ businessDate: date, count: 1, totalCents: 150_000 }];
  const closing: CashSession = {
    id: "mock-session",
    businessDate: date,
    openedAt: new Date(now.getTime() - 8 * 60 * 60 * 1000).toISOString(),
    openingCents: 200_000,
    closedAt: now.toISOString(),
    cashSalesCents: 2_200_000,
    retirosCents: 150_000,
    expectedCents: 2_250_000,
    countedCents: 2_250_000,
    differenceCents: 0,
  };
  const within = (d: string, from: string, to: string) => d >= from && d <= to;
  return {
    dailyPayments: async (from, to) => payments.filter((r) => within(r.businessDate, from, to)),
    dailyItems: async (from, to) => items.filter((r) => within(r.businessDate, from, to)),
    dailyRetiros: async (from, to) => retiros.filter((r) => within(r.businessDate, from, to)),
    closings: async (from, to) => (within(closing.businessDate, from, to) ? [closing] : []),
    comandas: async (d) => comandas.filter((c) => c.businessDate === d),
    deviceStatus: async () => ({ lastSyncAt }),
  };
}

export type MockState = { access: "signed-out" | "denied" | "owner"; lastSyncAgeMs: number };

export function mockState(search: string): MockState {
  const estado = new URLSearchParams(search).get("estado");
  if (estado === "sin-sesion") return { access: "signed-out", lastSyncAgeMs: 0 };
  if (estado === "sin-acceso") return { access: "denied", lastSyncAgeMs: 0 };
  if (estado === "desactualizado") return { access: "owner", lastSyncAgeMs: 3 * DAY_MS };
  return { access: "owner", lastSyncAgeMs: 0 };
}
