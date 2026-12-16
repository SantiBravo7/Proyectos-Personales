import { join } from "node:path";
import type Database from "better-sqlite3";
import { app, ipcMain, shell } from "electron";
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
import { getReport } from "./services/reports.ts";
import { createMenuItem, listMenu, setMenuItemActive, updateMenuItem } from "./services/menu.ts";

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

  const handlers: IpcHandlers = {
    "app:version": () => ok({ version }),
    "menu:list": (input) => listMenu(db, input),
    "menu:create": (input) => createMenuItem(db, input, new Date()),
    "menu:update": (input) => updateMenuItem(db, input, new Date()),
    "menu:setActive": (input) => setMenuItemActive(db, input, new Date()),
    "session:current": () => getCurrentSession(db),
    "session:open": (input) => openSession(db, input, new Date()),
    "session:close": async (input) => {
      const result = closeSession(db, input, new Date());
      if (result.ok) await dailyBackup();
      return result;
    },
    "session:list": (input) => listSessions(db, input),
    "retiro:create": (input) => createRetiro(db, input, new Date()),
    "retiro:list": (input) => listRetiros(db, input),
    "comanda:create": (input) => createComanda(db, input, new Date()),
    "comanda:list": (input) => listComandas(db, input),
    "comanda:get": (input) => getComanda(db, input),
    "comanda:void": (input) => voidComanda(db, input, new Date()),
    "report:get": (input) => getReport(db, input),
    "backup:status": () => ok(getBackupStatus(backupDir)),
    "backup:run": async () => {
      await runManualBackup({ sqlite, backupDir, now: new Date() });
      return ok(getBackupStatus(backupDir));
    },
    "backup:openFolder": async () => ok({ opened: (await shell.openPath(backupDir)) === "" }),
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
