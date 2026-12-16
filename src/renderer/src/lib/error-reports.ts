import { invoke, isElectron } from "./casp";

/** A render loop must not flood main with the same error. */
const MAX_REPORTS = 20;

/**
 * Forwards uncaught renderer errors to main as error type + stack. Main
 * keeps only `file:line:col` frames, and only when reports are on.
 */
export function installErrorReports(): void {
  if (!isElectron) return;
  let sent = 0;
  const report = (kind: "error" | "unhandledRejection", err: unknown) => {
    if (sent >= MAX_REPORTS) return;
    sent++;
    const name = err instanceof Error ? err.name : typeof err;
    const stack = err instanceof Error ? err.stack : undefined;
    void invoke("host.telemetry.error", { kind, name, stack }).catch(
      () => undefined,
    );
  };
  window.addEventListener("error", (e) => report("error", e.error));
  window.addEventListener("unhandledrejection", (e) =>
    report("unhandledRejection", e.reason),
  );
}
