import { AiError } from "./errors.ts";
import { ToolProcess, type LaunchTarget } from "./launch.ts";

type Params = Record<string, unknown>;

export class RpcError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.name = "RpcError";
    this.code = code;
  }
}

export interface RpcHandlers {
  onNotification?: (method: string, params: Params) => void;
  /** Answers a question from the tool. Throwing sends an error back. */
  onRequest?: (method: string, params: Params) => Promise<unknown>;
}

/** JSON-RPC over one JSON object per line, as Codex, ACP and Muse speak it. */
export class RpcProcess {
  readonly tool: ToolProcess;
  handlers: RpcHandlers = {};
  private nextId = 1;
  private readonly version: { jsonrpc?: "2.0" };
  private readonly pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();

  constructor(
    target: LaunchTarget,
    args: string[],
    cwd: string,
    /** Codex leaves the `jsonrpc` member out. */
    options: { jsonrpc: boolean },
  ) {
    this.version = options.jsonrpc ? { jsonrpc: "2.0" } : {};
    this.tool = new ToolProcess(target, args, cwd, (line) => this.read(line));
    void this.tool.done.then(() => {
      const gone = new AiError("TOOL_STOPPED", this.tool.errorOutput);
      for (const waiter of this.pending.values()) waiter.reject(gone);
      this.pending.clear();
    });
  }

  private write(message: Params): void {
    this.tool.write(`${JSON.stringify({ ...this.version, ...message })}\n`);
  }

  private read(line: string): void {
    let message: Params;
    try {
      message = JSON.parse(line) as Params;
    } catch {
      return; // Some tools print a banner before the protocol starts.
    }
    if (!message || typeof message !== "object") return;
    const { id, method } = message;
    const params = (message["params"] ?? {}) as Params;
    if (typeof method === "string") {
      if (id === undefined || id === null)
        this.handlers.onNotification?.(method, params);
      else void this.answer(id, method, params);
      return;
    }
    const waiter = this.pending.get(Number(id));
    if (!waiter) return;
    this.pending.delete(Number(id));
    const error = message["error"] as
      { code?: number; message?: string } | undefined;
    if (error)
      waiter.reject(new RpcError(error.code ?? 0, error.message ?? "error"));
    else waiter.resolve(message["result"]);
  }

  private async answer(
    id: unknown,
    method: string,
    params: Params,
  ): Promise<void> {
    try {
      if (!this.handlers.onRequest) throw new Error("not supported");
      const result = await this.handlers.onRequest(method, params);
      this.write({ id, result: result ?? {} });
    } catch (err) {
      this.write({
        id,
        error: {
          code: err instanceof RpcError ? err.code : -32601,
          message: err instanceof Error ? err.message : "not supported",
        },
      });
    }
  }

  /** `timeoutMs` 0 waits as long as the tool runs (a whole turn). */
  request<T = Params>(
    method: string,
    params: Params = {},
    timeoutMs = 30_000,
  ): Promise<T> {
    if (!this.tool.running)
      return Promise.reject(new AiError("TOOL_STOPPED", this.tool.errorOutput));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = timeoutMs
        ? setTimeout(() => {
            this.pending.delete(id);
            reject(new AiError("TOOL_TIMEOUT", method));
          }, timeoutMs)
        : null;
      const settle =
        <A>(fn: (value: A) => void) =>
        (value: A) => {
          if (timer) clearTimeout(timer);
          fn(value);
        };
      this.pending.set(id, {
        resolve: settle(resolve as (v: unknown) => void),
        reject: settle(reject),
      });
      this.write({ id, method, params });
    });
  }

  notify(method: string, params?: Params): void {
    this.write(params ? { method, params } : { method });
  }

  close(): void {
    this.tool.kill();
  }
}
