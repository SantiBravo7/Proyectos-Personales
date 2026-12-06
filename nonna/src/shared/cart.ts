// Carrito: funciones puras. Los precios del carrito son solo para mostrar; al cobrar, el proceso
// main vuelve a leerlos de la base.
import type { MenuItem } from "./ipc.ts";

export const MAX_QUANTITY = 99;

export type CartLine = {
  itemId: string;
  itemName: string;
  itemUnitCents: number;
  garnishId: string | null;
  garnishName: string | null;
  garnishUnitCents: number;
  quantity: number;
};

export function lineTotalCents(
  itemUnitCents: number,
  garnishUnitCents: number,
  quantity: number,
): number {
  return (itemUnitCents + garnishUnitCents) * quantity;
}

export function cartTotalCents(
  lines: readonly Pick<CartLine, "itemUnitCents" | "garnishUnitCents" | "quantity">[],
): number {
  return lines.reduce(
    (total, line) =>
      total + lineTotalCents(line.itemUnitCents, line.garnishUnitCents, line.quantity),
    0,
  );
}

const clamp = (quantity: number) => Math.min(MAX_QUANTITY, Math.max(1, quantity));

export function changeQuantity(cart: CartLine[], index: number, delta: number): CartLine[] {
  return cart.map((line, i) =>
    i === index ? { ...line, quantity: clamp(line.quantity + delta) } : line,
  );
}

export function addToCart(cart: CartLine[], item: MenuItem, garnish: MenuItem | null): CartLine[] {
  const garnishId = garnish?.id ?? null;
  const index = cart.findIndex((line) => line.itemId === item.id && line.garnishId === garnishId);
  if (index >= 0) return changeQuantity(cart, index, 1);
  return [
    ...cart,
    {
      itemId: item.id,
      itemName: item.name,
      itemUnitCents: item.priceCents,
      garnishId,
      garnishName: garnish?.name ?? null,
      garnishUnitCents: garnish?.priceCents ?? 0,
      quantity: 1,
    },
  ];
}

export function removeLine(cart: CartLine[], index: number): CartLine[] {
  return cart.filter((_, i) => i !== index);
}
