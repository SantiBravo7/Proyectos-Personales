// Genera una base de DEMOSTRACIÓN con menú y ventas ficticias para probar Informes e Historial.
// Uso: node scripts/seed-demo.ts [carpeta] [--force]   (por defecto .tmp/demo)
// Después: NONNA_DATA_DIR=.tmp/demo pnpm dev   (o con el ejecutable empaquetado).
// Nunca toca %APPDATA%\Nonna: escribe solo en la carpeta indicada.
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { openDatabase } from "../src/main/db/client.ts";
import {
  closeSession,
  createRetiro,
  getCurrentSession,
  openSession,
} from "../src/main/services/cash.ts";
import { createComanda, voidComanda } from "../src/main/services/comandas.ts";
import { createMenuItem } from "../src/main/services/menu.ts";
import { PAYMENT_METHODS } from "../src/shared/ipc.ts";

const DAYS = 60;
const args = process.argv.slice(2);
const force = args.includes("--force");
const dir = resolve(args.find((a) => !a.startsWith("--")) ?? ".tmp/demo");
const file = join(dir, "nonna.db");

if (existsSync(file)) {
  if (!force) {
    console.error(`Ya existe ${file}. Usá --force para recrearla (solo carpetas de demostración).`);
    process.exit(1);
  }
  for (const suffix of ["", "-wal", "-shm"]) rmSync(file + suffix, { force: true });
}
mkdirSync(dir, { recursive: true });

// Generador pseudoaleatorio fijo: la demo sale igual cada vez.
let seed = 20261215;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T;

const { db, close } = openDatabase(file, resolve("drizzle"));

const MENU = {
  dish: [
    ["Milanesa napolitana", 9500],
    ["Milanesa de pollo", 8200],
    ["Pollo al horno", 8800],
    ["Bife a la criolla", 10500],
    ["Ravioles de ricota", 7600],
    ["Ñoquis de papa", 7000],
    ["Tarta de verdura", 5200],
    ["Empanadas de carne (docena)", 14400],
    ["Pizza muzzarella", 9000],
    ["Canelones de verdura", 7900],
  ],
  garnish: [
    ["Papas fritas", 2800],
    ["Puré de papas", 2400],
    ["Ensalada mixta", 2200],
    ["Arroz blanco", 1800],
  ],
  drink: [
    ["Gaseosa 500 ml", 2600],
    ["Agua mineral", 1800],
    ["Cerveza 473 ml", 3400],
    ["Jugo de naranja", 2900],
  ],
} as const;

const ids = { dish: [] as string[], garnish: [] as string[], drink: [] as string[] };
const t0 = new Date(2026, 0, 1);
for (const [kind, items] of Object.entries(MENU) as [
  keyof typeof MENU,
  readonly (readonly [string, number])[],
][]) {
  for (const [name, pesos] of items) {
    const r = createMenuItem(db, { kind, name, priceCents: pesos * 100 }, t0);
    if (!r.ok) throw new Error(`menú: ${r.error.message}`);
    ids[kind].push(r.data.id);
  }
}

function sellOne(at: Date): void {
  const lines: { itemId: string; garnishId: string | null; quantity: number }[] = [];
  const count = int(1, 3);
  for (let i = 0; i < count; i++) {
    if (rand() < 0.75) {
      lines.push({
        itemId: pick(ids.dish),
        garnishId: rand() < 0.6 ? pick(ids.garnish) : null,
        quantity: rand() < 0.2 ? 2 : 1,
      });
    } else {
      lines.push({ itemId: pick(ids.drink), garnishId: null, quantity: int(1, 2) });
    }
  }
  const method = pick(rand() < 0.55 ? ["efectivo"] : PAYMENT_METHODS);
  const result = createComanda(db, { paymentMethod: method, lines }, at);
  if (!result.ok) throw new Error(`comanda: ${result.error.message}`);
  // Algunas comandas se anulan el mismo día (solo se puede con la caja abierta).
  if (rand() < 0.05) {
    const motivo = pick(["Error de carga", "Cliente se arrepintió", null]);
    voidComanda(db, { id: result.data.id, reason: motivo }, new Date(at.getTime() + 60_000));
  }
}

const now = new Date();
let comandas = 0;
for (let back = DAYS; back >= 0; back--) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  if (day.getDay() === 1 && back > 0) continue; // los lunes no abre
  const isToday = back === 0;
  const opening = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8, 30);
  if (isToday && now <= opening) continue;
  const o = openSession(db, { openingCents: int(5, 20) * 100_00 }, opening);
  if (!o.ok) throw new Error(`apertura: ${o.error.message}`);

  const weekend = day.getDay() === 0 || day.getDay() === 6;
  const total = int(weekend ? 28 : 15, weekend ? 45 : 30);
  const endMin = isToday ? Math.floor((now.getTime() - opening.getTime()) / 60_000) - 2 : 13 * 60;
  const times = Array.from({ length: total }, () => int(5, Math.max(6, endMin))).sort(
    (a, b) => a - b,
  );
  let withdrew = false;
  for (const minutes of times) {
    const at = new Date(opening.getTime() + minutes * 60_000);
    if (at > now) break;
    sellOne(at);
    comandas++;
    if (!withdrew && rand() < 0.04) {
      withdrew = true;
      createRetiro(
        db,
        {
          amountCents: int(5, 15) * 1_000_00,
          reason: pick(["Pago a proveedor", "Compra de verdura", "Cambio"]),
        },
        new Date(at.getTime() + 120_000),
      );
    }
  }
  if (isToday) continue; // hoy la caja queda abierta para probar vender y anular
  const current = getCurrentSession(db);
  if (!current.ok || !current.data) throw new Error("sin sesión abierta");
  const diff = rand() < 0.7 ? 0 : int(-5, 5) * 100_00;
  const closing = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 15, 0);
  const c = closeSession(
    db,
    { countedCents: Math.max(0, current.data.expectedCashCents + diff) },
    closing,
  );
  if (!c.ok) throw new Error(`cierre: ${c.error.message}`);
}
close();
console.log(`Demo lista en ${dir}: ${comandas} comandas en ${DAYS} días, caja de hoy abierta.`);
