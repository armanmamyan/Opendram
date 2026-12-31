import { BrowserWindow, app, dialog } from "electron";
import { createAi } from "./ai/host.ts";
import { AuthManager } from "./auth.ts";
import { EngineHost } from "./engine-host.ts";
import { registerIpc, sendEvent } from "./ipc.ts";
import { installMenu } from "./menu.ts";
import {
  deepLinkFromArgv,
  parseDeepLink,
  registerProtocol,
  type DeepLink,
} from "./protocol.ts";
import { Telemetry } from "./telemetry.ts";
import { hostCopy } from "../shared/host-copy.ts";
import type { AuthStatus, UpdateState } from "../shared/host-ops.ts";
import { settings } from "./store.ts";
import { Updater } from "./updater.ts";
import { revealWindow } from "./window-show.ts";
import { WorkspaceAi } from "./workspace/ai.ts";
import { WorkspaceArtifacts } from "./workspace/artifacts.ts";
import { WorkspaceManager } from "./workspace/manager.ts";
import { createMainWindow } from "./window.ts";

// Must match electron-builder.yml appId or Windows treats the running
// window as a separate app from the Start Menu / desktop shortcut.
if (process.platform === "win32") app.setAppUserModelId("io.opendram.desktop");

// A second launch only forwards its argv to the first instance; it must not
// fork an engine or open a window of its own.
if (!app.requestSingleInstanceLock()) app.quit();
else bootstrap();

function bootstrap(): void {
  let mainWindow: BrowserWindow | null = null;
  let pendingLink: DeepLink | null = deepLinkFromArgv(process.argv);
  let confirmingOpen = false;
  let launchReported = false;

  const engine = new EngineHost();
  const auth = new AuthManager();
  const updater = new Updater();
  const telemetry = new Telemetry({ auth });
  const win = () => mainWindow;
  const workspace = new WorkspaceManager((op) => {
    if (
      op === "vault.close" ||
      op === "vault.open" ||
      op === "workspace.permissions"
    ) {
      workspaceArtifacts.clear();
      workspaceAi.clear();
      if (op !== "workspace.permissions") ai?.chats.closeAll();
    }
    sendEvent(mainWindow, { event: "changed", data: { op } });
  });
  const workspaceArtifacts = new WorkspaceArtifacts(workspace);
  const workspaceAi = new WorkspaceAi(workspace);
  let ai: ReturnType<typeof createAi> | null = null;

  // Observes without changing Electron's default crash handling.
  process.on("uncaughtExceptionMonitor", (err, origin) =>
    telemetry.mainCrashed(err, origin),
  );

  /**
   * Any web page or email can fire opendram://open, so the operator confirms
   * the folder before the active vault is switched.
   */
  async function confirmOpen(
    target: BrowserWindow,
    vaultPath: string,
  ): Promise<void> {
    if (confirmingOpen) return;
    confirmingOpen = true;
    try {
      const locale = settings().get().locale;
      const { response } = await dialog.showMessageBox(target, {
        type: "question",
        buttons: [
          hostCopy(locale, "dialog.openVault"),
          hostCopy(locale, "dialog.cancel"),
        ],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
        title: hostCopy(locale, "dialog.linkTitle"),
        message: hostCopy(locale, "dialog.linkMessage"),
        detail: hostCopy(locale, "dialog.linkDetail", { path: vaultPath }),
      });
      if (response === 0 && !target.isDestroyed())
        sendEvent(target, {
          event: "deeplink.open",
          data: { path: vaultPath },
        });
    } finally {
      confirmingOpen = false;
    }
  }

  function handleDeepLink(link: DeepLink | null): void {
    if (!link) return;
    if (link.kind === "workspace") {
      workspace.receiveLink(link.url);
      sendEvent(mainWindow, { event: "deeplink.workspace", data: null });
      return;
    }
    if (link.kind === "auth") {
      void auth.handleCallback(link.url);
      return;
    }
    if (link.kind === "open" && link.path) {
      if (mainWindow) void confirmOpen(mainWindow, link.path);
      else pendingLink = link;
    }
  }

  function openMainWindow(): BrowserWindow {
    const created = createMainWindow();
    mainWindow = created;
    created.on("closed", () => {
      if (mainWindow === created) mainWindow = null;
    });
    created.webContents.once("did-finish-load", () => {
      if (!launchReported) {
        launchReported = true;
        telemetry.track("app.started", {
          startupMs: Math.round(process.uptime() * 1000),
        });
      }
      if (pendingLink) {
        const link = pendingLink;
        pendingLink = null;
        handleDeepLink(link);
      }
    });
    return created;
  }

  app.on("second-instance", (_e, argv) => {
    handleDeepLink(deepLinkFromArgv(argv));
    if (mainWindow) revealWindow(mainWindow);
  });

  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleDeepLink(parseDeepLink(url));
  });

  app.whenReady().then(async () => {
    registerProtocol();
    engine.start();
    ai = createAi({ engine, workspace, mainWindow: win });
    registerIpc({
      engine,
      auth,
      workspace,
      workspaceArtifacts,
      workspaceAi,
      ai,
      updater,
      telemetry,
      mainWindow: win,
    });
    installMenu(win);

    engine.on("event", (msg) => sendEvent(mainWindow, msg));
    engine.on("ready", () =>
      sendEvent(mainWindow, { event: "engine.ready", data: null }),
    );
    engine.on("crashed", (code: number | null) => {
      telemetry.track("engine.crashed", { exitCode: code });
      sendEvent(mainWindow, { event: "engine.crashed", data: { code } });
    });
    auth.on("changed", (status: AuthStatus) => {
      if (status.state === "signedIn") telemetry.milestone("signed_in");
      sendEvent(mainWindow, { event: "auth.changed", data: status });
    });
    let lastUpdateState: UpdateState | null = null;
    updater.on(
      "changed",
      (data: { state: UpdateState; version: string | null }) => {
        if (data.state === "error")
          telemetry.track("update.failed", {
            state: lastUpdateState ?? "unknown",
          });
        if (data.state === "ready" && data.version)
          telemetry.track("update.ready", { version: data.version });
        if (data.state !== "error") lastUpdateState = data.state;
        sendEvent(mainWindow, { event: "update.changed", data });
      },
    );
    app.on("render-process-gone", (_e, _contents, details) =>
      telemetry.track("renderer.gone", {
        reason: details.reason,
        exitCode: details.exitCode,
      }),
    );

    openMainWindow();

    // The first app.active needs the stored plan, so wait for auth.
    void auth.start().finally(() => telemetry.start());
    void updater.init();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) openMainWindow();
      else if (mainWindow) revealWindow(mainWindow);
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("will-quit", (event) => {
    // Give the engine a moment to release the vault lock cleanly.
    event.preventDefault();
    ai?.chats.closeAll();
    ai?.providers.close();
    workspace.close();
    void Promise.allSettled([engine.stop(), telemetry.stop()]).finally(() =>
      app.exit(0),
    );
  });
}
