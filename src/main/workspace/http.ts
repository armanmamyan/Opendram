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
    } | null;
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
