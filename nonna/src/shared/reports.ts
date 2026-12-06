import { type Period, rangeFor } from "./dates.ts";
import { type CashSession, type MenuKind, PAYMENT_METHODS, type PaymentMethod } from "./ipc.ts";

// Informes: puro, sin base de datos. Lo usan el escritorio y el tablero web.

export type ReportPeriod = Period;

export type DailyPaymentRow = {
  businessDate: string;
  paymentMethod: PaymentMethod;
  comandas: number;
  totalCents: number;
};
export type DailyItemRow = {
  businessDate: string;
  kind: MenuKind;
  name: string;
  quantity: number;
  totalCents: number;
};
export type DailyRetiroRow = { businessDate: string; count: number; totalCents: number };
export type ReportItem = { kind: MenuKind; name: string; quantity: number; totalCents: number };

export type Report = {
  period: ReportPeriod;
  key: string;
  from: string;
  to: string;
  totalCents: number;
  comandasCount: number;
  byPayment: Record<PaymentMethod, { comandas: number; totalCents: number }>;
  items: ReportItem[];
  retiros: { count: number; totalCents: number };
  closings: CashSession[];
};

const KIND_ORDER: Record<MenuKind, number> = { dish: 0, garnish: 1, drink: 2 };

export function buildReport(args: {
  period: ReportPeriod;
  key: string;
  payments: DailyPaymentRow[];
  items: DailyItemRow[];
  retiros: DailyRetiroRow[];
  closings: CashSession[];
}): Report {
  const { period, key } = args;
  const { from, to } = rangeFor(period, key);
  const inRange = <T extends { businessDate: string }>(row: T) =>
    row.businessDate >= from && row.businessDate <= to;

  const byPayment = Object.fromEntries(
    PAYMENT_METHODS.map((method) => [method, { comandas: 0, totalCents: 0 }]),
  ) as Report["byPayment"];
  for (const row of args.payments.filter(inRange)) {
    byPayment[row.paymentMethod].comandas += row.comandas;
    byPayment[row.paymentMethod].totalCents += row.totalCents;
  }

  const grouped = new Map<string, ReportItem>();
  for (const row of args.items.filter(inRange)) {
    const id = `${row.kind}\u0000${row.name}`;
    const item = grouped.get(id) ?? { kind: row.kind, name: row.name, quantity: 0, totalCents: 0 };
    item.quantity += row.quantity;
    item.totalCents += row.totalCents;
    grouped.set(id, item);
  }
  const items = [...grouped.values()].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name, "es"),
  );

  const retiros = { count: 0, totalCents: 0 };
  for (const row of args.retiros.filter(inRange)) {
    retiros.count += row.count;
    retiros.totalCents += row.totalCents;
  }

  const methods = Object.values(byPayment);
  return {
    period,
    key,
    from,
    to,
    totalCents: methods.reduce((sum, m) => sum + m.totalCents, 0),
    comandasCount: methods.reduce((sum, m) => sum + m.comandas, 0),
    byPayment,
    items,
    retiros,
    closings: args.closings.filter(inRange),
  };
}
