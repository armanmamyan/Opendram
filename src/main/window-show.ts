/**
 * Showing the main window. Kept free of Electron imports so tests can
 * exercise the Windows fallback without mocking the whole shell.
 *
 * Electron 44.4.0–44.4.2 never emits `ready-to-show` for a hidden window
 * that uses `titleBarOverlay` (electron/electron#54025). Waiting only on
 * that event leaves a live process and no window.
 */
export type RevealableWindow = {
  isDestroyed(): boolean;
  isVisible(): boolean;
  isMinimized(): boolean;
  restore(): void;
  show(): void;
  focus(): void;
  once(event: "ready-to-show", listener: () => void): void;
  webContents: {
    once(
      event: "did-finish-load" | "did-fail-load",
      listener: () => void,
    ): void;
  };
};

export function revealWindow(win: RevealableWindow): void {
  if (win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

export function showWindowWhenReady(win: RevealableWindow): void {
  const show = () => revealWindow(win);
  win.once("ready-to-show", show);
  win.webContents.once("did-finish-load", show);
  win.webContents.once("did-fail-load", show);
}
