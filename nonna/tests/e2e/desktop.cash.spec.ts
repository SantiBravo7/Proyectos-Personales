import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

async function openCash(page: Page, opening: string) {
  await page.getByRole("button", { name: "Caja", exact: true }).click();
  await page.getByLabel("Fondo inicial").fill(opening);
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await expect(page.getByText("Caja abierta")).toBeVisible();
}

test("abre la caja con fondo cero", async ({ page }) => {
  await openCash(page, "0");
  for (const method of ["efectivo", "transferencia", "tarjeta"]) {
    await expect(page.getByTestId(`total-${method}`)).toHaveText("$ 0,00");
  }
});

test("registra un retiro y exige el motivo", async ({ page }) => {
  await openCash(page, "2.000");
  await page.getByRole("button", { name: "Retiro", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Retiro de efectivo" });
  await dialog.getByLabel("Monto").fill("1.500");
  await dialog.getByRole("button", { name: "Registrar retiro" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Ingresá un motivo");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("No hay retiros")).toBeVisible();

  await page.getByRole("button", { name: "Retiro", exact: true }).click();
  await dialog.getByLabel("Monto").fill("1.500");
  await dialog.getByLabel("Motivo").fill("Compra de pan");
  await dialog.getByRole("button", { name: "Registrar retiro" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Compra de pan" });
  await expect(row).toContainText(/\d{2}:\d{2}/);
  await expect(row).toContainText("$ 1.500,00");
  await expect(page.getByTestId("efectivo-esperado")).toHaveText("$ 500,00");
});

test("cierra la caja mostrando la diferencia", async ({ page }) => {
  await openCash(page, "2.000");
  await page.getByRole("button", { name: "Cerrar caja" }).click();
  const dialog = page.getByRole("dialog", { name: "Cerrar caja" });
  await dialog.getByLabel("Contado").fill("0");
  await expect(dialog.getByText("Esperado $ 2.000,00")).toBeVisible();
  await expect(dialog.getByText("Contado $ 0,00")).toBeVisible();
  await expect(dialog.getByText("Diferencia -$ 2.000,00")).toBeVisible();
  await dialog.getByRole("button", { name: "Confirmar cierre" }).click();
  await expect(page.getByRole("button", { name: "Abrir caja" })).toBeVisible();
});
