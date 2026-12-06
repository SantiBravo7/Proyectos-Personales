import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, ipcMain } from "electron";
import { type DbHandle, openDatabase } from "./db/client.ts";
import { fail, IPC_CHANNELS, type IpcHandlers, ok } from "../shared/ipc.ts";

const isSmoke = process.argv.includes("--smoke");
const smokeDir = join(process.cwd(), ".tmp", "smoke");

// NONNA_DATA_DIR: carpeta de datos alternativa (la usan las pruebas e2e). Debe fijarse antes de ready.
// En --smoke sin NONNA_DATA_DIR, los datos van a .tmp/smoke/userData: nunca a %APPDATA%\Nonna.
const dataDir = process.env.NONNA_DATA_DIR;
if (dataDir) {
  app.setPath("userData", dataDir);
} else if (isSmoke) {
  app.setPath("userData", join(smokeDir, "userData"));
}

const handlers: IpcHandlers = {
  "app:version": () => ok({ version: app.getVersion() }),
};

function registerIpc(): void {
  for (const channel of IPC_CHANNELS) {
    const handler = handlers[channel];
    ipcMain.handle(channel, async (_event, input: unknown) => {
      try {
        return await handler(input);
      } catch (error) {
        console.error(`[ipc] ${channel}`, error);
        return fail("INTERNAL", "Error inesperado");
      }
    });
  }
}

// Mismas webPreferences para la ventana real y para la ventana oculta del smoke.
function webPreferences(): Electron.WebPreferences {
  return {
    preload: fileURLToPath(new URL("../preload/index.cjs", import.meta.url)),
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
  };
}

function rendererFile(): string {
  return fileURLToPath(new URL("../renderer/index.html", import.meta.url));
}

// Carga el renderer compilado en una ventana oculta y llama al puente IPC real
// (preload → ipcMain → handler). Devuelve true solo si app:version respondió { ok: true }.
async function checkUi(): Promise<boolean> {
  const win = new BrowserWindow({ show: false, webPreferences: webPreferences() });
  try {
    await win.loadFile(rendererFile());
    const result: unknown = await win.webContents.executeJavaScript(
      "window.nonna.invoke('app:version', null).then((r) => r.ok === true)",
    );
    return result === true;
  } finally {
    win.destroy();
  }
}

function writeSmokeFail(file: string, error: unknown): void {
  try {
    appendFileSync(file, `NONNA_SMOKE_FAIL ${String(error)}\n`);
  } catch {
    // Sin acceso al archivo: el código de salida 1 es la única señal.
  }
}

// Migraciones: en la app empaquetada están en resources/drizzle (extraResources); en desarrollo
// y en `pnpm smoke`, en <raíz>/drizzle.
export function migrationsFolder(): string {
  return app.isPackaged
    ? join(process.resourcesPath, "drizzle")
    : join(app.getAppPath(), "drizzle");
}

export function databaseFile(): string {
  return join(app.getPath("userData"), "nonna.db");
}

// Modo smoke: prueba que el ejecutable arranca, que el preload expone window.nonna y que el
// IPC responde. Escribe en .tmp/smoke/smoke.txt (relativo al directorio actual) y sale.
async function runSmoke(): Promise<void> {
  const file = join(smokeDir, "smoke.txt");
  let handle: DbHandle | null = null;
  try {
    mkdirSync(smokeDir, { recursive: true });
    writeFileSync(file, "STARTED\n");
    handle = openDatabase(join(smokeDir, "smoke.db"), migrationsFolder());
    const row = handle.sqlite.prepare("select count(*) as n from menu_items").get() as {
      n: number;
    };
    registerIpc();
    if (!(await checkUi())) {
      throw new Error("window.nonna.invoke('app:version') no devolvió ok");
    }
    appendFileSync(file, `NONNA_SMOKE_OK version=${app.getVersion()} db=ok items=${row.n} ui=ok\n`);
    handle.close();
    handle = null;
    app.exit(0);
  } catch (error) {
    handle?.close();
    writeSmokeFail(file, error);
    app.exit(1);
  }
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    title: "Nonna",
    webPreferences: webPreferences(),
  });
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(rendererFile());
  }
}

const gotLock = isSmoke || app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  void app.whenReady().then(() => {
    if (isSmoke) {
      void runSmoke();
      return;
    }
    registerIpc();
    createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}
