import { hostCopy } from "../shared/host-copy.ts";
import { resolveShortcuts, shortcutAccelerator } from "../shared/shortcuts.ts";
import { settings } from "./store.ts";
import {
  Menu,
  app,
  shell,
  type BrowserWindow,
  type MenuItemConstructorOptions,
} from "electron";

/** Open or close Chromium DevTools so renderer logs are visible while developing. */
export function toggleDevTools(win: BrowserWindow | null): void {
  const contents = win?.webContents;
  if (!contents || contents.isDestroyed()) return;
  if (contents.isDevToolsOpened()) contents.closeDevTools();
  else contents.openDevTools({ mode: "detach" });
}

/** Minimal native menu: macOS needs Edit for copy/paste; everything else is in-app. */
export function installMenu(win: () => BrowserWindow | null): void {
  const stored = settings().get();
  const bindings = resolveShortcuts(stored.shortcuts);
  const label = (key: Parameters<typeof hostCopy>[1]) =>
    hostCopy(stored.locale, key);
  const isMac = process.platform === "darwin";
  const send = (channel: string) => () =>
    win()?.webContents.send("casp:event", {
      event: "menu",
      data: { command: channel },
    });
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { label: label("menu.about"), role: "about" as const },
              { type: "separator" as const },
              { label: label("menu.hide"), role: "hide" as const },
              { label: label("menu.quit"), role: "quit" as const },
            ],
          },
        ]
      : []),
    {
      label: label("menu.file"),
      submenu: [
        {
          label: label("menu.newRecord"),
          accelerator: shortcutAccelerator(bindings["record.new"]),
          click: send("record.new"),
        },
        {
          label: label("menu.newUser"),
          accelerator: shortcutAccelerator(bindings["subject.new"]),
          click: send("subject.new"),
        },
        { type: "separator" },
        {
          label: label("menu.openVault"),
          accelerator: shortcutAccelerator(bindings["vault.open"]),
          click: send("vault.open"),
        },
        {
          label: label("menu.closeVault"),
          accelerator: shortcutAccelerator(bindings["vault.close"]),
          click: send("vault.close"),
        },
        { type: "separator" },
        isMac
          ? { label: label("menu.close"), role: "close" }
          : { label: label("menu.quit"), role: "quit" },
      ],
    },
    {
      label: label("menu.edit"),
      submenu: [
        { label: label("menu.undo"), role: "undo" },
        { label: label("menu.redo"), role: "redo" },
        { type: "separator" },
        { label: label("menu.cut"), role: "cut" },
        { label: label("menu.copy"), role: "copy" },
        { label: label("menu.paste"), role: "paste" },
        { label: label("menu.selectAll"), role: "selectAll" },
      ],
    },
    {
      label: label("menu.view"),
      submenu: [
        {
          label: label("menu.palette"),
          accelerator: shortcutAccelerator(bindings["palette"]),
          click: send("palette"),
        },
        { type: "separator" },
        ...(["users", "wallets", "transactions", "cases"] as const).map(
          (page) => ({
            label: label(`menu.${page}`),
            accelerator: shortcutAccelerator(bindings[`nav.${page}`]),
            click: send(`nav.${page}`),
          }),
        ),
        {
          label: label("menu.orders"),
          click: send("nav.orders"),
        },
        {
          label: label("menu.rates"),
          click: send("nav.rates"),
        },
        {
          label: label("menu.settings"),
          accelerator: shortcutAccelerator(bindings.settings),
          click: send("settings"),
        },
        { type: "separator" },
        { label: label("menu.resetZoom"), role: "resetZoom" },
        { label: label("menu.zoomIn"), role: "zoomIn" },
        { label: label("menu.zoomOut"), role: "zoomOut" },
        { type: "separator" },
        { label: label("menu.togglefullscreen"), role: "togglefullscreen" },
        ...(app.isPackaged
          ? []
          : [
              {
                label: label("menu.inspect"),
                accelerator: "Alt+CommandOrControl+I",
                click: () => toggleDevTools(win()),
              },
            ]),
      ],
    },
    { label: label("menu.windowMenu"), role: "windowMenu" },
    {
      label: label("menu.help"),
      role: "help",
      submenu: [
        { label: label("menu.tour"), click: send("tour") },
        { label: label("menu.ai"), click: send("help.ai") },
        { type: "separator" },
        {
          label: label("menu.law"),
          click: () =>
            void shell.openExternal(
              "https://www.arlis.am/DocumentView.aspx?DocID=210999",
            ),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
