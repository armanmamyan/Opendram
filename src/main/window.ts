import { app, BrowserWindow, Menu, nativeTheme, shell } from "electron";
import { existsSync } from "node:fs";
import path from "node:path";
import { hostCopy } from "../shared/host-copy.ts";
import { isAppUrl } from "./guards.ts";
import { settings } from "./store.ts";
import { showWindowWhenReady } from "./window-show.ts";

/** The dev server URL. Packaged builds always load the bundled file. */
function devRendererUrl(): string | null {
  if (app.isPackaged) return null;
  const raw = process.env.ELECTRON_RENDERER_URL;
  if (!raw) return null;
  try {
    return new URL(raw).toString();
  } catch {
    return null;
  }
}

function rendererIndexFile(): string {
  return path.join(__dirname, "../renderer/index.html");
}

/** True only for the app's own renderer page (exact origin / exact file). */
export function isAppContentsUrl(url: string): boolean {
  const dev = devRendererUrl();
  return isAppUrl(url, {
    devOrigin: dev ? new URL(dev).origin : null,
    indexFile: rendererIndexFile(),
  });
}

function firstExisting(...candidates: string[]): string | undefined {
  return candidates.find((file) => existsSync(file));
}

/** Dock / window icon. Vite only copies `public/` when the renderer build starts. */
function appIconPath(isMac: boolean): string | undefined {
  const brand = (...parts: string[]) => path.join(__dirname, ...parts);
  return firstExisting(
    ...(isMac
      ? [
          brand("../renderer/brand/opendram-icon-mac.png"),
          brand("../../src/renderer/public/brand/opendram-icon-mac.png"),
          brand("../../build/brand/opendram-icon-mac.png"),
        ]
      : []),
    brand("../renderer/brand/opendram-icon.png"),
    brand("../../src/renderer/public/brand/opendram-icon.png"),
  );
}

/**
 * The one main window. Sandboxed renderer: no Node, no fs, no secrets. The
 * preload exposes `window.casp` and nothing else.
 */
export function createMainWindow(): BrowserWindow {
  nativeTheme.themeSource = settings().get().theme;
  const isMac = process.platform === "darwin";
  const icon = appIconPath(isMac);
  if (isMac && icon) app.dock?.setIcon(icon);
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: "Open Dram",
    ...(icon ? { icon } : {}),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0F1115" : "#FAFAF9",
    titleBarStyle: isMac ? "hiddenInset" : "hidden",
    ...(isMac
      ? { trafficLightPosition: { x: 14, y: 14 } }
      : { titleBarOverlay: { height: 40 } }),
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  showWindowWhenReady(win);
  // Never leave native shortcuts suspended after capture loses its renderer.
  const restoreShortcuts = () => {
    if (!win.webContents.isDestroyed())
      win.webContents.setIgnoreMenuShortcuts(false);
  };
  win.on("blur", restoreShortcuts);
  win.webContents.on("did-start-loading", restoreShortcuts);
  win.webContents.on("render-process-gone", restoreShortcuts);

  // Links open in the system browser, never in the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  // The preload bridge is attached to whatever this window shows, so it may
  // only ever show the app itself.
  const keepOnApp = (event: { preventDefault(): void }, url: string) => {
    if (!isAppContentsUrl(url)) event.preventDefault();
  };
  win.webContents.on("will-navigate", keepOnApp);
  win.webContents.on("will-redirect", keepOnApp);

  if (!app.isPackaged) {
    win.webContents.on("context-menu", (_event, params) => {
      Menu.buildFromTemplate([
        {
          label: hostCopy(settings().get().locale, "menu.inspect"),
          click: () => win.webContents.inspectElement(params.x, params.y),
        },
      ]).popup({ window: win });
    });
  }

  const dev = devRendererUrl();
  if (dev) void win.loadURL(dev);
  else void win.loadFile(rendererIndexFile());
  return win;
}
