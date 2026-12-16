/**
 * Usage and error events the desktop may send to apollo-be. apollo-be keeps
 * its own allowlist (src/telemetry/telemetry.schema.ts) and drops anything
 * else, so a field added here must be added there too. Never put record
 * contents, names, paths, amounts or free text in an event.
 */
export type SizeBucket = "0" | "1-9" | "10-99" | "100-999" | "1k-9k" | "10k+";

export type FunnelStep =
  | "installed"
  | "vault_created"
  | "first_user"
  | "first_wallet"
  | "first_transaction"
  | "first_case"
  | "first_export"
  | "sumsub_connected"
  | "signed_in";

export interface OpStats {
  n: number;
  failed: number;
  ms95: number | null;
  codes: Record<string, number>;
}

export interface TelemetryEvents {
  "app.active": {
    platform: string;
    arch: string;
    osRelease: string;
    locale: "hy" | "ru" | "en" | null;
    plan: "free" | "pro";
    signedIn: boolean;
    deskRole: "owner" | "compliance" | "operator";
  };
  "app.started": { startupMs: number };
  "ops.rollup": { ops: Record<string, OpStats> };
  "vault.opened": {
    subjects: SizeBucket;
    wallets: SizeBucket;
    transactions: SizeBucket;
    cases: SizeBucket;
    chainOk: boolean;
  };
  "engine.crashed": { exitCode: number | null };
  "renderer.gone": { reason: string; exitCode: number };
  error: {
    source: "main" | "renderer";
    kind: "uncaughtException" | "unhandledRejection" | "error";
    name: string;
    frames: string[];
  };
  "update.failed": { state: string };
  "update.ready": { version: string };
  funnel: { step: FunnelStep };
}

export type TelemetryEventName = keyof TelemetryEvents;

export interface QueuedEvent {
  name: TelemetryEventName;
  at: string;
  props: TelemetryEvents[TelemetryEventName];
}

export function sizeBucket(n: number): SizeBucket {
  if (n <= 0) return "0";
  if (n < 10) return "1-9";
  if (n < 100) return "10-99";
  if (n < 1000) return "100-999";
  if (n < 10_000) return "1k-9k";
  return "10k+";
}

const TOKEN = /^[A-Za-z0-9._:-]+$/;

/** Error class names and typeof results only; anything else becomes "Error". */
const ERROR_NAME =
  /^(?:[A-Za-z]{0,58}(?:Error|Exception)|string|number|bigint|boolean|symbol|undefined|object|function)$/;

/** Name of a thrown value (an Error's class name, else its typeof). */
export function errorName(err: unknown): string {
  return safeErrorName(err instanceof Error ? err.name : typeof err);
}

export function safeErrorName(name: unknown): string {
  return typeof name === "string" && ERROR_NAME.test(name) ? name : "Error";
}

/**
 * `file.js:line:col` for each stack frame outside node internals and
 * dependencies. Directories are dropped, so no user or vault path is sent.
 */
export function stackFrames(stack: string | undefined, max = 8): string[] {
  if (!stack) return [];
  const frames: string[] = [];
  for (const line of stack.split("\n").slice(1)) {
    if (/node:|node_modules|electron\/js2c/.test(line)) continue;
    const m = /([^\s()/\\]+):(\d+):(\d+)\)?\s*$/.exec(line.trim());
    if (!m) continue;
    const frame = `${m[1]}:${m[2]}:${m[3]}`;
    if (frame.length <= 80 && TOKEN.test(frame)) frames.push(frame);
    if (frames.length >= max) break;
  }
  return frames;
}
