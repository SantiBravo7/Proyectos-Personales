import { ipcMain } from "electron";
import { fail, IPC_CHANNELS, type IpcHandlers, ok } from "../shared/ipc.ts";
import type { Db } from "./db/client.ts";
import { createMenuItem, listMenu, setMenuItemActive, updateMenuItem } from "./services/menu.ts";

export function registerIpc({ db, version }: { db: Db; version: string }): void {
  const handlers: IpcHandlers = {
    "app:version": () => ok({ version }),
    "menu:list": (input) => listMenu(db, input),
    "menu:create": (input) => createMenuItem(db, input, new Date()),
    "menu:update": (input) => updateMenuItem(db, input, new Date()),
    "menu:setActive": (input) => setMenuItemActive(db, input, new Date()),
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
