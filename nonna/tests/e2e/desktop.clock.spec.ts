import { expect, invoke, test } from "./fixtures.ts";

const WARNING = "La fecha u hora del equipo parece atrasada";

test("avisa cuando el reloj quedó atrás de la última comanda", async ({ page }) => {
  const dish = (await invoke(page, "menu:create", {
    kind: "dish",
    name: "Milanesa",
    priceCents: 850_000,
  })) as { data: { id: string } };
  await invoke(page, "session:open", { openingCents: 0 });
  await invoke(page, "comanda:create", {
    paymentMethod: "efectivo",
    lines: [{ itemId: dish.data.id, garnishId: null, quantity: 1 }],
  });

  await page.getByRole("button", { name: "Historial", exact: true }).click();
  await expect(page.getByText(WARNING)).toBeHidden();

  // Solo se mueve el reloj de la ventana: dos días antes de la comanda recién guardada.
  await page.clock.setFixedTime(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000));
  await page.getByRole("button", { name: "Caja", exact: true }).click();
  await expect(page.getByText(WARNING)).toBeVisible();
});
