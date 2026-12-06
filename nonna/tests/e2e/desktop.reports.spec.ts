import { expect, invoke, test } from "./fixtures.ts";

type Created = { data: { id: string } };

test("informa día, mes y año con las ventas de hoy", async ({ page }) => {
  const dish = (await invoke(page, "menu:create", {
    kind: "dish",
    name: "Milanesa",
    priceCents: 850_000,
  })) as Created;
  const drink = (await invoke(page, "menu:create", {
    kind: "drink",
    name: "Agua",
    priceCents: 100_000,
  })) as Created;
  await invoke(page, "session:open", { openingCents: 0 });
  await invoke(page, "comanda:create", {
    paymentMethod: "efectivo",
    lines: [{ itemId: dish.data.id, garnishId: null, quantity: 1 }],
  });
  await invoke(page, "comanda:create", {
    paymentMethod: "tarjeta",
    lines: [{ itemId: drink.data.id, garnishId: null, quantity: 1 }],
  });

  await page.getByRole("button", { name: "Informes", exact: true }).click();
  await expect(page.getByTestId("report-total")).toHaveText("$ 9.500,00");
  await expect(page.getByTestId("report-efectivo")).toHaveText("$ 8.500,00");
  await expect(page.getByTestId("report-tarjeta")).toHaveText("$ 1.000,00");
  await expect(page.getByTestId("report-transferencia")).toHaveText("$ 0,00");
  await expect(page.getByRole("row", { name: /Milanesa 1/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Agua 1/ })).toBeVisible();

  for (const tab of ["Mes", "Año"]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.getByTestId("report-total")).toHaveText("$ 9.500,00");
  }
});

test("un día sin ventas lo dice", async ({ page }) => {
  await page.getByRole("button", { name: "Informes", exact: true }).click();
  await expect(page.getByText("Sin ventas en este período")).toBeVisible();
});
