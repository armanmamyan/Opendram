import assert from "node:assert/strict";
import { test } from "node:test";
import { revealWindow, showWindowWhenReady } from "../src/main/window-show.ts";

function fakeWindow() {
  const windowListeners = new Map();
  const contentListeners = new Map();
  const win = {
    destroyed: false,
    visible: false,
    minimized: false,
    focused: false,
    isDestroyed() {
      return this.destroyed;
    },
    isVisible() {
      return this.visible;
    },
    isMinimized() {
      return this.minimized;
    },
    restore() {
      this.minimized = false;
    },
    show() {
      this.visible = true;
    },
    focus() {
      this.focused = true;
    },
    once(event, listener) {
      windowListeners.set(event, listener);
    },
    webContents: {
      once(event, listener) {
        contentListeners.set(event, listener);
      },
    },
  };
  return { win, windowListeners, contentListeners };
}

test("a second launch reveals a window that is still hidden", () => {
  const { win } = fakeWindow();
  revealWindow(win);
  assert.equal(win.visible, true);
  assert.equal(win.focused, true);
});

test("a minimized window is restored before it is focused", () => {
  const { win } = fakeWindow();
  win.visible = true;
  win.minimized = true;
  revealWindow(win);
  assert.equal(win.minimized, false);
  assert.equal(win.focused, true);
});

test("the window is shown when the page finishes loading if ready-to-show never fires", () => {
  const { win, windowListeners, contentListeners } = fakeWindow();
  showWindowWhenReady(win);
  assert.equal(typeof windowListeners.get("ready-to-show"), "function");
  assert.equal(typeof contentListeners.get("did-finish-load"), "function");
  assert.equal(typeof contentListeners.get("did-fail-load"), "function");
  contentListeners.get("did-finish-load")();
  assert.equal(win.visible, true);
  assert.equal(win.focused, true);
});

test("a failed load still shows the window instead of leaving a hidden process", () => {
  const { win, contentListeners } = fakeWindow();
  showWindowWhenReady(win);
  contentListeners.get("did-fail-load")();
  assert.equal(win.visible, true);
});
