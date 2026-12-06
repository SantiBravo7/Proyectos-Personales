import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import {
  fail,
  MENU_KINDS,
  type MenuItem,
  type MenuKind,
  ok,
  type Result,
} from "../../shared/ipc.ts";
import type { Db } from "../db/client.ts";
import { menuItems } from "../db/schema.ts";

// Menú: nunca se borra un ítem, se desactiva. El menú no sube a la nube (sin outbox).

const nameSchema = z.string().trim().min(1).max(60);
const priceSchema = z.number().int().min(0).max(100_000_000);
const idSchema = z.string().min(1);

const listSchema = z.object({ includeInactive: z.boolean() });
const createSchema = z.object({
  kind: z.enum(MENU_KINDS),
  name: nameSchema,
  priceCents: priceSchema,
});
const updateSchema = z.object({
  id: idSchema,
  name: nameSchema,
  priceCents: priceSchema,
  sortOrder: z.number().int().min(0),
});
const activeSchema = z.object({ id: idSchema, active: z.boolean() });

const invalid = () => fail("VALIDATION", "Revisá el nombre y el precio");
const notFound = () => fail("NOT_FOUND", "El ítem no existe");
const duplicate = () => fail("DUPLICATE_NAME", "Ya existe un ítem con ese nombre");

function toMenuItem({ nameKey: _nameKey, ...item }: typeof menuItems.$inferSelect): MenuItem {
  return item;
}

function findById(db: Db, id: string) {
  return db.select().from(menuItems).where(eq(menuItems.id, id)).get();
}

// Busca entre todos los ítems del mismo tipo, activos o no.
function nameTaken(db: Db, kind: MenuKind, nameKey: string, exceptId?: string): boolean {
  const match = db
    .select({ id: menuItems.id })
    .from(menuItems)
    .where(
      and(
        eq(menuItems.kind, kind),
        eq(menuItems.nameKey, nameKey),
        exceptId ? ne(menuItems.id, exceptId) : undefined,
      ),
    )
    .get();
  return match !== undefined;
}

export function listMenu(db: Db, input: unknown): Result<MenuItem[]> {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const rows = db
    .select()
    .from(menuItems)
    .where(parsed.data.includeInactive ? undefined : eq(menuItems.active, true))
    .orderBy(
      sql`case ${menuItems.kind} when 'dish' then 0 when 'garnish' then 1 else 2 end`,
      menuItems.sortOrder,
      menuItems.name,
    )
    .all();
  return ok(rows.map(toMenuItem));
}

export function createMenuItem(db: Db, input: unknown, now: Date): Result<MenuItem> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const { kind, name, priceCents } = parsed.data;
  const nameKey = name.toLowerCase();
  if (nameTaken(db, kind, nameKey)) return duplicate();
  const timestamp = now.toISOString();
  const row = db
    .insert(menuItems)
    .values({
      id: crypto.randomUUID(),
      kind,
      name,
      nameKey,
      priceCents,
      active: true,
      sortOrder: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()
    .get();
  return ok(toMenuItem(row));
}

export function updateMenuItem(db: Db, input: unknown, now: Date): Result<MenuItem> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const { id, name, priceCents, sortOrder } = parsed.data;
  const current = findById(db, id);
  if (!current) return notFound();
  const nameKey = name.toLowerCase();
  if (nameTaken(db, current.kind, nameKey, id)) return duplicate();
  const row = db
    .update(menuItems)
    .set({ name, nameKey, priceCents, sortOrder, updatedAt: now.toISOString() })
    .where(eq(menuItems.id, id))
    .returning()
    .get();
  return ok(toMenuItem(row));
}

export function setMenuItemActive(db: Db, input: unknown, now: Date): Result<MenuItem> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Datos inválidos");
  const { id, active } = parsed.data;
  if (!findById(db, id)) return notFound();
  const row = db
    .update(menuItems)
    .set({ active, updatedAt: now.toISOString() })
    .where(eq(menuItems.id, id))
    .returning()
    .get();
  return ok(toMenuItem(row));
}
