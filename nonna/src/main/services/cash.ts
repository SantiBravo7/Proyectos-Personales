import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  type CashSession,
  fail,
  ok,
  PAYMENT_METHODS,
  type PaymentMethod,
  type Result,
  type Retiro,
  type SessionSummary,
} from "../../shared/ipc.ts";
import { businessDateOf } from "../../shared/dates.ts";
import { formatCents } from "../../shared/money.ts";
import type { Db } from "../db/client.ts";
import { cashSessions, comandas, retiros } from "../db/schema.ts";
import { enqueue } from "./sync.ts";

// Caja: una sola sesión abierta; todo lo de una sesión cuenta en su fecha de apertura.

const amountSchema = z.number().int().min(0).max(10_000_000_000);
const openSchema = z.object({ openingCents: amountSchema });
const closeSchema = z.object({ countedCents: amountSchema });
const listSchema = z.object({ limit: z.number().int().min(1).max(500) });
const retiroSchema = z.object({
  amountCents: amountSchema.min(1),
  reason: z.string().trim().min(1).max(200),
});
const retiroListSchema = z.object({ sessionId: z.string().min(1) });

type SessionRow = typeof cashSessions.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Reader = Db | Tx;

const noOpenSession = () => fail("NO_OPEN_SESSION", "La caja está cerrada");

function toSession({ updatedAt: _updatedAt, ...session }: SessionRow): CashSession {
  return session;
}

function toRetiro({ updatedAt: _updatedAt, ...retiro }: typeof retiros.$inferSelect): Retiro {
  return retiro;
}

function findOpen(db: Reader): SessionRow | undefined {
  return db.select().from(cashSessions).where(isNull(cashSessions.closedAt)).get();
}

// Totales recalculados desde las filas: nunca se guardan hasta el cierre.
function summarize(db: Reader, row: SessionRow): SessionSummary {
  const sales = db
    .select({
      method: comandas.paymentMethod,
      total: sql<number>`sum(${comandas.totalCents})`,
      count: sql<number>`count(*)`,
    })
    .from(comandas)
    .where(and(eq(comandas.sessionId, row.id), isNull(comandas.voidedAt)))
    .groupBy(comandas.paymentMethod)
    .all();
  const byPayment = Object.fromEntries(PAYMENT_METHODS.map((method) => [method, 0])) as Record<
    PaymentMethod,
    number
  >;
  let comandasCount = 0;
  for (const sale of sales) {
    byPayment[sale.method] = sale.total;
    comandasCount += sale.count;
  }
  const withdrawn = db
    .select({ total: sql<number>`coalesce(sum(${retiros.amountCents}), 0)` })
    .from(retiros)
    .where(eq(retiros.sessionId, row.id))
    .get();
  const retirosCents = withdrawn?.total ?? 0;
  return {
    session: toSession(row),
    byPayment,
    retirosCents,
    expectedCashCents: row.openingCents + byPayment.efectivo - retirosCents,
    comandasCount,
  };
}

export function getCurrentSession(db: Db): Result<SessionSummary | null> {
  const row = findOpen(db);
  return ok(row ? summarize(db, row) : null);
}

export function openSession(db: Db, input: unknown, now: Date): Result<SessionSummary> {
  const parsed = openSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "El fondo inicial no es válido");
  return db.transaction((tx) => {
    if (findOpen(tx)) return fail("SESSION_ALREADY_OPEN", "Ya hay una caja abierta");
    const timestamp = now.toISOString();
    const row = tx
      .insert(cashSessions)
      .values({
        id: crypto.randomUUID(),
        businessDate: businessDateOf(now),
        openedAt: timestamp,
        openingCents: parsed.data.openingCents,
        updatedAt: timestamp,
      })
      .returning()
      .get();
    enqueue(tx, "cash_sessions", row);
    return ok(summarize(tx, row));
  });
}

export function closeSession(db: Db, input: unknown, now: Date): Result<CashSession> {
  const parsed = closeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "El monto contado no es válido");
  const { countedCents } = parsed.data;
  return db.transaction((tx) => {
    const open = findOpen(tx);
    if (!open) return noOpenSession();
    const summary = summarize(tx, open);
    const timestamp = now.toISOString();
    const row = tx
      .update(cashSessions)
      .set({
        closedAt: timestamp,
        cashSalesCents: summary.byPayment.efectivo,
        retirosCents: summary.retirosCents,
        expectedCents: summary.expectedCashCents,
        countedCents,
        differenceCents: countedCents - summary.expectedCashCents,
        updatedAt: timestamp,
      })
      .where(eq(cashSessions.id, open.id))
      .returning()
      .get();
    enqueue(tx, "cash_sessions", row);
    return ok(toSession(row));
  });
}

export function listSessions(db: Db, input: unknown): Result<CashSession[]> {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Datos inválidos");
  const rows = db
    .select()
    .from(cashSessions)
    .orderBy(desc(cashSessions.openedAt))
    .limit(parsed.data.limit)
    .all();
  return ok(rows.map(toSession));
}

export function createRetiro(db: Db, input: unknown, now: Date): Result<Retiro> {
  const parsed = retiroSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Ingresá un monto mayor a cero y un motivo");
  const { amountCents, reason } = parsed.data;
  return db.transaction((tx) => {
    const open = findOpen(tx);
    if (!open) return noOpenSession();
    const available = summarize(tx, open).expectedCashCents;
    if (amountCents > available) {
      const message = `En la caja hay ${formatCents(available)} en efectivo`;
      return fail("INSUFFICIENT_CASH", message);
    }
    const timestamp = now.toISOString();
    const row = tx
      .insert(retiros)
      .values({
        id: crypto.randomUUID(),
        sessionId: open.id,
        businessDate: open.businessDate,
        createdAt: timestamp,
        amountCents,
        reason,
        updatedAt: timestamp,
      })
      .returning()
      .get();
    enqueue(tx, "retiros", row);
    return ok(toRetiro(row));
  });
}

export function listRetiros(db: Db, input: unknown): Result<Retiro[]> {
  const parsed = retiroListSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Datos inválidos");
  const rows = db
    .select()
    .from(retiros)
    .where(eq(retiros.sessionId, parsed.data.sessionId))
    .orderBy(asc(retiros.createdAt))
    .all();
  return ok(rows.map(toRetiro));
}
