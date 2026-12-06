import type { Page } from "@playwright/test";
import { expect, invoke, test } from "./fixtures.ts";

// Prepara menú y caja por IPC y vuelve a entrar a Vender para recargar los datos.
async function prepare(page: Page) {
  for (const item of [
    { kind: "dish", name: "Milanesa", priceCents: 850_000 },
    { kind: "garnish", name: "Papas fritas", priceCents: 200_000 },
    { kind: "drink", name: "Agua", priceCents: 100_000 },
  ]) {
    await invoke(page, "menu:create", item);
  }
  await invoke(page, "session:open", { openingCents: 0 });
  await page.getByRole("button", { name: "Caja", exact: true }).click();
  await page.getByRole("button", { name: "Vender", exact: true }).click();
}

const charge = (page: Page) => page.getByRole("button", { name: "Cobrar" });
const total = (page: Page) => page.getByTestId("cart-total");

async function addDish(page: Page, garnish: RegExp | string) {
  await page.getByRole("button", { name: /^Milanesa/ }).click();
  await page
    .getByRole("dialog", { name: "Guarnición" })
    .getByRole("button", { name: garnish })
    .click();
}

test("sin caja abierta manda a Caja y no deja cobrar", async ({ page }) => {
  await expect(page.getByText("Abrí la caja para vender")).toBeVisible();
  await expect(charge(page)).toBeDisabled();
  await page.getByRole("button", { name: "Ir a Caja" }).click();
  await expect(page.getByRole("button", { name: "Abrir caja" })).toBeVisible();
});

test("arma una comanda con guarnición, la cobra y suma en Caja", async ({ page }) => {
  await prepare(page);
  await expect(charge(page)).toBeDisabled();
  await addDish(page, /Papas fritas/);
  await expect(charge(page)).toBeDisabled();
  await addDish(page, /Papas fritas/);
  await page.getByRole("button", { name: "Efectivo" }).click();
  await expect(total(page)).toHaveText("$ 21.000,00");
  await expect(charge(page)).toBeEnabled();
  await expect(charge(page)).toBeInViewport({ ratio: 1 });

  await charge(page).click();
  await expect(page.getByText("Comanda #1 guardada")).toBeVisible();
  await expect(total(page)).toHaveText("$ 0,00");
  await expect(page.getByRole("button", { name: "Efectivo" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.getByRole("button", { name: "Caja", exact: true }).click();
  await expect(page.getByTestId("total-efectivo")).toHaveText("$ 21.000,00");
});

test("sin guarnición cobra solo el plato; cantidades y quitar", async ({ page }) => {
  await prepare(page);
  await addDish(page, "Sin guarnición");
  await expect(total(page)).toHaveText("$ 8.500,00");
  await page.getByRole("button", { name: /^Agua/ }).click();
  await page.getByRole("button", { name: "Sumar uno a Agua" }).click();
  await expect(total(page)).toHaveText("$ 10.500,00");
  await page.getByRole("button", { name: "Restar uno a Agua" }).click();
  await expect(total(page)).toHaveText("$ 9.500,00");
  for (const button of await page.getByRole("button", { name: "Quitar" }).all()) {
    await expect(button).toBeVisible();
  }
  await page.getByRole("button", { name: "Quitar" }).first().click();
  await page.getByRole("button", { name: "Quitar" }).click();
  await page.getByRole("button", { name: "Tarjeta" }).click();
  await expect(charge(page)).toBeDisabled();
});
