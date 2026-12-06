import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { MENU_KINDS, PAYMENT_METHODS } from "../../shared/ipc.ts";

// Esquema local: única fuente. Después de editarlo: `pnpm db:generate`.
// Los check usan nombres de columna sin tabla (SQLite no acepta columnas calificadas en CHECK).

export const menuItems = sqliteTable(
  "menu_items",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: MENU_KINDS }).notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    priceCents: integer("price_cents").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("menu_items_kind_name_key_unique").on(t.kind, t.nameKey),
    check("menu_items_kind_check", sql`kind in ('dish', 'garnish', 'drink')`),
    check("menu_items_price_check", sql`price_cents >= 0`),
  ],
);

export const cashSessions = sqliteTable(
  "cash_sessions",
  {
    id: text("id").primaryKey(),
    businessDate: text("business_date").notNull(),
    openedAt: text("opened_at").notNull(),
    openingCents: integer("opening_cents").notNull(),
    closedAt: text("closed_at"),
    cashSalesCents: integer("cash_sales_cents"),
    retirosCents: integer("retiros_cents"),
    expectedCents: integer("expected_cents"),
    countedCents: integer("counted_cents"),
    differenceCents: integer("difference_cents"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("cash_sessions_business_date_idx").on(t.businessDate),
    index("cash_sessions_closed_at_idx").on(t.closedAt),
    check("cash_sessions_opening_check", sql`opening_cents >= 0`),
  ],
);

export const comandas = sqliteTable(
  "comandas",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => cashSessions.id, { onDelete: "restrict" }),
    number: integer("number").notNull(),
    businessDate: text("business_date").notNull(),
    createdAt: text("created_at").notNull(),
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS }).notNull(),
    totalCents: integer("total_cents").notNull(),
    voidedAt: text("voided_at"),
    voidReason: text("void_reason"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("comandas_session_number_unique").on(t.sessionId, t.number),
    index("comandas_business_date_idx").on(t.businessDate),
    index("comandas_created_at_idx").on(t.createdAt),
    check(
      "comandas_payment_check",
      sql`payment_method in ('efectivo', 'transferencia', 'tarjeta')`,
    ),
    check("comandas_total_check", sql`total_cents >= 0`),
  ],
);

export const comandaLines = sqliteTable(
  "comanda_lines",
  {
    id: text("id").primaryKey(),
    comandaId: text("comanda_id")
      .notNull()
      .references(() => comandas.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    itemId: text("item_id")
      .notNull()
      .references(() => menuItems.id, { onDelete: "restrict" }),
    itemKind: text("item_kind", { enum: ["dish", "drink"] }).notNull(),
    itemName: text("item_name").notNull(),
    itemUnitCents: integer("item_unit_cents").notNull(),
    garnishId: text("garnish_id").references(() => menuItems.id, { onDelete: "restrict" }),
    garnishName: text("garnish_name"),
    garnishUnitCents: integer("garnish_unit_cents").notNull().default(0),
    quantity: integer("quantity").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
  },
  (t) => [
    index("comanda_lines_comanda_id_idx").on(t.comandaId),
    check("comanda_lines_kind_check", sql`item_kind in ('dish', 'drink')`),
    check("comanda_lines_quantity_check", sql`quantity between 1 and 99`),
  ],
);

export const retiros = sqliteTable(
  "retiros",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => cashSessions.id, { onDelete: "restrict" }),
    businessDate: text("business_date").notNull(),
    createdAt: text("created_at").notNull(),
    amountCents: integer("amount_cents").notNull(),
    reason: text("reason").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("retiros_session_id_idx").on(t.sessionId),
    check("retiros_amount_check", sql`amount_cents > 0`),
  ],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const outbox = sqliteTable(
  "outbox",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    nextAttemptAt: text("next_attempt_at"),
  },
  (t) => [
    index("outbox_next_attempt_at_idx").on(t.nextAttemptAt),
    check(
      "outbox_entity_check",
      sql`entity in ('cash_sessions', 'comandas', 'comanda_lines', 'retiros')`,
    ),
  ],
);
