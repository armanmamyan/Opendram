import { Engine, isKnownOp, type EngineOptions } from "./engine.ts";
import type { OpName } from "./ops.ts";

/**
 * Message framing between Electron main and the engine utility process.
 * Requests: { id, op, payload }. Replies: { id, result }. Events: { event, data }.
 */
export interface EngineRequest {
  id: number;
  op: string;
  payload: unknown;
}
export interface EngineReply {
  id: number;
  result: unknown;
}
export interface EngineEvent {
  event: "changed" | "ready";
  data: unknown;
}

interface PortLike {
  on(event: "message", handler: (msg: { data: unknown }) => void): unknown;
  postMessage(message: unknown): void;
}

/** Attach an engine to any MessagePort-like transport (utilityProcess.parentPort). */
export function attachEngine(
  port: PortLike,
  options: EngineOptions = {},
): Engine {
  const engine = new Engine({
    ...options,
    onChange: (op: OpName) => {
      options.onChange?.(op);
      port.postMessage({
        event: "changed",
        data: { op },
      } satisfies EngineEvent);
    },
  });
  port.on("message", (msg) => {
    const req = msg.data as EngineRequest;
    if (!req || typeof req.id !== "number" || typeof req.op !== "string")
      return;
    const run = isKnownOp(req.op)
      ? engine.invoke(req.op, req.payload as never)
      : Promise.resolve({
          ok: false as const,
          code: "UNKNOWN_OP" as const,
          field: null,
          messageHy: "Անհայտ գործողություն։",
          messageRu: "Неизвестная операция.",
          messageEn: "Unknown operation.",
          detail: req.op,
        });
    void run.then((result) =>
      port.postMessage({ id: req.id, result } satisfies EngineReply),
    );
  });
  port.postMessage({ event: "ready", data: null } satisfies EngineEvent);
  return engine;
}

/** Entry point when run as an Electron utilityProcess. */
export function serveFromParentPort(
  options: EngineOptions = {},
): Engine | null {
  const parentPort = (
    process as unknown as { parentPort?: PortLike & { start?: () => void } }
  ).parentPort;
  if (!parentPort) return null;
  const engine = attachEngine(parentPort, options);
  parentPort.start?.();
  return engine;
}
