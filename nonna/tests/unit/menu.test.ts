import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DbHandle, openDatabase } from "../../src/main/db/client.ts";
import {
  createMenuItem,
  listMenu,
  setMenuItemActive,
  updateMenuItem,
} from "../../src/main/services/menu.ts";
import type { MenuItem, Result } from "../../src/shared/ipc.ts";

const NOW = new Date(2026, 11, 5, 12, 0);
const POLLO = { kind: "dish", name: "Pollo al spiedo", priceCents: 850000 };

let handle: DbHandle;
beforeEach(() => {
  handle = openDatabase(":memory:", "drizzle");
});
afterEach(() => handle.close());

function data<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}

const code = (result: Result<unknown>) => (result.ok ? null : result.error.code);
const all = (): MenuItem[] => data(listMenu(handle.db, { includeInactive: true }));
const create = (input: unknown) => createMenuItem(handle.db, input, NOW);

describe("menú", () => {
  it("crea un ítem activo con id UUID", () => {
    const item = data(create(POLLO));
    expect(item.id).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(item).toMatchObject({ ...POLLO, active: true, createdAt: NOW.toISOString() });
    expect(all()).toEqual([item]);
  });

  it("rechaza nombres repetidos del mismo tipo, también contra inactivos", () => {
    const first = data(create(POLLO));
    data(setMenuItemActive(handle.db, { id: first.id, active: false }, NOW));
    expect(code(create({ ...POLLO, name: "  POLLO AL SPIEDO " }))).toBe("DUPLICATE_NAME");

    const other = data(create({ ...POLLO, name: "Matambre" }));
    const before = all();
    const change = { id: other.id, name: "pollo al spiedo", priceCents: 1, sortOrder: 0 };
    expect(code(updateMenuItem(handle.db, change, NOW))).toBe("DUPLICATE_NAME");
    expect(all()).toEqual(before);

    expect(create({ ...POLLO, kind: "drink" }).ok).toBe(true);
  });

  it("valida la entrada sin escribir nada", () => {
    for (const input of [
      { ...POLLO, priceCents: -1 },
      { ...POLLO, priceCents: 10.5 },
      { ...POLLO, name: "   " },
      { ...POLLO, kind: "postre" },
    ]) {
      expect(code(create(input))).toBe("VALIDATION");
    }
    expect(all()).toEqual([]);
  });

  it("desactiva sin borrar", () => {
    const item = data(create(POLLO));
    data(setMenuItemActive(handle.db, { id: item.id, active: false }, NOW));
    expect(data(listMenu(handle.db, { includeInactive: false }))).toEqual([]);
    expect(all().map((row) => row.id)).toEqual([item.id]);
  });

  it("actualiza y permite conservar el propio nombre", () => {
    const item = data(create(POLLO));
    const change = { id: item.id, name: POLLO.name, priceCents: 900000, sortOrder: 2 };
    expect(data(updateMenuItem(handle.db, change, NOW))).toMatchObject(change);
  });

  it("devuelve NOT_FOUND para un id inexistente", () => {
    const change = { id: "no-existe", name: "X", priceCents: 1, sortOrder: 0 };
    expect(code(updateMenuItem(handle.db, change, NOW))).toBe("NOT_FOUND");
    expect(code(setMenuItemActive(handle.db, { id: "no-existe", active: true }, NOW))).toBe(
      "NOT_FOUND",
    );
  });

  it("ordena por tipo, orden y nombre", () => {
    create({ kind: "drink", name: "Agua", priceCents: 1 });
    create({ kind: "garnish", name: "Puré", priceCents: 1 });
    create({ kind: "dish", name: "Tarta", priceCents: 1 });
    create({ kind: "dish", name: "Asado", priceCents: 1 });
    expect(all().map((item) => item.name)).toEqual(["Asado", "Tarta", "Puré", "Agua"]);
  });
});
