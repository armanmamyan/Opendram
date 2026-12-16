import { contextBridge, ipcRenderer, webUtils } from "electron";

/**
 * The only bridge between the sandboxed window and main. Three functions.
 * No Node, no fs, no tokens ever cross this line.
 */
const casp = {
  invoke(op: string, payload?: unknown): Promise<unknown> {
    return ipcRenderer.invoke("casp:invoke", op, payload);
  },
  on(handler: (msg: unknown) => void): () => void {
    const listener = (_event: unknown, msg: unknown) => handler(msg);
    ipcRenderer.on("casp:event", listener);
    return () => ipcRenderer.removeListener("casp:event", listener);
  },
  /** Absolute path of a dropped File (sandboxed renderers have no File.path). */
  pathForFile(file: File): string {
    return webUtils.getPathForFile(file);
  },
  platform: process.platform,
};

contextBridge.exposeInMainWorld("casp", casp);

export type CaspBridge = typeof casp;
