import { expect, test } from "@playwright/test";

const noHorizontalScroll = async (page: import("@playwright/test").Page) => {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
};

test("muestra el día completo en el celular sin scroll horizontal", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ventas", level: 1 })).toBeVisible();
  const total = page.getByTestId("report-total");
  await expect(total).toHaveText("$ 33.000,00");
  for (const name of ["Efectivo", "Transferencia", "Tarjeta", "Retiros"]) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Cierres de caja" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comandas" })).toBeVisible();
  await expect(page.getByText("Anulada")).toBeVisible();
  await expect(page.getByText("Plato anulado de prueba")).toHaveCount(0);
  await expect(page.getByText(/^Última sincronización: \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  await expect(page.getByText("Los datos pueden estar desactualizados")).toHaveCount(0);
  await noHorizontalScroll(page);
});

test("también entra en 320 px de ancho", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.getByTestId("report-total")).toBeVisible();
  await noHorizontalScroll(page);
});

test("el mes y el año traen el total del período", async ({ page }) => {
  await page.goto("/");
  for (const tab of ["Mes", "Año"]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.getByTestId("report-total")).toHaveText("$ 33.000,00");
  }
  await expect(page.getByRole("heading", { name: "Comandas" })).toHaveCount(0);
});

test("sin sesión solo ofrece entrar, sin datos", async ({ page }) => {
  await page.goto("/?estado=sin-sesion");
  await expect(page.getByRole("button", { name: "Entrar con Google" })).toBeVisible();
  await expect(page.getByTestId("report-total")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Ventas" })).toHaveCount(0);
});

test("sin acceso lo dice y permite salir", async ({ page }) => {
  await page.goto("/?estado=sin-acceso");
  await expect(page.getByText("Esta cuenta no tiene acceso")).toBeVisible();
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
  await expect(page.getByTestId("report-total")).toHaveCount(0);
});

test("avisa cuando los datos están desactualizados", async ({ page }) => {
  await page.goto("/?estado=desactualizado");
  await expect(page.getByText("Los datos pueden estar desactualizados")).toBeVisible();
  await expect(page.getByText(/Última sincronización/)).toBeVisible();
});
