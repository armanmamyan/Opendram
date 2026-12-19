import { randomUUID } from "node:crypto";
import { MUTATING_OPS, type OpName } from "@apollo/engine/protocol";
import {
  connectionKey,
  joinLink,
  neonOrigin,
  neonStagingUrl,
  parseWorkspaceInvite,
  readResetCode,
  readResetLink,
  resetRedirect,
  validPublicKey,
  workspaceApi,
  workspaceOrigin,
  type ResetLink,
  type SavedWorkspaceInfo,
  type WorkspaceConnection,
  type WorkspaceInvite,
  type WorkspaceProfile,
  type WorkspaceSessionInfo,
} from "../../shared/workspace.ts";
import { jsonRequest, post, WorkspaceError } from "./http.ts";
import {
  isSignedIn,
  loadWorkspaces,
  saveWorkspaces,
  type Credentials,
  type SavedWorkspace,
  type SignedInWorkspace,
} from "./session.ts";

export class WorkspaceManager {
  private entries: Map<string, SavedWorkspace> | null = null;
  private active: SignedInWorkspace | null = null;
  private profile: WorkspaceProfile | null = null;
  private offline = false;
  private accepting: {
    link: string;
    credentials: Credentials;
    passwordSaved: boolean;
  } | null = null;
  /** The account this device asked a reset email for: a link or code must match it. */
  private resetting: (WorkspaceConnection & { email: string }) | null = null;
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

  list(): SavedWorkspaceInfo[] {
    return [...this.sessions().values()].map((target) => ({
      project: target.project,
      name: target.name,
      email: target.email ?? "",
      publishableKey: target.publishableKey,
      provider: target.provider,
      origin: target.origin,
      signedIn: isSignedIn(target),
    }));
  }

  status(): WorkspaceSessionInfo | null {
    return this.active && this.profile
      ? {
          project: this.active.project,
          provider: this.active.provider,
          origin: this.active.origin,
          publishableKey: this.active.publishableKey,
          profile: this.profile,
          offline: this.offline,
        }
      : null;
  }

  get selected() {
    return this.active !== null;
  }

  /** `quiet` skips the UI refresh, for main-process work the window never shows. */
  close(quiet = false) {
    this.resetting = null;
    this.accepting = null;
    clearInterval(this.poll);
    this.poll = undefined;
    this.active = null;
    this.profile = null;
    this.offline = false;
    this.refreshing = null;
    if (!quiet) this.changed("vault.close");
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

  private updateProfile(current: WorkspaceProfile) {
    const previous = this.profile;
    if (
      !previous ||
      previous.id !== current.id ||
      BigInt(current.revision) < BigInt(previous.revision)
    )
      return;
    const roleChanged = previous.role !== current.role;
    const refresh =
      this.offline ||
      previous.revision !== current.revision ||
      previous.seatLimit !== current.seatLimit ||
      previous.name !== current.name;
    this.profile = current;
    this.offline = false;
    if (roleChanged || refresh)
      this.changed(roleChanged ? "workspace.permissions" : "workspace.refresh");
  }

  private async syncProfile() {
    const target = this.active;
    const profile = await this.api<WorkspaceProfile>({ action: "profile" });
    if (target === this.active) this.updateProfile(profile);
  }

  private async activate(
    target: SignedInWorkspace,
    profile: WorkspaceProfile,
    quiet = false,
  ) {
    const key = connectionKey(target);
    target.name = profile.name;
    target.email = profile.email;
    target.project ||= this.sessions().get(key)?.project ?? "";
    this.sessions().set(key, target);
    saveWorkspaces(this.sessions());
    this.active = target;
    this.profile = profile;
    this.offline = false;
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
          this.updateProfile(current);
        })
        .catch(() => {});
    }, 15_000);
    this.poll.unref();
    if (!quiet) this.changed("vault.open");
    return this.status()!;
  }

  private async tokens(
    target: WorkspaceConnection,
    endpoint: string,
    request: RequestInit,
  ): Promise<Credentials & { user?: { email?: string } }> {
    const response = await this.auth<
      Credentials & { expires_in?: number; user?: { email?: string } }
    >(target, endpoint, request);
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

  async requestReset(input: WorkspaceConnection & { email: string }) {
    const { project, publishableKey, provider } = input;
    const email = input.email.trim().toLowerCase();
    if (provider === "neon") throw new WorkspaceError("INVALID_REQUEST", 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new WorkspaceError("INVALID_EMAIL", 400);
    const target = { project, publishableKey };
    try {
      // Supabase answers the same way when the address has no account.
      await this.auth(
        target,
        `recover?redirect_to=${encodeURIComponent(resetRedirect)}`,
        post({ email }),
      );
    } catch (error) {
      if (error instanceof WorkspaceError) {
        if (error.status === 429)
          throw new WorkspaceError("RESET_EMAIL_LIMIT", 429);
        // The built-in mailer only reaches the Supabase project's own team.
        if (error.code === "WORKSPACE_AUTH_FAILED")
          throw new WorkspaceError("RESET_EMAIL_UNAVAILABLE", error.status);
      }
      throw error;
    }
    // A session redeemed for an earlier request no longer applies.
    if (
      this.accepting &&
      (readResetLink(this.accepting.link) || readResetCode(this.accepting.link))
    )
      this.accepting = null;
    this.resetting = { ...target, email };
  }

  /** Checks an emailed code now, so a typo shows before the password form. */
  async verifyReset(raw: string) {
    const request = this.resetting;
    const code = typeof raw === "string" ? readResetCode(raw) : null;
    if (!request || !code) throw new WorkspaceError("RESET_CODE_INVALID", 400);
    const credentials = await this.redeemCode(request, code);
    if (this.resetting !== request)
      throw new WorkspaceError("RESET_CODE_INVALID", 400);
    this.accepting = { link: code, credentials, passwordSaved: false };
  }

  /** Turn an emailed code into a session for the account that asked for it. */
  private async redeemCode(
    request: WorkspaceConnection & { email: string },
    code: string,
  ): Promise<Credentials> {
    let credentials;
    try {
      credentials = await this.tokens(
        request,
        "verify",
        post({ type: "recovery", email: request.email, token: code }),
      );
    } catch (error) {
      if (
        error instanceof WorkspaceError &&
        error.status < 500 &&
        error.status !== 429
      )
        throw new WorkspaceError("RESET_CODE_INVALID", error.status);
      throw error;
    }
    if (credentials.user?.email?.toLowerCase() !== request.email)
      throw new WorkspaceError("RESET_CODE_INVALID", 403);
    return credentials;
  }

  /** Turn a reset link into a session for the account that asked for it. */
  private async redeemReset(
    request: WorkspaceConnection & { email: string },
    link: ResetLink,
  ): Promise<Credentials> {
    try {
      if (link.kind === "rejected")
        throw new WorkspaceError("RESET_LINK_INVALID", 400);
      const credentials =
        link.kind === "token"
          ? await this.tokens(
              request,
              "verify",
              post({ token_hash: link.token, type: "recovery" }),
            )
          : // Renews the session, so one left in the browser stops working.
            await this.tokens(
              request,
              "token?grant_type=refresh_token",
              post({ refresh_token: link.refreshToken }),
            );
      // Any page can open an app link. Refuse a session for someone else.
      const user = await this.auth<{ email?: string }>(request, "user", {
        headers: { authorization: `Bearer ${credentials.access_token}` },
      });
      if (user?.email?.toLowerCase() !== request.email)
        throw new WorkspaceError("RESET_LINK_INVALID", 403);
      return credentials;
    } catch (error) {
      if (
        error instanceof WorkspaceError &&
        error.status < 500 &&
        error.status !== 429
      )
        throw new WorkspaceError("RESET_LINK_INVALID", error.status);
      throw error;
    }
  }

  private checkPassword(raw: string, password: string | null, neon = false) {
    if (password === null) {
      if (neon || this.accepting?.link !== raw || !this.accepting.passwordSaved)
        throw new WorkspaceError("INVITE_INVALID", 400);
    } else if (
      typeof password !== "string" ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72
    ) {
      throw new WorkspaceError("INVALID_PASSWORD", 400);
    }
  }

  /** Set a password from an invitation, a recovery link, or a reset email's link or code. */
  async accept(raw: string, password: string | null) {
    const reset = readResetLink(raw);
    const code = reset ? null : readResetCode(raw);
    if (reset || code) {
      const request = this.resetting;
      if (!request)
        throw new WorkspaceError(
          reset ? "RESET_LINK_INVALID" : "RESET_CODE_INVALID",
          400,
        );
      // A verified code is kept under its digits alone.
      const key = code ?? raw;
      this.checkPassword(key, password);
      return this.savePassword(
        key,
        password,
        { project: request.project, publishableKey: request.publishableKey },
        () =>
          reset
            ? this.redeemReset(request, reset)
            : this.redeemCode(request, code!),
        { action: "profile" },
      );
    }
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
    this.checkPassword(raw, password, provider === "neon");
    if (provider === "neon")
      return this.neonSignIn(
        { project, publishableKey, provider, origin },
        { action: "auth.accept", workspaceId, id, token, type, password },
      );

    const target = { project, publishableKey };
    return this.savePassword(
      raw,
      password,
      target,
      () => this.tokens(target, "verify", post({ token_hash: token, type })),
      type === "recovery"
        ? { action: "profile" }
        : { action: "claim", id, claim },
    );
  }

  private async savePassword(
    link: string,
    password: string | null,
    target: WorkspaceConnection,
    redeem: () => Promise<Credentials>,
    open:
      { action: "profile" } | { action: "claim"; id: string; claim: string },
  ) {
    let pending = this.accepting?.link === link ? this.accepting : null;
    if (!pending) {
      pending = { link, credentials: await redeem(), passwordSaved: false };
      this.accepting = pending;
    }
    if (pending.credentials.expires_at * 1000 < Date.now() + 30_000) {
      pending.credentials = await this.tokens(
        target,
        "token?grant_type=refresh_token",
        post({ refresh_token: pending.credentials.refresh_token }),
      );
    }
    const { credentials } = pending;
    if (password !== null) {
      const update = post({ password });
      await this.auth(target, "user", {
        ...update,
        method: "PUT",
        headers: {
          ...update.headers,
          authorization: `Bearer ${credentials.access_token}`,
        },
      });
      pending.passwordSaved = true;
    }

    // Verification consumes the link. Reuse the same session for the idempotent
    // claim so a retry never resets the password or redeems the link twice.
    let profile: WorkspaceProfile;
    try {
      profile = await this.request<WorkspaceProfile>(
        target,
        credentials.access_token,
        open,
      );
      if (!profile?.id)
        throw new WorkspaceError("WORKSPACE_REQUEST_FAILED", 502);
    } catch (error) {
      if (!(error instanceof WorkspaceError)) throw error;
      const { code, status } = error;
      if (code === "INVITE_INVALID" || code === "MEMBERSHIP_REQUIRED")
        throw error;
      let issue = "ACTIVATION_FAILED";
      if (
        code === "WORKSPACE_UNREACHABLE" ||
        code === "WORKSPACE_SETUP_REQUIRED" ||
        code === "WORKSPACE_CHAIN_BROKEN" ||
        code === "WORKSPACE_INITIALIZATION_FAILED"
      )
        issue = code;
      else if (status === 401 || status === 403) issue = "ACTIVATION_DENIED";
      else if (
        status === 404 ||
        code === "BOOT_ERROR" ||
        code === "PACK_NOT_FOUND"
      )
        issue = "ACTIVATION_FUNCTION";
      else if (status === 429) issue = "WORKSPACE_AUTH_RATE_LIMIT";
      return { passwordSaved: true as const, issue, status };
    }
    this.accepting = null;
    this.resetting = null;
    return this.activate(
      { ...target, credentials, name: profile.name },
      profile,
    );
  }

  private async refresh(target: SignedInWorkspace) {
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

  async reopen(connection: WorkspaceConnection, quiet = false) {
    const target = this.sessions().get(connectionKey(connection));
    if (!isSignedIn(target)) throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    if (this.active === target) {
      await this.syncProfile();
      if (!quiet) this.changed("vault.open");
      return this.status()!;
    }
    let profile: WorkspaceProfile;
    try {
      if (target.credentials.expires_at * 1000 < Date.now() + 30_000)
        await this.refresh(target);
      profile = await this.request<WorkspaceProfile>(
        target,
        target.credentials.access_token,
        { action: "profile" },
      );
    } catch (error) {
      // A rejected session needs the password again. Anything else (offline, a
      // paused project, a rate limit) keeps its own code, so it can be retried.
      if (
        error instanceof WorkspaceError &&
        (error.status === 401 ||
          (error.code === "WORKSPACE_AUTH_FAILED" && error.status < 500) ||
          error.code === "SIGN_IN_REQUIRED")
      )
        throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
      throw error;
    }
    return this.activate(target, profile, quiet);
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
        (error.status === 401 || error.code === "MEMBERSHIP_REQUIRED")
      ) {
        this.close();
      } else if (error instanceof WorkspaceError && this.active === target) {
        if (error.status === 503 && !this.offline) {
          this.offline = true;
          this.changed("workspace.offline");
        } else if (error.code === "WORKSPACE_CHANGED") {
          // Fetch the new state without replaying a stale write.
          this.changed("workspace.refresh");
        }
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
    // Never lose a one-time link because a follow-up profile read failed.
    if (
      action.action === "seatLimit" ||
      action.action === "setRole" ||
      action.action === "removeMember"
    )
      await this.syncProfile().catch(() => {});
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
      revision: this.profile?.revision,
      requestId: mutates ? randomUUID() : undefined,
    };
    const { revision, result } = await this.api<{
      revision: string;
      result: { ok: boolean };
    }>(request, mutates);
    if (this.active !== target || !this.profile)
      throw new WorkspaceError("WORKSPACE_SWITCHED", 409);
    const newer = BigInt(revision) > BigInt(this.profile.revision);
    if (newer) this.profile = { ...this.profile, revision };
    if (mutates && result.ok) this.changed(op);
    else if (newer) this.changed("workspace.refresh");
    return result;
  }

  /** End the session here. The workspace itself stays remembered. */
  async signOut() {
    const target = this.active;
    this.close();
    if (!target) return;
    this.sessions().set(connectionKey(target), {
      ...target,
      credentials: null,
    });
    saveWorkspaces(this.sessions());
    await this.revoke(target);
  }

  /** Remove every trace of the workspace from this device. */
  async forget(connection: WorkspaceConnection) {
    const key = connectionKey(connection);
    const target = this.sessions().get(key);
    if (!target) return;
    if (this.active === target) this.close();
    this.sessions().delete(key);
    saveWorkspaces(this.sessions());
    if (isSignedIn(target)) await this.revoke(target);
  }

  private async revoke(target: SignedInWorkspace) {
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
