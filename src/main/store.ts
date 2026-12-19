import { app } from "electron";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { HostSettings, RecentVault } from "../shared/host-ops.ts";
import type { FunnelStep, QueuedEvent } from "../shared/telemetry.ts";

/** Tiny JSON settings store in userData. Not for secrets (see tokens.ts). */
class JsonStore<T extends object> {
  private readonly file: string;
  private cache: T;

  constructor(name: string, defaults: T) {
    this.file = path.join(app.getPath("userData"), name);
    this.cache = { ...defaults, ...this.read() };
  }

  private read(): Partial<T> {
    try {
      return JSON.parse(readFileSync(this.file, "utf8")) as Partial<T>;
    } catch {
      return {};
    }
  }

  get(): T {
    return this.cache;
  }

  set(patch: Partial<T>): T {
    this.cache = { ...this.cache, ...patch };
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.cache, null, 2));
    renameSync(tmp, this.file);
    return this.cache;
  }
}

let registrationStore: JsonStore<{ hasRegisteredAccount: boolean }> | null =
  null;

/** Account history survives sign-out and is separate from renderer-editable settings. */
export function registration() {
  registrationStore ??= new JsonStore("account.json", {
    hasRegisteredAccount: false,
  });
  return registrationStore;
}

export function rememberAccount(): void {
  if (!registration().get().hasRegisteredAccount) {
    registration().set({ hasRegisteredAccount: true });
  }
}

let settingsStore: JsonStore<HostSettings> | null = null;
let recentsStore: JsonStore<{ items: RecentVault[] }> | null = null;

export function settings(): JsonStore<HostSettings> {
  settingsStore ??= new JsonStore<HostSettings>("settings.json", {
    theme: "system",
    locale: null,
    lastVaultPath: null,
    sidebarWidth: 240,
    shortcuts: {},
    deskRole: "owner",
    telemetry: true,
  });
  return settingsStore;
}

export interface TelemetryState {
  /** Random per-install id; not derived from the machine or the user. */
  installId: string | null;
  /** UTC day (YYYY-MM-DD) of the last app.active event. */
  lastActiveDay: string | null;
  milestones: FunnelStep[];
  /** Events not yet delivered (offline, or the app quit before a flush). */
  queue: QueuedEvent[];
}

let telemetryStore: JsonStore<TelemetryState> | null = null;

/** Main-process only; the renderer never reads or writes it. */
export function telemetryState(): JsonStore<TelemetryState> {
  telemetryStore ??= new JsonStore<TelemetryState>("telemetry.json", {
    installId: null,
    lastActiveDay: null,
    milestones: [],
    queue: [],
  });
  return telemetryStore;
}

export function recents() {
  recentsStore ??= new JsonStore<{ items: RecentVault[] }>("recents.json", {
    items: [],
  });
  const store = recentsStore;
  return {
    list(): RecentVault[] {
      return [...store.get().items].sort((a, b) =>
        b.lastOpenedAt.localeCompare(a.lastOpenedAt),
      );
    },
    touch(entry: RecentVault): RecentVault[] {
      const items = store.get().items.filter((r) => r.path !== entry.path);
      const previous = store.get().items.find((r) => r.path === entry.path);
      items.unshift({
        ...entry,
        archived: previous?.archived,
        workspace: previous?.workspace,
      });
      store.set({ items: items.slice(0, 10) });
      return this.list();
    },
    archive(p: string, workspace?: RecentVault["workspace"]): void {
      const items = store.get().items.filter((item) => item.path !== p);
      const previous = store.get().items.find((item) => item.path === p);
      items.unshift({
        path: p,
        displayName: previous?.displayName ?? path.basename(p),
        lastOpenedAt: new Date().toISOString(),
        archived: true,
        workspace: workspace ?? previous?.workspace,
      });
      store.set({ items: items.slice(0, 10) });
    },
    remove(p: string): RecentVault[] {
      store.set({ items: store.get().items.filter((r) => r.path !== p) });
      return this.list();
    },
  };
}
