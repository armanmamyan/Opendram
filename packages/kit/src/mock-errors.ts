/**
 * Prototype "backend" failure model.
 *
 * There is no server yet, so elevated actions run through this helper: it adds
 * latency, can fail the first attempt with a coded, retryable error, and always
 * succeeds once the user retries. That keeps the retry path visible in the UI
 * without trapping anyone in a loop.
 */
export type OpErrorCode =
  | "NETWORK_TIMEOUT"
  | "UPSTREAM_UNAVAILABLE"
  | "CONFLICT_STALE"
  | "RATE_LIMITED"
  | "STEP_UP_CANCELLED"
  | "STEP_UP_FAILED";

export class OpError extends Error {
  code: OpErrorCode;
  retryable: boolean;
  constructor(code: OpErrorCode, retryable = true) {
    super(code);
    this.name = "OpError";
    this.code = code;
    this.retryable = retryable;
  }
}

const attempts = new Map<string, number>();
const failureCodes: OpErrorCode[] = [
  "NETWORK_TIMEOUT",
  "UPSTREAM_UNAVAILABLE",
  "CONFLICT_STALE",
];

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Runs `work` behind simulated latency; only the first attempt of a key can fail. */
export async function runMockOp<T>(
  key: string,
  work: () => T | Promise<T>,
  opts: { failRate?: number; latency?: number } = {},
): Promise<T> {
  const attempt = (attempts.get(key) ?? 0) + 1;
  attempts.set(key, attempt);
  await wait(opts.latency ?? 650);
  if (attempt === 1 && Math.random() < (opts.failRate ?? 0.35)) {
    throw new OpError(
      failureCodes[Math.floor(Math.random() * failureCodes.length)]!,
    );
  }
  attempts.delete(key);
  return await work();
}

export function resetMockOp(key: string) {
  attempts.delete(key);
}

export function errorCodeOf(e: unknown): OpErrorCode {
  return e instanceof OpError ? e.code : "UPSTREAM_UNAVAILABLE";
}
