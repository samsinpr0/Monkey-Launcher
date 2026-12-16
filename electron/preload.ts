import { contextBridge, ipcRenderer } from "electron";
import type { API, EventData } from "../src/types";
const api: API = {
  invoke: (key, arg) => ipcRenderer.invoke("launcher", key, arg),
  listen(callback) {
    const listener = (_: unknown, e: EventData) => callback(e);
    ipcRenderer.on("status", listener);
    return () => ipcRenderer.removeListener("status", listener);
  },
};
contextBridge.exposeInMainWorld("monkey", api);
