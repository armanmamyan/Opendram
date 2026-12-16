import { randomUUID } from "node:crypto";
import { MUTATING_OPS, type OpName } from "@apollo/engine/protocol";
import {
  connectionKey,
  joinLink,
  neonOrigin,
  neonStagingUrl,
  parseWorkspaceInvite,
  validPublicKey,
  workspaceApi,
  workspaceOrigin,
  type WorkspaceConnection,
  type WorkspaceInvite,
  type WorkspaceProfile,
  type WorkspaceSessionInfo,
} from "../../shared/workspace.ts";
import { jsonRequest, post, WorkspaceError } from "./http.ts";
import {
  loadWorkspaces,
  saveWorkspaces,
  type Credentials,
  type SavedWorkspace,
} from "./session.ts";

export class WorkspaceManager {
  private entries: Map<string, SavedWorkspace> | null = null;
  private active: SavedWorkspace | null = null;
  private profile: WorkspaceProfile | null = null;
  private revision: string | undefined;
  private accepting: { link: string; credentials: Credentials } | null = null;
  private incoming: string | null = null;
  private poll: ReturnType<typeof setInterval> | undefined;
  private refreshing: Promise<Credentials> | null = null;

  private readonly changed: (op: string) => void;

  constructor(changed: (op: string) => void) {
    this.changed = changed;
  }

  receiveLink(link: string) {
    this.incoming = link;
  }

  takeLink() {
    const link = this.incoming;
    this.incoming = null;
    return link;
  }

  private sessions() {
    return (this.entries ??= loadWorkspaces());
  }

  list() {
    return [...this.sessions().values()].map(
      ({ project, name, publishableKey, provider, origin }) => ({
        project,
        name,
        publishableKey,
        provider,
        origin,
      }),
    );
  }

  status(): WorkspaceSessionInfo | null {
    return this.active && this.profile
      ? {
          project: this.active.project,
          provider: this.active.provider,
          origin: this.active.origin,
          publishableKey: this.active.publishableKey,
          profile: this.profile,
        }
      : null;
  }

  get selected() {
    return this.active !== null;
  }

  close() {
    clearInterval(this.poll);
    this.poll = undefined;
    this.active = null;
    this.profile = null;
    this.revision = undefined;
    this.refreshing = null;
    this.changed("vault.close");
  }

  private auth<T>(
    target: WorkspaceConnection,
    path: string,
    init: RequestInit,
  ) {
    if (!validPublicKey(target.publishableKey))
      throw new WorkspaceError("INVALID_PROJECT_KEY", 400);
    return jsonRequest<T>(
      `${workspaceOrigin(target.project)}/auth/v1/${path}`,
      {
        ...init,
        headers: { ...init.headers, apikey: target.publishableKey },
      },
      "WORKSPACE_AUTH_FAILED",
    );
  }

  private request<T>(
    target: WorkspaceConnection,
    token: string,
    body: unknown,
  ) {
    const options = post(body);
    const neon = target.provider === "neon";
    return jsonRequest<{ data: T }>(
      neon
        ? neonOrigin(target.origin ?? "")
        : `${workspaceOrigin(target.project)}/functions/v1/${workspaceApi}`,
      {
        ...options,
        headers: {
          ...options.headers,
          ...(neon ? {} : { apikey: target.publishableKey }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
      },
      "WORKSPACE_REQUEST_FAILED",
    ).then(({ data }) => data);
  }

  private async activate(target: SavedWorkspace, profile: WorkspaceProfile) {
    const key = connectionKey(target);
    target.project ||= this.sessions().get(key)?.project ?? "";
    this.sessions().set(key, target);
    saveWorkspaces(this.sessions());
    this.active = target;
    this.profile = profile;
    this.revision = profile.revision;
    this.refreshing = null;
    clearInterval(this.poll);
    let lastCleanup = 0;
    this.poll = setInterval(() => {
      void this.api<WorkspaceProfile>({ action: "profile" })
        .then((current) => {
          if (this.active !== target) return;
          if (
            target.provider === "neon" &&
            Date.now() - lastCleanup > 600_000
          ) {
            lastCleanup = Date.now();
            void this.api({ action: "evidence.cleanup" }).catch(() => {});
          }
          const roleChanged = this.profile?.role !== current.role;
          if (
            roleChanged ||
            this.revision !== current.revision ||
            this.profile?.seatLimit !== current.seatLimit ||
            this.profile?.name !== current.name
          ) {
            this.profile = current;
            this.changed(
              roleChanged ? "workspace.permissions" : "workspace.refresh",
            );
          }
        })
        .catch(() => {});
    }, 15_000);
    this.poll.unref();
    this.changed("vault.open");
    return this.status()!;
  }

  private async tokens(
    target: WorkspaceConnection,
    endpoint: string,
    request: RequestInit,
  ): Promise<Credentials> {
    const response = await this.auth<Credentials & { expires_in?: number }>(
      target,
      endpoint,
      request,
    );
    if (!response?.access_token || !response.refresh_token)
      throw new WorkspaceError("WORKSPACE_AUTH_FAILED", 401);
    return {
      ...response,
      expires_at:
        response.expires_at ??
        Math.floor(Date.now() / 1000) + (response.expires_in ?? 3600),
    };
  }

  async signIn(
    input: WorkspaceConnection & { email: string; password: string },
  ) {
    const { project, publishableKey, provider, origin, email, password } =
      input;
    if (provider === "neon") {
      let safeOrigin: string;
      try {
        safeOrigin = neonOrigin(origin ?? "");
      } catch {
        throw new WorkspaceError("NEON_INVALID_ORIGIN", 400);
      }
      return this.neonSignIn(
        { project, publishableKey: "", provider, origin: safeOrigin },
        {
          action: "auth.signIn",
          email,
          password,
        },
      );
    }
    const target = { project, publishableKey };
    const credentials = await this.tokens(
      target,
      "token?grant_type=password",
      post({ email, password }),
    );
    const profile = await this.request<WorkspaceProfile>(
      target,
      credentials.access_token,
      { action: "profile" },
    );
    return this.activate(
      { ...target, credentials, name: profile.name },
      profile,
    );
  }

  private async neonSignIn(
    target: WorkspaceConnection,
    body: Record<string, unknown>,
  ) {
    const credentials = await this.request<Credentials>(target, "", body);
    if (
      typeof credentials?.access_token !== "string" ||
      !credentials.access_token ||
      !Number.isSafeInteger(credentials.expires_at)
    )
      throw new WorkspaceError("WORKSPACE_AUTH_FAILED", 401);
    const profile = await this.request<WorkspaceProfile>(
      target,
      credentials.access_token,
      { action: "profile" },
    );
    if (body.workspaceId && profile.id !== body.workspaceId)
      throw new WorkspaceError("INVITE_INVALID", 403);
    return this.activate(
      { ...target, credentials, name: profile.name },
      profile,
    );
  }

  async accept(raw: string, password: string) {
    let invitation: WorkspaceInvite;
    try {
      invitation = parseWorkspaceInvite(raw);
    } catch {
      throw new WorkspaceError("INVITE_INVALID", 400);
    }
    const {
      project,
      publishableKey,
      provider,
      origin,
      workspaceId,
      id,
      token,
      claim,
      type,
    } = invitation;
    if (
      typeof password !== "string" ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72
    )
      throw new WorkspaceError("INVALID_PASSWORD", 400);
    if (provider === "neon")
      return this.neonSignIn(
        { project, publishableKey, provider, origin },
        {
          action: "auth.accept",
          workspaceId,
          id,
          token,
          type,
          password,
        },
      );
    const target = { project, publishableKey };
    const credentials =
      this.accepting?.link === raw
        ? this.accepting.credentials
        : await this.tokens(
            target,
            "verify",
            post({ token_hash: token, type }),
          );
    this.accepting = { link: raw, credentials };
    const update = post({ password });
    await this.auth(target, "user", {
      ...update,
      method: "PUT",
      headers: {
        ...update.headers,
        authorization: `Bearer ${credentials.access_token}`,
      },
    });
    const profile = await this.request<WorkspaceProfile>(
      target,
      credentials.access_token,
      type === "recovery"
        ? { action: "profile" }
        : { action: "claim", id, claim },
    );
    this.accepting = null;
    return this.activate(
      { ...target, credentials, name: profile.name },
      profile,
    );
  }

  private async refresh(target: SavedWorkspace) {
    if (target.provider === "neon")
      throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    const credentials = await this.tokens(
      target,
      "token?grant_type=refresh_token",
      post({ refresh_token: target.credentials.refresh_token }),
    );
    target.credentials = credentials;
    saveWorkspaces(this.sessions());
    return credentials;
  }

  async reopen(connection: WorkspaceConnection) {
    const target = this.sessions().get(connectionKey(connection));
    if (!target) throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    if (this.active === target) {
      this.profile = await this.api<WorkspaceProfile>({ action: "profile" });
      this.changed("vault.open");
      return this.status()!;
    }
    if (target.credentials.expires_at * 1000 < Date.now() + 30_000)
      await this.refresh(target);
    const profile = await this.request<WorkspaceProfile>(
      target,
      target.credentials.access_token,
      { action: "profile" },
    );
    return this.activate(target, profile);
  }

  async api<T>(body: unknown, retry = false): Promise<T> {
    const target = this.active;
    if (!target) throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    try {
      if (target.credentials.expires_at * 1000 < Date.now() + 30_000) {
        const pending = (this.refreshing ??= this.refresh(target));
        try {
          await pending;
        } finally {
          if (this.refreshing === pending) this.refreshing = null;
        }
      }
      const request = () =>
        this.request<T>(target, target.credentials.access_token, body);
      const result = await request().catch((error: unknown) => {
        if (
          retry &&
          this.active === target &&
          error instanceof WorkspaceError &&
          error.code === "WORKSPACE_UNREACHABLE"
        )
          return request();
        throw error;
      });
      if (this.active !== target)
        throw new WorkspaceError("WORKSPACE_SWITCHED", 409);
      return result;
    } catch (error) {
      if (
        error instanceof WorkspaceError &&
        this.active === target &&
        (error.status === 401 ||
          error.status === 503 ||
          error.code === "MEMBERSHIP_REQUIRED")
      ) {
        this.close();
      }
      throw error;
    }
  }

  async storage(objectId: string, options: RequestInit = {}) {
    const target = this.active;
    if (!target || !/^[\da-f-]{36}$/i.test(objectId))
      throw new WorkspaceError("INVALID_STORAGE_REQUEST", 400);
    if (target.provider === "neon") {
      const origin = neonOrigin(target.origin ?? "");
      const uploading = options.method === "POST";
      const size =
        options.body instanceof Uint8Array ? options.body.byteLength : -1;
      const url = uploading
        ? neonStagingUrl(
            (
              await this.api<{ url: string }>({
                action: "evidence.upload",
                objectId,
                size,
              })
            ).url,
            origin,
            objectId,
          )
        : `${origin}/evidence/${objectId}`;
      if (this.active !== target)
        throw new WorkspaceError("WORKSPACE_SWITCHED", 409);
      const response = await fetch(url, {
        method: uploading ? "PUT" : "GET",
        body: uploading ? options.body : undefined,
        headers: uploading
          ? { "content-length": String(size) }
          : {
              authorization: `Bearer ${target.credentials.access_token}`,
            },
        redirect: "error",
        signal: AbortSignal.timeout(90_000),
      }).catch(() => {
        throw new WorkspaceError("WORKSPACE_UNREACHABLE", 503);
      });
      if (this.active !== target || !response.ok)
        throw new WorkspaceError("EVIDENCE_TRANSFER_FAILED", response.status);
      return response;
    }
    const response = await fetch(
      `${workspaceOrigin(target.project)}/storage/v1/object/${options.method === "POST" ? "" : "authenticated/"}opendram-evidence/${objectId}`,
      {
        ...options,
        headers: {
          "cache-control": "no-cache, no-store",
          ...options.headers,
          apikey: target.publishableKey,
          authorization: `Bearer ${target.credentials.access_token}`,
        },
        redirect: "error",
        signal: AbortSignal.timeout(90_000),
      },
    ).catch(() => {
      throw new WorkspaceError("WORKSPACE_UNREACHABLE", 503);
    });
    if (this.active !== target || !response.ok)
      throw new WorkspaceError("EVIDENCE_TRANSFER_FAILED", response.status);
    return response;
  }

  async memberAction(action: Record<string, unknown>) {
    const target = this.active;
    if (!target || !this.profile)
      throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    const { project, publishableKey, provider, origin } = target;
    const workspaceId = this.profile.id;
    const link = await this.api<
      | (Pick<WorkspaceInvite, "id" | "token" | "type"> & { claim?: string })
      | null
    >(action);
    if (this.active !== target)
      throw new WorkspaceError("WORKSPACE_SWITCHED", 409);
    this.profile = await this.api<WorkspaceProfile>({ action: "profile" });
    return link && (action.action === "invite" || action.action === "recovery")
      ? joinLink({
          ...link,
          claim: link.claim ?? "",
          project,
          publishableKey,
          provider,
          origin,
          workspaceId,
        })
      : null;
  }

  async invoke(op: OpName, payload: unknown) {
    const target = this.active;
    if (!target) throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    const mutates = MUTATING_OPS.has(op);
    const request = {
      action: "ledger",
      op,
      payload,
      revision: this.revision,
      requestId: mutates ? randomUUID() : undefined,
    };
    const { revision, result } = await this.api<{
      revision: string;
      result: { ok: boolean };
    }>(request, mutates);
    if (
      this.active === target &&
      (this.revision === undefined || BigInt(revision) > BigInt(this.revision))
    )
      this.revision = revision;
    if (mutates && result.ok) this.changed(op);
    return result;
  }

  async signOut() {
    const target = this.active;
    this.close();
    if (!target) return;
    this.sessions().delete(connectionKey(target));
    saveWorkspaces(this.sessions());
    if (target.provider === "neon") {
      await this.request(target, target.credentials.access_token, {
        action: "auth.signOut",
      }).catch(() => {});
      return;
    }
    await this.auth(target, "logout?scope=local", {
      method: "POST",
      headers: { authorization: `Bearer ${target.credentials.access_token}` },
    }).catch(() => {});
  }
}
