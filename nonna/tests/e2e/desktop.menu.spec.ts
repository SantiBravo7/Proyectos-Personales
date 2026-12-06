import type { Page } from "@playwright/test";
import { expect, firstPage, launchApp, test } from "./fixtures.ts";

const DISH = "Milanesa napolitana";

async function openMenu(page: Page) {
  await page.getByRole("button", { name: "Menú", exact: true }).click();
}

async function addDish(page: Page, name: string, price: string) {
  const form = page.getByRole("form", { name: "Nuevo producto" });
  await form.getByLabel("Nombre").fill(name);
  await form.getByLabel("Precio").fill(price);
  await form.getByRole("button", { name: "Agregar" }).click();
}

test("la navegación tiene las seis secciones con botones de 48 px o más", async ({ page }) => {
  for (const name of ["Vender", "Caja", "Historial", "Informes", "Menú", "Ajustes"]) {
    const button = page.getByRole("button", { name, exact: true });
    await expect(button).toBeVisible();
    expect((await button.boundingBox())?.height, name).toBeGreaterThanOrEqual(48);
  }
});

test("un precio inválido no crea nada", async ({ page }) => {
  await openMenu(page);
  await addDish(page, "Tarta", "abc");
  await expect(page.getByRole("alert")).toHaveText("Precio inválido");
  await expect(page.getByText("Todavía no cargaste productos")).toBeVisible();
});

test("crear, persistir tras reabrir y desactivar un plato", async ({ dataDir }) => {
  const first = await launchApp(dataDir);
  try {
    const page = await firstPage(first);
    await openMenu(page);
    await addDish(page, DISH, "9.500");
    const row = page.getByRole("listitem").filter({ hasText: DISH });
    await expect(row).toContainText("$ 9.500,00");
  } finally {
    await first.close();
  }

  const second = await launchApp(dataDir);
  try {
    const page = await firstPage(second);
    await openMenu(page);
    const row = page.getByRole("listitem").filter({ hasText: DISH });
    await expect(row).toContainText("$ 9.500,00");

    await row.getByRole("button", { name: "Desactivar" }).click();
    await expect(row).toHaveCount(0);

    await page.getByRole("checkbox", { name: "Solo activos" }).uncheck();
    await expect(row).toContainText("Inactivo");
  } finally {
    await second.close();
  }
});
