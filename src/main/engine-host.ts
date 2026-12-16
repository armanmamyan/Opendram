import { app, utilityProcess, type UtilityProcess } from "electron";
import { EventEmitter } from "node:events";
import path from "node:path";
import type {
  EngineEvent,
  EngineReply,
  EngineRequest,
  EngineResult,
  OpName,
  OpPayload,
  OpResult,
} from "@apollo/engine/protocol";

/**
 * Runs the engine in an Electron utilityProcess (a Node child with a
 * MessagePort to main). Crashes restart it; the renderer sees an event.
 */
const INVOKE_TIMEOUT_MS = 120_000;
const STOP_TIMEOUT_MS = 4_000;

export class EngineHost extends EventEmitter {
  private child: UtilityProcess | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (result: unknown) => void; timer: ReturnType<typeof setTimeout> }
  >();
  private ready = false;
  private readyWaiters: ((ready: boolean) => void)[] = [];
  private restarts = 0;
  private stopping = false;

  start(): void {
    if (this.child || this.stopping) return;
    const script = path.join(__dirname, "engine-worker.js");
    const child = utilityProcess.fork(script, [], {
      serviceName: "casp-engine",
      env: {
        ...process.env,
        CASP_FONT_DIR: fontDir(),
        CASP_BRAND_DIR: brandDir(),
        CASP_PACKS_DIR: packsDir(),
      },
    });
    this.child = child;
    child.on("message", (msg: EngineReply | EngineEvent) => {
      if ("event" in msg) {
        if (msg.event === "ready") {
          this.ready = true;
          this.restarts = 0;
          this.flushReadyWaiters(true);
          this.emit("ready");
        } else {
          this.emit("event", msg);
        }
        return;
      }
      const pending = this.pending.get(msg.id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(msg.id);
        pending.resolve(msg.result);
      }
    });
    child.on("exit", (code) => {
      this.child = null;
      this.ready = false;
      for (const [, pending] of this.pending) {
        clearTimeout(pending.timer);
        pending.resolve({
          ok: false,
          code: "INTERNAL",
          field: null,
          messageHy: "Շարժիչը վերագործարկվում է։",
          messageRu: "Движок перезапускается.",
          messageEn: "The engine restarted; try again.",
          detail: `exit ${code}`,
        });
      }
      this.pending.clear();
      this.emit("crashed", code);
      if (!this.stopping && this.restarts < 3) {
        this.restarts++;
        setTimeout(() => this.start(), 500 * this.restarts);
      } else {
        // No restart is coming: callers waiting for "ready" must not hang.
        this.flushReadyWaiters(false);
      }
    });
  }

  private flushReadyWaiters(ready: boolean): void {
    const waiters = this.readyWaiters;
    this.readyWaiters = [];
    for (const w of waiters) w(ready);
  }

  /** Resolves true once the worker is ready, false on give-up or timeout. */
  private whenReady(timeoutMs: number): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    return new Promise((resolve) => {
      const waiter = (ready: boolean) => {
        clearTimeout(timer);
        resolve(ready);
      };
      const timer = setTimeout(() => {
        this.readyWaiters = this.readyWaiters.filter((w) => w !== waiter);
        resolve(false);
      }, timeoutMs);
      this.readyWaiters.push(waiter);
    });
  }

  async invoke<K extends OpName>(
    op: K,
    payload: OpPayload<K>,
  ): Promise<EngineResult<OpResult<K>>> {
    if (this.stopping) {
      return {
        ok: false,
        code: "INTERNAL",
        field: null,
        messageHy: "Շարժիչը կանգնում է։",
        messageRu: "Движок останавливается.",
        messageEn: "The engine is stopping.",
      };
    }
    this.start();
    if (!(await this.whenReady(INVOKE_TIMEOUT_MS))) {
      return {
        ok: false,
        code: "INTERNAL",
        field: null,
        messageHy: "Շարժիչը հասանելի չէ։",
        messageRu: "Движок недоступен.",
        messageEn: "The engine is not running.",
        detail: `engine not ready op=${op}`,
      };
    }
    const id = this.nextId++;
    const req: EngineRequest = { id, op, payload };
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({
          ok: false,
          code: "INTERNAL",
          field: null,
          messageHy: "Շարժիչը չպատասխանեց։",
          messageRu: "Движок не ответил.",
          messageEn: "The engine did not respond.",
          detail: `timeout ${INVOKE_TIMEOUT_MS}ms op=${op}`,
        });
      }, INVOKE_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: resolve as (r: unknown) => void,
        timer,
      });
      if (!this.child) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve({
          ok: false,
          code: "INTERNAL",
          field: null,
          messageHy: "Շարժիչը հասանելի չէ։",
          messageRu: "Движок недоступен.",
          messageEn: "The engine is not running.",
        });
        return;
      }
      this.child.postMessage(req);
    });
  }

  async stop(): Promise<void> {
    if (this.stopping) return;
    if (!this.child) {
      this.stopping = true;
      return;
    }
    const close = this.invoke("vault.close", undefined).catch(() => undefined);
    this.stopping = true;
    await Promise.race([
      close,
      new Promise<void>((resolve) => setTimeout(resolve, STOP_TIMEOUT_MS)),
    ]);
    this.child?.kill();
    this.child = null;
    this.ready = false;
  }
}

/** Packaged builds ship fonts under resources/fonts; dev reads the package assets. */
function fontDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "fonts")
    : path.resolve(app.getAppPath(), "packages/engine/assets/fonts");
}

/** Brand mark for PDF letterheads: resources/brand packaged, repo dir in dev. */
function brandDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "brand")
    : path.resolve(app.getAppPath(), "packages/engine/assets/brand");
}

/** Shipped jurisdiction packs: resources/packs when packaged, repo dir in dev. */
function packsDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "packs")
    : path.resolve(app.getAppPath(), "packages/engine/resources/packs");
}
