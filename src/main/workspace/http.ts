export class WorkspaceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export async function jsonRequest<T>(
  url: string,
  init: RequestInit,
  failureCode: string,
  timeoutMs = 35_000,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new WorkspaceError("WORKSPACE_UNREACHABLE", 503);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: unknown;
      error_code?: unknown;
    } | null;
    // Supabase Auth uses lowercase codes. Never forward its raw message or payload.
    if (failureCode === "WORKSPACE_AUTH_FAILED") {
      const authCode = body?.error_code ?? body?.code;
      if (authCode === "weak_password")
        throw new WorkspaceError("PASSWORD_WEAK", response.status);
      if (authCode === "same_password")
        throw new WorkspaceError("PASSWORD_UNCHANGED", response.status);
      if (authCode === "otp_expired")
        throw new WorkspaceError("INVITE_INVALID", response.status);
      if (
        authCode === "reauthentication_needed" ||
        authCode === "session_not_found"
      )
        throw new WorkspaceError("SIGN_IN_REQUIRED", response.status);
      if (response.status === 429)
        throw new WorkspaceError("WORKSPACE_AUTH_RATE_LIMIT", response.status);
    }
    const code =
      typeof body?.code === "string" && /^[A-Z_]{3,60}$/.test(body.code)
        ? body.code
        : failureCode;
    throw new WorkspaceError(code, response.status);
  }
  if (response.status === 204) return undefined as T;
  const raw = await response.text();
  return raw ? (JSON.parse(raw) as T) : (undefined as T);
}

export function post(body: unknown): RequestInit {
  return {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  };
}
