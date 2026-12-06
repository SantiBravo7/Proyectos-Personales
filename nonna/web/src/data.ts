import type { SupabaseClient } from "@supabase/supabase-js";
import { rangeFor } from "../../src/shared/dates.ts";
import type {
  CashSession,
  Comanda,
  ComandaLine,
  MenuKind,
  PaymentMethod,
} from "../../src/shared/ipc.ts";
import {
  buildReport,
  type DailyItemRow,
  type DailyPaymentRow,
  type DailyRetiroRow,
  type Report,
  type ReportPeriod,
} from "../../src/shared/reports.ts";

// Lectura del tablero. La web solo lee: ninguna función acá escribe en la nube.

export type DashboardSource = {
  dailyPayments(from: string, to: string): Promise<DailyPaymentRow[]>;
  dailyItems(from: string, to: string): Promise<DailyItemRow[]>;
  dailyRetiros(from: string, to: string): Promise<DailyRetiroRow[]>;
  closings(from: string, to: string): Promise<CashSession[]>;
  comandas(date: string): Promise<Comanda[]>;
  deviceStatus(): Promise<{ lastSyncAt: string | null }>;
};

const PAGE_SIZE = 1000;
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

type Page<T> = { data: T[] | null; error: { message: string } | null };

// Supabase corta cada consulta en 1000 filas: se pide página por página hasta recibir una incompleta.
export async function fetchAll<T>(
  fetchPage: (from: number, to: number) => PromiseLike<Page<T>>,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) return all;
  }
}

export function isStale(lastSyncAt: string | null, now: Date): boolean {
  if (lastSyncAt === null) return true;
  return now.getTime() - Date.parse(lastSyncAt) > STALE_AFTER_MS;
}

export async function loadReport(
  source: DashboardSource,
  period: ReportPeriod,
  key: string,
): Promise<Report> {
  const { from, to } = rangeFor(period, key);
  const [payments, items, retiros, closings] = await Promise.all([
    source.dailyPayments(from, to),
    source.dailyItems(from, to),
    source.dailyRetiros(from, to),
    source.closings(from, to),
  ]);
  return buildReport({ period, key, payments, items, retiros, closings });
}

// --- Supabase real -----------------------------------------------------------------------------

type Row = Record<string, unknown>;

const str = (value: unknown) => String(value);
const num = (value: unknown) => Number(value);
const strOrNull = (value: unknown) => (value === null || value === undefined ? null : str(value));
const numOrNull = (value: unknown) => (value === null || value === undefined ? null : num(value));

const toSession = (r: Row): CashSession => ({
  id: str(r.id),
  businessDate: str(r.business_date),
  openedAt: str(r.opened_at),
  openingCents: num(r.opening_cents),
  closedAt: strOrNull(r.closed_at),
  cashSalesCents: numOrNull(r.cash_sales_cents),
  retirosCents: numOrNull(r.retiros_cents),
  expectedCents: numOrNull(r.expected_cents),
  countedCents: numOrNull(r.counted_cents),
  differenceCents: numOrNull(r.difference_cents),
});

const toLine = (r: Row): ComandaLine => ({
  id: str(r.id),
  position: num(r.position),
  itemId: str(r.item_id),
  itemKind: str(r.item_kind) as ComandaLine["itemKind"],
  itemName: str(r.item_name),
  itemUnitCents: num(r.item_unit_cents),
  garnishId: strOrNull(r.garnish_id),
  garnishName: strOrNull(r.garnish_name),
  garnishUnitCents: num(r.garnish_unit_cents),
  quantity: num(r.quantity),
  lineTotalCents: num(r.line_total_cents),
});

function toComanda(r: Row): Comanda {
  const session = r.cash_sessions as { closed_at?: unknown } | null | undefined;
  const lines = ((r.comanda_lines as Row[] | null) ?? []).map(toLine);
  return {
    id: str(r.id),
    sessionId: str(r.session_id),
    number: num(r.number),
    businessDate: str(r.business_date),
    createdAt: str(r.created_at),
    paymentMethod: str(r.payment_method) as PaymentMethod,
    totalCents: num(r.total_cents),
    voidedAt: strOrNull(r.voided_at),
    voidReason: strOrNull(r.void_reason),
    sessionClosed: strOrNull(session?.closed_at) !== null,
    lines: lines.sort((a, b) => a.position - b.position),
  };
}

export function createSupabaseSource(client: SupabaseClient): DashboardSource {
  const inRange = (table: string, from: string, to: string, order: string[]) =>
    fetchAll<Row>((a, b) => {
      let query = client
        .from(table)
        .select("*")
        .gte("business_date", from)
        .lte("business_date", to);
      for (const column of order) query = query.order(column);
      return query.range(a, b);
    });

  return {
    async dailyPayments(from, to) {
      const rows = await inRange("report_daily_payments", from, to, [
        "business_date",
        "payment_method",
      ]);
      return rows.map((r) => ({
        businessDate: str(r.business_date),
        paymentMethod: str(r.payment_method) as PaymentMethod,
        comandas: num(r.comandas),
        totalCents: num(r.total_cents),
      }));
    },
    async dailyItems(from, to) {
      const rows = await inRange("report_daily_items", from, to, ["business_date", "kind", "name"]);
      return rows.map((r) => ({
        businessDate: str(r.business_date),
        kind: str(r.kind) as MenuKind,
        name: str(r.name),
        quantity: num(r.quantity),
        totalCents: num(r.total_cents),
      }));
    },
    async dailyRetiros(from, to) {
      const rows = await inRange("report_daily_retiros", from, to, ["business_date"]);
      return rows.map((r) => ({
        businessDate: str(r.business_date),
        count: num(r.count),
        totalCents: num(r.total_cents),
      }));
    },
    async closings(from, to) {
      const rows = await fetchAll<Row>((a, b) =>
        client
          .from("cash_sessions")
          .select("*")
          .not("closed_at", "is", null)
          .gte("business_date", from)
          .lte("business_date", to)
          .order("opened_at")
          .range(a, b),
      );
      return rows.map(toSession);
    },
    async comandas(date) {
      const rows = await fetchAll<Row>((a, b) =>
        client
          .from("comandas")
          .select("*, comanda_lines(*), cash_sessions(closed_at)")
          .eq("business_date", date)
          .order("created_at", { ascending: false })
          .order("id")
          .range(a, b),
      );
      return rows.map(toComanda);
    },
    async deviceStatus() {
      const { data, error } = await client
        .from("device_status")
        .select("last_sync_at")
        .order("last_sync_at", { ascending: false })
        .limit(1);
      if (error) throw new Error(error.message);
      return { lastSyncAt: strOrNull((data?.[0] as Row | undefined)?.last_sync_at) };
    },
  };
}
