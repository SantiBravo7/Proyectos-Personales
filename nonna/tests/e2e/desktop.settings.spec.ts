import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import Database from "better-sqlite3";
import { type FakeSupabase, startFakeSupabase } from "../helpers/fake-supabase.ts";
import { expect, invoke, test } from "./fixtures.ts";

const CREDS = {
  anonKey: "anon-key-de-prueba",
  email: "equipo@nonna.test",
  password: "clave-secreta-123",
};

const pad = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return {
    dmy: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
    ymd: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  };
};

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
}

async function saveCloud(page: Page, url: string) {
  await openSettings(page);
  await page.getByLabel("URL del proyecto").fill(url);
  await page.getByLabel("Clave pública").fill(CREDS.anonKey);
  await page.getByLabel("Email de la cuenta del equipo").fill(CREDS.email);
  await page.getByLabel("Contraseña de la cuenta del equipo").fill(CREDS.password);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Datos de la nube guardados")).toBeVisible();
}

async function sellOne(page: Page) {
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
}

let fake: FakeSupabase | null = null;
test.afterEach(async () => {
  await fake?.close();
  fake = null;
});

test("sin configurar la nube el encabezado dice nunca", async ({ page }) => {
  await expect(page.getByTestId("last-sync")).toHaveText("Última sincronización: nunca");
});

test("guarda la contraseña cifrada y sincroniza una comanda", async ({ app, page, dataDir }) => {
  fake = await startFakeSupabase(CREDS);
  await saveCloud(page, fake.url);
  await sellOne(page);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();

  await expect.poll(() => fake?.rows("comandas").length).toBe(1);
  await expect.poll(() => fake?.rows("comanda_lines").length).toBe(1);
  await expect(page.getByTestId("last-sync")).toContainText(today().dmy);
  await expect(page.getByText("Pendientes: 0")).toBeVisible();

  await app.close();
  const db = new Database(join(dataDir, "nonna.db"), { readonly: true });
  try {
    const values = db.prepare("select key, value from settings").all() as {
      key: string;
      value: string;
    }[];
    expect(values.map((row) => row.key)).toContain("cloud.passwordEnc");
    for (const row of values) expect(row.value).not.toBe(CREDS.password);
    expect(values.find((row) => row.key === "cloud.passwordEnc")?.value).not.toContain(
      CREDS.password,
    );
  } finally {
    db.close();
  }
});

test("sin la nube se vende igual y quedan pendientes", async ({ page }) => {
  fake = await startFakeSupabase(CREDS);
  const url = fake.url;
  await saveCloud(page, url);
  await fake.close();
  fake = null;

  await sellOne(page);
  await page.getByRole("button", { name: "Vender", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cobrar" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await openSettings(page);
  await page.getByRole("button", { name: "Sincronizar ahora" }).click();
  await expect(page.getByText(/Pendientes: [1-9]/)).toBeVisible();
  await expect(page.getByText(/Último error:/)).toBeVisible();
});

test("copia la base a mano en la carpeta de copias", async ({ page, dataDir }) => {
  await openSettings(page);
  await page.getByRole("button", { name: "Copiar ahora" }).click();
  const file = `nonna-${today().ymd}.db`;
  await expect(page.getByTestId("backup-latest")).toContainText(file);
  expect(existsSync(join(dataDir, "backups", file))).toBe(true);
});
