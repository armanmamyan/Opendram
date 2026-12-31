import { app, dialog, safeStorage, shell, type BrowserWindow } from "electron";
import path from "node:path";
import type { AiProviderConfig } from "../../shared/ai.ts";
import { hostCopy } from "../../shared/host-copy.ts";
import type { HostEvent } from "../../shared/host-ops.ts";
import type { EngineHost } from "../engine-host.ts";
import { isHttpsUrl } from "../guards.ts";
import { settings } from "../store.ts";
import type { WorkspaceManager } from "../workspace/manager.ts";
import { ChatManager, type ChatPlace } from "./chats.ts";
import type { AiHost } from "./ops.ts";
import { ProviderManager } from "./providers.ts";
import { ProviderStore } from "./store.ts";

/** Connects the AI area to Electron, the open vault and the window. */
export function createAi(deps: {
  engine: EngineHost;
  workspace: WorkspaceManager;
  mainWindow: () => BrowserWindow | null;
}): AiHost {
  const userData = app.getPath("userData");
  const send = (msg: HostEvent) => {
    const win = deps.mainWindow();
    if (win && !win.isDestroyed()) win.webContents.send("casp:event", msg);
  };
  const openUrl = async (url: string) => {
    if (isHttpsUrl(url)) await shell.openExternal(url);
  };

  const providers = new ProviderManager({
    store: new ProviderStore(userData, {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: (text) => safeStorage.encryptString(text),
      decrypt: (data) => safeStorage.decryptString(data),
    }),
    scratch: path.join(userData, "ai-scratch", "setup"),
    appVersion: app.getVersion(),
    openUrl,
    confirmRun: (config) => confirmRun(config, deps.mainWindow()),
    onChanged: (data) => send({ event: "ai.providers", data }),
    onStale: (id) => chats.providerChanged(id),
  });

  const chats: ChatManager = new ChatManager({
    providers,
    folder: path.join(userData, "ai-chats"),
    scratch: path.join(userData, "ai-scratch", "chat"),
    async place(): Promise<ChatPlace | null> {
      if (deps.workspace.selected) {
        const open = deps.workspace.status();
        return open
          ? { key: `workspace:${open.provider}:${open.project}`, folder: null }
          : null;
      }
      const stat = await deps.engine.invoke("vault.stat", undefined);
      return stat.ok && stat.data
        ? { key: stat.data.path, folder: stat.data.path }
        : null;
    },
    onPatch: (chatId, patch) =>
      send({ event: "ai.chat", data: { chatId, patch } }),
    onTurnEnd: () => send({ event: "changed", data: { op: "ai.turn" } }),
  });

  return { providers, chats, openUrl };
}

/**
 * These fields decide which program starts with the user's rights, so the
 * question is asked by the system, where no page content can answer it.
 */
async function confirmRun(
  config: AiProviderConfig,
  win: BrowserWindow | null,
): Promise<boolean> {
  const locale = settings().get().locale;
  const options = {
    type: "question" as const,
    buttons: [
      hostCopy(locale, "ai.runConfirm"),
      hostCopy(locale, "dialog.cancel"),
    ],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: hostCopy(locale, "ai.runTitle"),
    message: hostCopy(locale, "ai.runMessage", { name: String(config.label) }),
    detail: hostCopy(locale, "ai.runDetail", {
      settings: [
        config.binaryPath,
        config.launchArgs,
        config.homePath,
        config.shadowHomePath,
      ]
        .filter(Boolean)
        .join("\n"),
    }),
  };
  const { response } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options);
  return response === 0;
}
