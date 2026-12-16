import { app } from "electron";
import { randomUUID } from "node:crypto";
import os from "node:os";
import { config } from "./config.ts";
import { settings, telemetryState } from "./store.ts";
import {
  errorName,
  safeErrorName,
  sizeBucket,
  stackFrames,
  type FunnelStep,
  type OpStats,
  type QueuedEvent,
  type TelemetryEventName,
  type TelemetryEvents,
} from "../shared/telemetry.ts";
import type { AuthStatus } from "../shared/host-ops.ts";

const FLUSH_INTERVAL_MS = 5 * 60 * 1000;
const ACTIVE_CHECK_MS = 60 * 60 * 1000;
const SEND_TIMEOUT_MS = 10_000;
const MAX_BATCH = 100;
const MAX_QUEUE = 500;
/** Per-op latency samples kept between flushes for the p95. */
const MAX_SAMPLES = 200;

interface OpAccumulator {
  n: number;
  failed: number;
  codes: Record<string, number>;
  ms: number[];
}

export interface TelemetryDeps {
  auth: { status(): AuthStatus; accessToken(): string | null };
}

/**
 * Anonymous usage and error reports to apollo-be (`POST /v1/telemetry`).
 * Lives in main so the renderer never talks to the network. Events are
 * queued in memory, persisted when delivery fails or the app quits, and
 * sent in batches. Turning the setting off drops everything not yet sent.
 */
export class Telemetry {
  private queue: QueuedEvent[] = [];
  private ops = new Map<string, OpAccumulator>();
  private flushTimer: NodeJS.Timeout | null = null;
  private activeTimer: NodeJS.Timeout | null = null;
  private flushing: Promise<void> | null = null;

  private readonly deps: TelemetryDeps;

  constructor(deps: TelemetryDeps) {
    this.deps = deps;
  }

  /** Build allows reporting (independent of the user's choice). */
  get available(): boolean {
    if (config.telemetry === "off" || !config.remoteReady) return false;
    return app.isPackaged || config.telemetry === "on";
  }

  get enabled(): boolean {
    return this.available && settings().get().telemetry !== false;
  }

  start(): void {
    if (!this.enabled) return;
    const state = telemetryState();
    if (!state.get().installId) state.set({ installId: randomUUID() });
    this.queue = [...state.get().queue];
    state.set({ queue: [] });
    this.milestone("installed");
    this.markActive();
    this.flushTimer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    this.flushTimer.unref();
    this.activeTimer = setInterval(() => this.markActive(), ACTIVE_CHECK_MS);
    this.activeTimer.unref();
  }

  /** Call after settings change; turning reports off discards pending data. */
  settingsChanged(): void {
    if (this.enabled) {
      if (!this.flushTimer) this.start();
      return;
    }
    this.queue = [];
    this.ops.clear();
    telemetryState().set({ queue: [] });
    if (this.flushTimer) clearInterval(this.flushTimer);
    if (this.activeTimer) clearInterval(this.activeTimer);
    this.flushTimer = null;
    this.activeTimer = null;
  }

  track<K extends TelemetryEventName>(
    name: K,
    props: TelemetryEvents[K],
  ): void {
    if (!this.enabled) return;
    this.queue.push({ name, at: new Date().toISOString(), props });
    if (this.queue.length > MAX_QUEUE)
      this.queue.splice(0, this.queue.length - MAX_QUEUE);
  }

  /** Once per UTC day while the app is open. */
  markActive(now: Date = new Date()): void {
    if (!this.enabled) return;
    const day = now.toISOString().slice(0, 10);
    const state = telemetryState();
    if (state.get().lastActiveDay === day) return;
    state.set({ lastActiveDay: day });
    const auth = this.deps.auth.status();
    const s = settings().get();
    this.track("app.active", {
      platform: process.platform,
      arch: process.arch,
      osRelease: os.release(),
      locale: s.locale,
      plan: auth.plan,
      signedIn: auth.state === "signedIn" || auth.state === "offlineGrace",
      deskRole: s.deskRole ?? "owner",
    });
  }

  /** Funnel steps are reported once per install. */
  milestone(step: FunnelStep): void {
    if (!this.enabled) return;
    const state = telemetryState();
    const done = state.get().milestones;
    if (done.includes(step)) return;
    state.set({ milestones: [...done, step] });
    this.track("funnel", { step });
  }

  /** Counts every IPC op; `code` is the failure code, null on success. */
  recordOp(op: string, ms: number, code: string | null): void {
    if (!this.enabled) return;
    const acc = this.ops.get(op) ?? { n: 0, failed: 0, codes: {}, ms: [] };
    acc.n++;
    if (code) {
      acc.failed++;
      acc.codes[code] = (acc.codes[code] ?? 0) + 1;
    }
    if (acc.ms.length < MAX_SAMPLES) acc.ms.push(Math.round(ms));
    this.ops.set(op, acc);
  }

  vaultOpened(stat: {
    counts: {
      subjects: number;
      wallets: number;
      transactions: number;
      cases: number;
    };
    chainOk: boolean;
  }): void {
    this.track("vault.opened", {
      subjects: sizeBucket(stat.counts.subjects),
      wallets: sizeBucket(stat.counts.wallets),
      transactions: sizeBucket(stat.counts.transactions),
      cases: sizeBucket(stat.counts.cases),
      chainOk: stat.chainOk,
    });
  }

  error(
    source: "main" | "renderer",
    kind: TelemetryEvents["error"]["kind"],
    name: string,
    stack: string | undefined,
  ): void {
    this.track("error", {
      source,
      kind,
      name: safeErrorName(name),
      frames: stackFrames(stack),
    });
  }

  /**
   * The process may be about to die: write the queue to disk synchronously
   * so the report goes out on the next launch.
   */
  mainCrashed(err: unknown, origin: string): void {
    if (!this.enabled) return;
    this.track("error", {
      source: "main",
      kind:
        origin === "unhandledRejection"
          ? "unhandledRejection"
          : "uncaughtException",
      name: errorName(err),
      frames: stackFrames(err instanceof Error ? err.stack : undefined),
    });
    this.persist();
  }

  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    this.flushing = this.send().finally(() => (this.flushing = null));
    return this.flushing;
  }

  /** Last chance on quit: one short attempt, then keep the rest on disk. */
  async stop(): Promise<void> {
    if (this.flushTimer) clearInterval(this.flushTimer);
    if (this.activeTimer) clearInterval(this.activeTimer);
    if (!this.enabled) return;
    await Promise.race([
      this.flush(),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
    this.persist();
  }

  private rollup(): void {
    if (this.ops.size === 0) return;
    const ops: Record<string, OpStats> = {};
    for (const [op, acc] of this.ops) {
      const sorted = [...acc.ms].sort((a, b) => a - b);
      ops[op] = {
        n: acc.n,
        failed: acc.failed,
        ms95: sorted.length
          ? sorted[
              Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
            ]!
          : null,
        codes: acc.codes,
      };
    }
    this.ops.clear();
    this.track("ops.rollup", { ops });
  }

  private persist(): void {
    if (!this.enabled) return;
    telemetryState().set({ queue: this.queue.slice(-MAX_QUEUE) });
  }

  private async send(): Promise<void> {
    if (!this.enabled) return;
    this.rollup();
    const installId = telemetryState().get().installId;
    while (installId && this.queue.length) {
      const batch = this.queue.slice(0, MAX_BATCH);
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      const token = this.deps.auth.accessToken();
      if (token) headers.authorization = `Bearer ${token}`;
      try {
        const res = await fetch(`${config.apiUrl}/v1/telemetry`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            installId,
            appVersion: app.getVersion(),
            platform: process.platform,
            events: batch,
          }),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        // 4xx means the server will never accept this batch; drop it.
        if (!res.ok && res.status >= 500) throw new Error(`${res.status}`);
      } catch {
        this.persist();
        return;
      }
      this.queue.splice(0, batch.length);
    }
    telemetryState().set({ queue: [] });
  }
}
