import { and, asc, count, desc, eq, gte, inArray, isNull, lte, max, or, sql } from "drizzle-orm";
import { z } from "zod";
import { cartTotalCents, lineTotalCents, MAX_QUANTITY } from "../../shared/cart.ts";
import {
  type Comanda,
  type ComandaLine,
  fail,
  ok,
  PAYMENT_METHODS,
  type Result,
} from "../../shared/ipc.ts";
import type { Db } from "../db/client.ts";
import { cashSessions, comandaLines, comandas, menuItems } from "../db/schema.ts";
import { enqueue } from "./sync.ts";

// Comandas: nunca se borran, se anulan. Cada línea guarda nombre y precio del momento.

const createSchema = z.object({
  paymentMethod: z.enum(PAYMENT_METHODS),
  lines: z
    .array(
      z.object({
        itemId: z.uuid(),
        garnishId: z.uuid().nullable(),
        quantity: z.number().int().min(1).max(MAX_QUANTITY),
      }),
    )
    .min(1)
    .max(50),
});
const voidSchema = z.object({ id: z.uuid(), reason: z.string().trim().max(200).nullable() });
const getSchema = z.object({ id: z.uuid() });
const listSchema = z.object({
  fromDate: z.iso.date().nullable(),
  toDate: z.iso.date().nullable(),
  query: z.string().trim().max(100),
  paymentMethod: z.enum(PAYMENT_METHODS).nullable(),
  includeVoided: z.boolean(),
  limit: z.number().int().min(1).max(500),
  offset: z.number().int().min(0),
});

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Reader = Db | Tx;
type ComandaRow = typeof comandas.$inferSelect;
type NewLine = typeof comandaLines.$inferInsert;
type LineInput = z.infer<typeof createSchema>["lines"][number];

const invalid = () => fail("VALIDATION", "Los datos de la comanda no son válidos");
const notFound = () => fail("NOT_FOUND", "La comanda no existe");

// Agrega las líneas y si la sesión ya cerró.
function toComandas(db: Reader, rows: ComandaRow[]): Comanda[] {
  if (rows.length === 0) return [];
  const lines = db
    .select()
    .from(comandaLines)
    .where(
      inArray(
        comandaLines.comandaId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(comandaLines.position))
    .all();
  const sessions = db
    .select({ id: cashSessions.id, closedAt: cashSessions.closedAt })
    .from(cashSessions)
    .where(
      inArray(
        cashSessions.id,
        rows.map((row) => row.sessionId),
      ),
    )
    .all();
  const closed = new Set(sessions.filter((s) => s.closedAt !== null).map((s) => s.id));
  return rows.map(({ updatedAt: _updatedAt, ...row }) => ({
    ...row,
    sessionClosed: closed.has(row.sessionId),
    lines: lines
      .filter((line) => line.comandaId === row.id)
      .map(({ comandaId: _comandaId, ...line }): ComandaLine => line),
  }));
}

function findComanda(db: Reader, id: string): Comanda | undefined {
  const row = db.select().from(comandas).where(eq(comandas.id, id)).get();
  return row ? toComandas(db, [row])[0] : undefined;
}

function findItem(db: Reader, id: string) {
  return db.select().from(menuItems).where(eq(menuItems.id, id)).get();
}

const inactive = (name: string) => fail("INACTIVE_ITEM", `"${name}" está desactivado`);
const missing = () => fail("NOT_FOUND", "Un producto de la comanda no existe");

// Precios y nombres salen siempre de la base, nunca del renderer.
function buildLine(
  db: Reader,
  input: LineInput,
  comandaId: string,
  position: number,
): Result<NewLine> {
  const item = findItem(db, input.itemId);
  if (!item) return missing();
  if (!item.active) return inactive(item.name);
  if (item.kind === "garnish") return invalid();
  let garnish: typeof item | null = null;
  if (input.garnishId !== null) {
    if (item.kind !== "dish") return invalid();
    const found = findItem(db, input.garnishId);
    if (!found) return missing();
    if (!found.active) return inactive(found.name);
    if (found.kind !== "garnish") return invalid();
    garnish = found;
  }
  const garnishUnitCents = garnish?.priceCents ?? 0;
  return ok({
    id: crypto.randomUUID(),
    comandaId,
    position,
    itemId: item.id,
    itemKind: item.kind,
    itemName: item.name,
    itemUnitCents: item.priceCents,
    garnishId: garnish?.id ?? null,
    garnishName: garnish?.name ?? null,
    garnishUnitCents,
    quantity: input.quantity,
    lineTotalCents: lineTotalCents(item.priceCents, garnishUnitCents, input.quantity),
  });
}

export function createComanda(db: Db, input: unknown, now: Date): Result<Comanda> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const { paymentMethod, lines } = parsed.data;
  return db.transaction((tx) => {
    const session = tx.select().from(cashSessions).where(isNull(cashSessions.closedAt)).get();
    if (!session) return fail("NO_OPEN_SESSION", "La caja está cerrada");

    const id = crypto.randomUUID();
    const rows: NewLine[] = [];
    for (const [position, line] of lines.entries()) {
      const built = buildLine(tx, line, id, position);
      if (!built.ok) return built;
      rows.push(built.data);
    }

    const last = tx
      .select({ number: max(comandas.number) })
      .from(comandas)
      .where(eq(comandas.sessionId, session.id))
      .get();
    const timestamp = now.toISOString();
    const comandaRow = tx
      .insert(comandas)
      .values({
        id,
        sessionId: session.id,
        number: (last?.number ?? 0) + 1,
        businessDate: session.businessDate,
        createdAt: timestamp,
        paymentMethod,
        totalCents: cartTotalCents(
          rows.map((row) => ({ ...row, garnishUnitCents: row.garnishUnitCents ?? 0 })),
        ),
        updatedAt: timestamp,
      })
      .returning()
      .get();
    tx.insert(comandaLines).values(rows).run();
    enqueue(tx, "comandas", comandaRow);
    for (const row of rows) enqueue(tx, "comanda_lines", row);
    const created = findComanda(tx, id);
    if (!created) throw new Error("La comanda recién creada no se pudo leer");
    return ok(created);
  });
}

export function getComanda(db: Db, input: unknown): Result<Comanda> {
  const parsed = getSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const comanda = findComanda(db, parsed.data.id);
  return comanda ? ok(comanda) : notFound();
}

export function voidComanda(db: Db, input: unknown, now: Date): Result<Comanda> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const { id, reason } = parsed.data;
  return db.transaction((tx) => {
    const current = findComanda(tx, id);
    if (!current) return notFound();
    if (current.voidedAt !== null) {
      return fail("ALREADY_VOIDED", "La comanda ya estaba anulada");
    }
    if (current.sessionClosed) {
      return fail("SESSION_CLOSED", "No se puede anular: esa caja ya se cerró");
    }
    const timestamp = now.toISOString();
    const voidReason = reason || null;
    const voided = tx
      .update(comandas)
      .set({ voidedAt: timestamp, voidReason, updatedAt: timestamp })
      .where(eq(comandas.id, id))
      .returning()
      .get();
    enqueue(tx, "comandas", voided);
    return ok({ ...current, voidedAt: timestamp, voidReason });
  });
}

// Número exacto, o parte del nombre de un plato o guarnición.
function matches(query: string) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const byName = sql`exists (select 1 from ${comandaLines} where ${comandaLines.comandaId} = ${comandas.id} and (${comandaLines.itemName} like ${pattern} escape '\\' or ${comandaLines.garnishName} like ${pattern} escape '\\'))`;
  return /^\d+$/.test(query) ? or(eq(comandas.number, Number(query)), byName) : byName;
}

export function listComandas(db: Db, input: unknown): Result<{ items: Comanda[]; total: number }> {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "El filtro no es válido");
  const { fromDate, toDate, query, paymentMethod, includeVoided, limit, offset } = parsed.data;
  const where = and(
    fromDate ? gte(comandas.businessDate, fromDate) : undefined,
    toDate ? lte(comandas.businessDate, toDate) : undefined,
    paymentMethod ? eq(comandas.paymentMethod, paymentMethod) : undefined,
    includeVoided ? undefined : isNull(comandas.voidedAt),
    query ? matches(query) : undefined,
  );
  const rows = db
    .select()
    .from(comandas)
    .where(where)
    .orderBy(desc(comandas.createdAt), desc(comandas.number))
    .limit(limit)
    .offset(offset)
    .all();
  const total = db.select({ n: count() }).from(comandas).where(where).get()?.n ?? 0;
  return ok({ items: toComandas(db, rows), total });
}
