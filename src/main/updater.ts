import { app } from "electron";
import { existsSync } from "node:fs";
import { EventEmitter } from "node:events";
import path from "node:path";
import type { UpdateState } from "../shared/host-ops.ts";

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

/**
 * electron-updater plumbing. One installer updates app + engine together
 * (they are the same bundle). The vault folder is never touched by updates;
 * migrations happen in the engine on open and always back up first.
 */
export class Updater extends EventEmitter {
  private state: UpdateState = app.isPackaged ? "idle" : "unsupported";
  private version: string | null = null;
  private autoUpdater: typeof import("electron-updater").autoUpdater | null =
    null;

  async init(): Promise<void> {
    if (!app.isPackaged) return;
    // electron-builder only writes app-update.yml when the release was built
    // with an update feed (OPENDRAM_UPDATE_URL); without it there is nothing
    // to check, so say "unsupported" instead of failing every launch.
    if (!existsSync(path.join(process.resourcesPath, "app-update.yml"))) {
      this.state = "unsupported";
      return;
    }
    try {
      const mod = await import("electron-updater");
      const au = mod.autoUpdater;
      this.autoUpdater = au;
      au.autoDownload = true;
      au.autoInstallOnAppQuit = true;
      au.on("checking-for-update", () => this.set("checking"));
      au.on("update-available", (info) => this.set("available", info.version));
      au.on("update-not-available", () => this.set("none"));
      au.on("download-progress", (p) =>
        this.emit("changed", {
          state: "downloading" as UpdateState,
          version: this.version,
          percent: Math.round(p.percent),
        }),
      );
      au.on("update-downloaded", (info) => this.set("ready", info.version));
      au.on("error", () => this.set("error"));
      setTimeout(() => void this.check(), 15_000);
      // The app often stays open for days; keep checking so a release
      // reaches it without a restart. Skip while one is already in hand.
      setInterval(() => {
        if (this.state !== "available" && this.state !== "ready")
          void this.check();
      }, CHECK_INTERVAL_MS).unref();
    } catch {
      this.state = "unsupported";
    }
  }

  private set(state: UpdateState, version?: string) {
    this.state = state;
    if (version) this.version = version;
    this.emit("changed", { state, version: this.version });
  }

  async check(): Promise<{ state: UpdateState; version: string | null }> {
    if (this.autoUpdater) {
      try {
        await this.autoUpdater.checkForUpdates();
      } catch {
        this.set("error");
      }
    }
    return { state: this.state, version: this.version };
  }

  install(): void {
    if (this.state === "ready") this.autoUpdater?.quitAndInstall();
  }
}
