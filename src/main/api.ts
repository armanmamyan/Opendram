import { REMOTE_NOT_CONFIGURED, config } from "./config.ts";
import type { Entitlements } from "../shared/host-ops.ts";

/** Errors from apollo-be keep their HTTP status so auth can tell 401 from network. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(status: number, code: string | null, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
  get isAuth(): boolean {
    return this.status === 401 || this.status === 403;
  }
}

export class NetworkError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "NetworkError";
  }
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  user: { id: string; email: string | null };
  tenant: { id: string; displayName: string };
}

export interface DesktopMe {
  user: { id: string; email: string | null };
  tenant: { id: string; displayName: string };
  plan: "free" | "pro";
  entitlements: Entitlements;
  portalUrls: { upgrade: string; adjustPlan: string; invite: string };
}

async function request<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  // Tokens never go to a non-https server from a packaged build.
  if (!config.remoteReady) throw new NetworkError(REMOTE_NOT_CONFIGURED);
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string>) },
    });
  } catch (err) {
    throw new NetworkError(err);
  }
  if (!res.ok) {
    let code: string | null = null;
    let message = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { code?: string; message?: string };
      code = body.code ?? null;
      message = body.message ?? message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, code, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  exchange(clerkSessionJwt: string): Promise<TokenResponse> {
    return request("/v1/auth/desktop/exchange", {
      method: "POST",
      body: JSON.stringify({ clerk_session_jwt: clerkSessionJwt }),
    });
  },
  refresh(refreshToken: string): Promise<TokenResponse> {
    return request("/v1/auth/desktop/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  },
  revoke(refreshToken: string): Promise<void> {
    return request("/v1/auth/desktop/revoke", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  },
  /** Development only; apollo-be disables this route in production. */
  devToken(input: {
    actorId: string;
    tenantId: string;
    role: string;
  }): Promise<{ access_token: string }> {
    return request("/v1/auth/dev-token", {
      method: "POST",
      body: JSON.stringify({
        actor_id: input.actorId,
        tenant_id: input.tenantId,
        authority_domain: "casp",
        role: input.role,
      }),
    });
  },
  meDesktop(token: string): Promise<DesktopMe> {
    return request("/v1/me/desktop", { token });
  },
  entitlements(token: string): Promise<Entitlements> {
    return request("/v1/billing/entitlements", { token });
  },
  heartbeat(
    token: string,
    vaultId: string,
  ): Promise<{ linked: boolean; vaultId: string; lastSeenAt: string | null }> {
    return request("/v1/vaults/heartbeat", {
      method: "POST",
      token,
      body: JSON.stringify({ vault_id: vaultId }),
    });
  },
};
