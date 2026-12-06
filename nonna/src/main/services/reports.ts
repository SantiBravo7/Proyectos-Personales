import { and, asc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import {
  buildReport,
  type DailyItemRow,
  type DailyPaymentRow,
  type DailyRetiroRow,
  type Report,
} from "../../shared/reports.ts";
import { fail, ok, type Result } from "../../shared/ipc.ts";
import { rangeFor } from "../../shared/dates.ts";
import type { Db } from "../db/client.ts";
import { cashSessions, comandaLines, comandas, retiros } from "../db/schema.ts";

const KEY_PATTERNS = {
  day: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  year: /^\d{4}$/,
} as const;

const inputSchema = z
  .object({ period: z.enum(["day", "month", "year"]), key: z.string() })
  .refine((v) => KEY_PATTERNS[v.period].test(v.key));

export function getReport(db: Db, input: unknown): Result<Report> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "El período no es válido");
  const { period, key } = parsed.data;
  const { from, to } = rangeFor(period, key);

  // Solo comandas no anuladas, agrupadas por fecha comercial (la de la sesión).
  const live = and(
    gte(comandas.businessDate, from),
    lte(comandas.businessDate, to),
    isNull(comandas.voidedAt),
  );

  const payments: DailyPaymentRow[] = db
    .select({
      businessDate: comandas.businessDate,
      paymentMethod: comandas.paymentMethod,
      comandas: sql<number>`count(*)`,
      totalCents: sql<number>`sum(${comandas.totalCents})`,
    })
    .from(comandas)
    .where(live)
    .groupBy(comandas.businessDate, comandas.paymentMethod)
    .all();

  const mains: DailyItemRow[] = db
    .select({
      businessDate: comandas.businessDate,
      kind: comandaLines.itemKind,
      name: comandaLines.itemName,
      quantity: sql<number>`sum(${comandaLines.quantity})`,
      totalCents: sql<number>`sum(${comandaLines.itemUnitCents} * ${comandaLines.quantity})`,
    })
    .from(comandaLines)
    .innerJoin(comandas, eq(comandas.id, comandaLines.comandaId))
    .where(live)
    .groupBy(comandas.businessDate, comandaLines.itemKind, comandaLines.itemName)
    .all();

  const garnishes: DailyItemRow[] = db
    .select({
      businessDate: comandas.businessDate,
      name: sql<string>`${comandaLines.garnishName}`,
      quantity: sql<number>`sum(${comandaLines.quantity})`,
      totalCents: sql<number>`sum(${comandaLines.garnishUnitCents} * ${comandaLines.quantity})`,
    })
    .from(comandaLines)
    .innerJoin(comandas, eq(comandas.id, comandaLines.comandaId))
    .where(and(live, isNotNull(comandaLines.garnishName)))
    .groupBy(comandas.businessDate, comandaLines.garnishName)
    .all()
    .map((row) => ({ ...row, kind: "garnish" as const }));

  const retiroRows: DailyRetiroRow[] = db
    .select({
      businessDate: retiros.businessDate,
      count: sql<number>`count(*)`,
      totalCents: sql<number>`sum(${retiros.amountCents})`,
    })
    .from(retiros)
    .where(and(gte(retiros.businessDate, from), lte(retiros.businessDate, to)))
    .groupBy(retiros.businessDate)
    .all();

  const closings = db
    .select()
    .from(cashSessions)
    .where(
      and(
        isNotNull(cashSessions.closedAt),
        gte(cashSessions.businessDate, from),
        lte(cashSessions.businessDate, to),
      ),
    )
    .orderBy(asc(cashSessions.openedAt))
    .all()
    .map(({ updatedAt: _updatedAt, ...session }) => session);

  return ok(
    buildReport({
      period,
      key,
      payments,
      items: [...mains, ...garnishes],
      retiros: retiroRows,
      closings,
    }),
  );
}
