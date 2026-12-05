import { contextBridge, ipcRenderer } from "electron";
import { fail, IPC_CHANNELS, type NonnaBridge } from "../shared/ipc.ts";

// Corre con sandbox: solo contextBridge e ipcRenderer. Reenvía únicamente canales del contrato.
const allowed = new Set<string>(IPC_CHANNELS);

const bridge: NonnaBridge = {
  invoke(channel, input) {
    if (!allowed.has(channel)) {
      return Promise.resolve(fail("VALIDATION", `Canal no permitido: ${String(channel)}`));
    }
    return ipcRenderer.invoke(channel, input);
  },
};

contextBridge.exposeInMainWorld("nonna", bridge);
