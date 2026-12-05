import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  _electron as electron,
  test as base,
  type ElectronApplication,
  expect,
  type Page,
} from "@playwright/test";

// Fixtures de las pruebas e2e de escritorio. Cada prueba usa una carpeta de datos nueva
// (NONNA_DATA_DIR), así ninguna prueba ve la base de otra. Requiere `pnpm build` antes.

export async function launchApp(dataDir: string): Promise<ElectronApplication> {
  return electron.launch({
    args: ["."],
    env: { ...(process.env as Record<string, string>), NONNA_DATA_DIR: dataDir },
  });
}

export async function firstPage(app: ElectronApplication): Promise<Page> {
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  return page;
}

type BridgeWindow = { nonna: { invoke: (channel: unknown, input: unknown) => unknown } };

// Llama al puente IPC desde la página (para preparar datos sin depender de otras pantallas).
export async function invoke(page: Page, channel: string, input: unknown): Promise<unknown> {
  return page.evaluate(([c, i]) => (window as unknown as BridgeWindow).nonna.invoke(c, i), [
    channel,
    input,
  ] as const);
}

type Fixtures = { dataDir: string; app: ElectronApplication; page: Page };

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright exige un objeto como 1er argumento
  dataDir: async ({}, use) => {
    const dir = mkdtempSync(join(tmpdir(), "nonna-e2e-"));
    await use(dir);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  },
  app: async ({ dataDir }, use) => {
    const app = await launchApp(dataDir);
    await use(app);
    await app.close();
  },
  page: async ({ app }, use) => {
    await use(await firstPage(app));
  },
});

export { expect };
