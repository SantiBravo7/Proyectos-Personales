// Orden de las listas de productos (Menú y Vender). Puro: sin React ni base de datos.

export type SortKey = "precio" | "plato";
export type SortDir = "asc" | "desc";
export type SortOrder = { key: SortKey; dir: SortDir } | null;

// Precio: 1.er clic mayor a menor, 2.º menor a mayor, 3.º desactiva. Plato: A-Z y desactiva.
export function nextOrder(current: SortOrder, clicked: SortKey): SortOrder {
  if (clicked === "plato") return current?.key === "plato" ? null : { key: "plato", dir: "asc" };
  if (current?.key !== "precio") return { key: "precio", dir: "desc" };
  return current.dir === "desc" ? { key: "precio", dir: "asc" } : null;
}

type Sortable = { name: string; priceCents: number };

const byName = (a: Sortable, b: Sortable) => a.name.localeCompare(b.name, "es");

export function sortItems<T extends Sortable>(items: readonly T[], order: SortOrder): T[] {
  if (order === null) return [...items];
  if (order.key === "plato") return [...items].sort(byName);
  const sign = order.dir === "desc" ? -1 : 1;
  return [...items].sort((a, b) => sign * (a.priceCents - b.priceCents) || byName(a, b));
}
