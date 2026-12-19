import assert from "node:assert/strict";
import { test, mock, after } from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  resolveShortcuts,
  shortcutFromEvent,
  formatShortcut,
  shortcutAccelerator,
  validateShortcuts,
} from "../src/shared/shortcuts.ts";
const key = (overrides = {}) => ({
  code: "KeyK",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...overrides,
});
test("Mac and Windows use their own exact primary modifier", () => {
  assert.equal(shortcutFromEvent(key({ metaKey: true }), "darwin"), "Mod+K");
  assert.equal(shortcutFromEvent(key({ ctrlKey: true }), "win32"), "Mod+K");
  assert.equal(shortcutFromEvent(key({ ctrlKey: true }), "darwin"), null);
  assert.equal(shortcutFromEvent(key({ metaKey: true }), "win32"), null);
  assert.equal(
    shortcutFromEvent(key({ ctrlKey: true, altKey: true }), "win32"),
    null,
  );
  assert.equal(
    shortcutFromEvent(key({ ctrlKey: true, metaKey: true }), "win32"),
    null,
  );
  assert.equal(
    shortcutFromEvent(
      key({ ctrlKey: true, shiftKey: true, code: "Digit2" }),
      "win32",
    ),
    "Mod+Shift+2",
  );
  assert.equal(
    shortcutFromEvent(key({ metaKey: true, code: "Comma" }), "darwin"),
    "Mod+Comma",
  );
});
test("defaults, overrides, disabling, and malformed values", () => {
  assert.equal(resolveShortcuts().palette, "Mod+K");
  assert.equal(
    resolveShortcuts({ palette: "Mod+Shift+P" }).palette,
    "Mod+Shift+P",
  );
  assert.equal(resolveShortcuts({ palette: null }).palette, null);
  assert.equal(resolveShortcuts({ palette: "invalid" }).palette, "Mod+K");
  assert.equal(shortcutAccelerator(null), undefined);
  assert.equal(shortcutAccelerator("Mod+Comma"), "CmdOrCtrl+,");
  assert.equal(formatShortcut("Mod+Shift+K", "win32"), "Ctrl Shift K");
});
test("reject collisions, reserved editing commands, and malformed input", () => {
  assert.doesNotThrow(() => validateShortcuts({}));
  assert.doesNotThrow(() => validateShortcuts({ palette: null }));
  assert.doesNotThrow(() => validateShortcuts({ palette: "Mod+Shift+P" }));
  for (const value of [
    null,
    [],
    { unknown: "Mod+K" },
    { palette: "Mod+C" },
    { palette: "Mod+N" },
    { palette: "Alt+K" },
    { palette: undefined },
  ])
    assert.throws(() => validateShortcuts(value));
});
const userData = mkdtempSync(path.join(tmpdir(), "open-dram-shortcuts-"));
let template;
mock.module("electron", {
  namedExports: {
    app: { isPackaged: true, name: "Open Dram", getPath: () => userData },
    shell: { openExternal() {} },
    Menu: {
      buildFromTemplate: (value) => value,
      setApplicationMenu: (value) => {
        template = value;
      },
    },
  },
});
const { settings } = await import("../src/main/store.ts");
const { installMenu } = await import("../src/main/menu.ts");
after(() => rmSync(userData, { recursive: true, force: true }));
test("preferences persist on disk and native menu uses saved bindings", () => {
  settings().set({
    shortcuts: { palette: "Mod+Shift+P", "subject.new": null },
  });
  assert.equal(
    JSON.parse(readFileSync(path.join(userData, "settings.json"), "utf8"))
      .shortcuts.palette,
    "Mod+Shift+P",
  );
  const emitted = [];
  installMenu(() => ({
    webContents: { send: (...args) => emitted.push(args) },
  }));
  const items = template.flatMap((item) =>
    Array.isArray(item.submenu) ? item.submenu : [],
  );
  const palette = items.find((item) => item.label === "Command palette");
  assert.equal(palette.accelerator, "CmdOrCtrl+Shift+P");
  assert.equal(
    items.find((item) => item.label === "New customer").accelerator,
    undefined,
  );
  assert.equal(
    items.find((item) => item.label === "Settings…").accelerator,
    "CmdOrCtrl+,",
  );
  palette.click();
  assert.deepEqual(emitted, [
    ["casp:event", { event: "menu", data: { command: "palette" } }],
  ]);
  settings().set({ shortcuts: {} });
  installMenu(() => null);
  assert.equal(
    template.find((item) => item.label === "View").submenu[0].accelerator,
    "CmdOrCtrl+K",
  );
  assert.equal(
    template
      .find((item) => item.label === "View")
      .submenu.find((item) => item.label === "Inspect Element"),
    undefined,
  );
});
test("unpackaged builds expose Inspect Element", async () => {
  const { app } = await import("electron");
  app.isPackaged = false;
  const contents = {
    destroyed: false,
    isDestroyed() {
      return this.destroyed;
    },
    opened: false,
    isDevToolsOpened() {
      return this.opened;
    },
    openDevTools() {
      this.opened = true;
    },
    closeDevTools() {
      this.opened = false;
    },
    send() {},
  };
  installMenu(() => ({ webContents: contents }));
  const inspect = template
    .find((item) => item.label === "View")
    .submenu.find((item) => item.label === "Inspect Element");
  assert.equal(inspect.accelerator, "Alt+CommandOrControl+I");
  inspect.click();
  assert.equal(contents.opened, true);
  inspect.click();
  assert.equal(contents.opened, false);
  app.isPackaged = true;
});

test("native editing and help actions follow the selected desktop language", () => {
  for (const [locale, edit, copy, help] of [
    ["hy", "Խմբագրել", "Պատճենել", "Օգնություն"],
    ["ru", "Правка", "Копировать", "Помощь"],
    ["en", "Edit", "Copy", "Help"],
  ]) {
    settings().set({ locale });
    installMenu(() => null);
    const menu = template.find((item) => item.label === edit);
    assert.equal(menu.submenu.find((item) => item.role === "copy").label, copy);
    assert.equal(template.find((item) => item.role === "help").label, help);
  }
});
