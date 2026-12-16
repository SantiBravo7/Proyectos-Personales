import { describe, expect, it } from "vitest";
import { nextOrder, type SortOrder, sortItems } from "../../src/shared/sort.ts";

const ITEMS = [
  { name: "Zapallitos", priceCents: 300 },
  { name: "Asado", priceCents: 1200 },
  { name: "Ñoquis", priceCents: 700 },
  { name: "Milanesa", priceCents: 700 },
];
const names = (order: SortOrder) => sortItems(ITEMS, order).map((item) => item.name);

describe("orden de productos", () => {
  it("Precio: 1 clic mayor a menor, 2 clics menor a mayor, 3 clics desactiva", () => {
    const one = nextOrder(null, "precio");
    const two = nextOrder(one, "precio");
    expect(one).toEqual({ key: "precio", dir: "desc" });
    expect(two).toEqual({ key: "precio", dir: "asc" });
    expect(nextOrder(two, "precio")).toBeNull();
  });

  it("Plato: 1 clic A-Z, 2 clics desactiva; cambiar de botón reinicia el ciclo", () => {
    const plato = nextOrder(null, "plato");
    expect(plato).toEqual({ key: "plato", dir: "asc" });
    expect(nextOrder(plato, "plato")).toBeNull();
    expect(nextOrder(plato, "precio")).toEqual({ key: "precio", dir: "desc" });
    expect(nextOrder({ key: "precio", dir: "asc" }, "plato")).toEqual(plato);
  });

  it("ordena por precio y desempata por nombre", () => {
    expect(names({ key: "precio", dir: "desc" })).toEqual([
      "Asado",
      "Milanesa",
      "Ñoquis",
      "Zapallitos",
    ]);
    expect(names({ key: "precio", dir: "asc" })).toEqual([
      "Zapallitos",
      "Milanesa",
      "Ñoquis",
      "Asado",
    ]);
  });

  it("ordena alfabético respetando la Ñ, y sin orden deja la lista como vino", () => {
    expect(names({ key: "plato", dir: "asc" })).toEqual([
      "Asado",
      "Milanesa",
      "Ñoquis",
      "Zapallitos",
    ]);
    expect(names(null)).toEqual(ITEMS.map((item) => item.name));
  });

  it("no modifica la lista original", () => {
    const copy = [...ITEMS];
    sortItems(ITEMS, { key: "precio", dir: "asc" });
    expect(ITEMS).toEqual(copy);
  });
});
