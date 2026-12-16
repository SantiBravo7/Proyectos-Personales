import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const pad = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
}

test("copia la base a mano en la carpeta de copias", async ({ page, dataDir }) => {
  await openSettings(page);
  await page.getByRole("button", { name: "Copiar ahora" }).click();
  const file = `nonna-${today()}.db`;
  await expect(page.getByTestId("backup-latest")).toContainText(file);
  expect(existsSync(join(dataDir, "backups", file))).toBe(true);
});
