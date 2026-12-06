import type { Page } from "@playwright/test";
import { expect, invoke, test } from "./fixtures.ts";

type Created = { ok: boolean; data: { id: string } };

async function sell(page: Page, itemId: string, garnishId: string | null, method: string) {
  await invoke(page, "comanda:create", {
    paymentMethod: method,
    lines: [{ itemId, garnishId, quantity: 1 }],
  });
}

async function prepare(page: Page) {
  const dish = (await invoke(page, "menu:create", {
    kind: "dish",
    name: "Milanesa",
    priceCents: 850_000,
  })) as Created;
  const garnish = (await invoke(page, "menu:create", {
    kind: "garnish",
    name: "Papas fritas",
    priceCents: 200_000,
  })) as Created;
  const drink = (await invoke(page, "menu:create", {
    kind: "drink",
    name: "Agua",
    priceCents: 100_000,
  })) as Created;
  await invoke(page, "session:open", { openingCents: 0 });
  return { dish: dish.data.id, garnish: garnish.data.id, drink: drink.data.id };
}

const openHistory = (page: Page) =>
  page.getByRole("button", { name: "Historial", exact: true }).click();

test("lista las comandas de hoy, las más nuevas primero, y filtra por ítem", async ({ page }) => {
  const ids = await prepare(page);
  await sell(page, ids.dish, ids.garnish, "efectivo");
  await sell(page, ids.drink, null, "tarjeta");
  await openHistory(page);

  const rows = page.getByRole("list").getByRole("button");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("#2");
  await expect(rows.first()).toContainText("Tarjeta");
  await expect(rows.first()).toContainText("$ 1.000,00");
  await expect(rows.last()).toContainText("#1");
  await expect(rows.last()).toContainText("Efectivo");
  await expect(rows.last()).toContainText("$ 10.500,00");

  await page.getByLabel("Buscar").fill("papas");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("#1");
});

test("anula una comanda de la caja abierta y Caja la excluye", async ({ page }) => {
  const ids = await prepare(page);
  await sell(page, ids.drink, null, "efectivo");
  await sell(page, ids.dish, null, "efectivo");
  await openHistory(page);

  await page.getByRole("button", { name: /^#2/ }).click();
  await page.getByRole("button", { name: "Anular comanda" }).click();
  await page.getByRole("button", { name: "Confirmar anulación" }).click();

  const row = page.getByRole("button", { name: /^#2/ });
  await expect(row).toContainText("Anulada");
  await expect(row).toBeVisible();
  await page.getByRole("button", { name: "Caja", exact: true }).click();
  await expect(page.getByTestId("total-efectivo")).toHaveText("$ 1.000,00");
});

test("una comanda de una caja cerrada no se puede anular", async ({ page }) => {
  const ids = await prepare(page);
  await sell(page, ids.drink, null, "efectivo");
  await invoke(page, "session:close", { countedCents: 100_000 });
  await invoke(page, "session:open", { openingCents: 0 });
  await openHistory(page);

  await page.getByRole("button", { name: /^#1/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Agua");
  await expect(dialog.getByRole("button", { name: "Anular comanda" })).toHaveCount(0);
});
