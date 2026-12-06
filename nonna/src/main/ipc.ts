import { join } from "node:path";
import type Database from "better-sqlite3";
import { app, ipcMain, net, safeStorage, shell } from "electron";
import { fail, IPC_CHANNELS, type IpcHandlers, ok } from "../shared/ipc.ts";
import type { Db } from "./db/client.ts";
import { getBackupStatus, runDailyBackup, runManualBackup } from "./services/backup.ts";
import {
  closeSession,
  createRetiro,
  getCurrentSession,
  listRetiros,
  listSessions,
  openSession,
} from "./services/cash.ts";
import { createComanda, getComanda, listComandas, voidComanda } from "./services/comandas.ts";
import {
  getCloudConfig,
  getDeviceId,
  loadTransportSettings,
  type SecretBox,
  saveCloudConfig,
} from "./services/cloudConfig.ts";
import { getReport } from "./services/reports.ts";
import { createMenuItem, listMenu, setMenuItemActive, updateMenuItem } from "./services/menu.ts";
import {
  createRestTransport,
  flushOnce,
  getSyncStatus,
  type SyncTransport,
  setSetting,
} from "./services/sync.ts";

const SYNC_INTERVAL_MS = 60_000;
const SYNC_AFTER_CHANGE_MS = 2_000;

// Adaptador sobre la API asíncrona de safeStorage.
const secretBox: SecretBox = {
  isAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
  encrypt: (text) => safeStorage.encryptStringAsync(text),
  decrypt: async (bytes) => (await safeStorage.decryptStringAsync(bytes)).result,
};

export function registerIpc({
  db,
  sqlite,
  version,
}: {
  db: Db;
  sqlite: Database.Database;
  version: string;
}): void {
  const backupDir = join(app.getPath("userData"), "backups");
  const dailyBackup = () =>
    runDailyBackup({ sqlite, backupDir, now: new Date() }).catch((error) =>
      console.error("[backup]", error),
    );
  // Copia del día al iniciar, sin demorar la ventana.
  void dailyBackup();

  // Sincronización: nunca dos a la vez y nunca lanza hacia la UI.
  let transport: SyncTransport | null = null;
  let flushing = false;
  let afterChangeTimer: NodeJS.Timeout | null = null;

  async function syncNow(): Promise<void> {
    if (flushing) return;
    flushing = true;
    try {
      const config = await loadTransportSettings(db, secretBox);
      if (!config) return;
      transport ??= createRestTransport(config);
      await flushOnce({
        db,
        transport,
        now: new Date(),
        deviceId: getDeviceId(db),
        appVersion: version,
      });
    } catch (error) {
      transport = null;
      const message = error instanceof Error ? error.message : String(error);
      setSetting(db, "sync.lastError", message);
    } finally {
      flushing = false;
    }
  }

  const syncSoon = () => {
    if (afterChangeTimer) clearTimeout(afterChangeTimer);
    afterChangeTimer = setTimeout(() => {
      if (net.isOnline()) void syncNow();
    }, SYNC_AFTER_CHANGE_MS);
  };
  setInterval(() => {
    if (net.isOnline()) void syncNow();
  }, SYNC_INTERVAL_MS).unref();

  // Ejecuta el servicio y, si cambió datos, programa una subida.
  const changing =
    <T>(run: (input: unknown) => T) =>
    (input: unknown): T => {
      const result = run(input);
      if ((result as { ok?: boolean }).ok) syncSoon();
      return result;
    };

  const handlers: IpcHandlers = {
    "app:version": () => ok({ version }),
    "menu:list": (input) => listMenu(db, input),
    "menu:create": (input) => createMenuItem(db, input, new Date()),
    "menu:update": (input) => updateMenuItem(db, input, new Date()),
    "menu:setActive": (input) => setMenuItemActive(db, input, new Date()),
    "session:current": () => getCurrentSession(db),
    "session:open": changing((input) => openSession(db, input, new Date())),
    "session:close": async (input) => {
      const result = closeSession(db, input, new Date());
      if (result.ok) {
        syncSoon();
        await dailyBackup();
      }
      return result;
    },
    "session:list": (input) => listSessions(db, input),
    "retiro:create": changing((input) => createRetiro(db, input, new Date())),
    "retiro:list": (input) => listRetiros(db, input),
    "comanda:create": changing((input) => createComanda(db, input, new Date())),
    "comanda:list": (input) => listComandas(db, input),
    "comanda:get": (input) => getComanda(db, input),
    "comanda:void": changing((input) => voidComanda(db, input, new Date())),
    "report:get": (input) => getReport(db, input),
    "backup:status": () => ok(getBackupStatus(backupDir)),
    "backup:run": async () => {
      await runManualBackup({ sqlite, backupDir, now: new Date() });
      return ok(getBackupStatus(backupDir));
    },
    "backup:openFolder": async () => ok({ opened: (await shell.openPath(backupDir)) === "" }),
    "cloud:getConfig": () => ok(getCloudConfig(db)),
    "cloud:setConfig": async (input) => {
      const result = await saveCloudConfig(db, input, secretBox);
      if (result.ok) {
        transport = null; // credenciales nuevas: token nuevo
        void syncNow();
      }
      return result;
    },
    "sync:status": () => ok(getSyncStatus(db)),
    "sync:run": async () => {
      await syncNow();
      return ok(getSyncStatus(db));
    },
  };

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
