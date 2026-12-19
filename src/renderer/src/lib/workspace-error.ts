import { CaspError } from "./casp";

/**
 * True when only signing in again can help. An unreachable or paused project
 * keeps the saved session, so those failures should offer a retry instead.
 */
export function needsSignIn(err: unknown): err is CaspError {
  return (
    err instanceof CaspError &&
    (err.failure.detail === "SIGN_IN_REQUIRED" ||
      err.failure.detail === "MEMBERSHIP_REQUIRED")
  );
}

/** Workspace failures carry a code in `detail`; show its sentence when one exists. */
export function workspaceErrorText(
  err: unknown,
  t: (key: string) => string,
): string {
  const code = err instanceof CaspError ? err.failure.detail : null;
  const label = code ? `workspace.error.${code}` : "";
  const translated = label ? t(label) : "";
  return translated && translated !== label
    ? translated
    : t("workspace.failed");
}
