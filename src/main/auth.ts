import { isDesktopProtocol } from "../shared/branding.ts";
import { BrowserWindow, app, session, shell } from "electron";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { ApiError, NetworkError, api, type TokenResponse } from "./api.ts";
import { config } from "./config.ts";
import { isLoopbackUrl } from "./guards.ts";
import { registration, settings } from "./store.ts";
import { hostCopy } from "../shared/host-copy.ts";
import {
  clearSession,
  loadSession,
  saveSession,
  type StoredSession,
} from "./tokens.ts";
import type { AuthStatus, Entitlements } from "../shared/host-ops.ts";

/**
 * Auth lives here, in main. The renderer only ever sees `AuthStatus`.
 *
 * States:
 *  signedOut     no session on disk
 *  signingIn     auth window open
 *  signedIn      access token valid (or refreshed)
 *  offlineGrace  refresh failed for network reasons → vault stays open
 *  expired       refresh rejected (401) or refresh token past 30d → vault stays open,
 *                hosted-flagged actions disabled, badge says "Sign in again"
 */
export class AuthManager extends EventEmitter {
  private initialized = false;
  private session: StoredSession | null = null;
  private state: AuthStatus["state"] = "signedOut";
  private lastError: string | null = null;
  private entitlements: Entitlements | null = null;
  private portalUrls: {
    upgrade: string;
    adjustPlan: string;
    invite: string;
  } | null = null;
  private refreshTimer: NodeJS.Timeout | null = null;
  private authWindow: BrowserWindow | null = null;
  private pendingState: string | null = null;
  private pendingResolve: ((s: AuthStatus) => void) | null = null;

  /** Cookies and storage of the hosted sign-in page (the Clerk session). */
  static readonly AUTH_PARTITION = "persist:auth";

  get devMode(): boolean {
    if (app.isPackaged) return false;
    if (config.devAuth === "true") return true;
    if (config.devAuth === "false") return false;
    // "auto": a hosted API rejects dev tokens, so use the real sign-in there.
    return !config.clerkPublishableKey && isLoopbackUrl(config.apiUrl);
  }

  status(): AuthStatus {
    return {
      initialized: this.initialized,
      hasRegisteredAccount: registration().get().hasRegisteredAccount,
      state: this.state,
      email: this.session?.user.email ?? null,
      userId: this.session?.user.id ?? null,
      tenantId: this.session?.tenant.id ?? null,
      displayName: this.session?.tenant.displayName ?? null,
      plan: this.entitlements?.plan ?? "free",
      entitlements: this.entitlements,
      accessExpiresAt: this.session?.accessExpiresAt ?? null,
      lastError: this.lastError,
      devMode: this.devMode,
    };
  }

  accessToken(): string | null {
    if (!this.session) return null;
    if (this.state === "expired") return null;
    return this.session.accessToken;
  }

  cachedPortalUrls() {
    return this.portalUrls;
  }

  /** On launch: load the stored session and try one silent refresh. */
  async start(): Promise<AuthStatus> {
    this.session = loadSession();
    if (!this.session) {
      this.initialized = true;
      this.setState("signedOut");
      return this.status();
    }
    this.setState("signedIn", { silent: true });
    await this.refresh();
    this.scheduleRefresh();
    this.initialized = true;
    this.emit("changed", this.status());
    return this.status();
  }

  private setState(
    state: AuthStatus["state"],
    opts: { silent?: boolean } = {},
  ) {
    this.state = state;
    if (!opts.silent) this.emit("changed", this.status());
  }

  private scheduleRefresh() {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(
      () => void this.refresh(),
      config.refreshIntervalMs,
    );
    this.refreshTimer.unref();
  }

  /**
   * Silent refresh. Network failure → offlineGrace (keep working). 401 or an
   * expired refresh token → expired (keep working, hosted features off).
   */
  async refresh(): Promise<AuthStatus> {
    if (!this.session) return this.status();
    if (Date.now() > this.session.refreshExpiresAt) {
      this.lastError = "REFRESH_EXPIRED";
      this.setState("expired");
      return this.status();
    }
    try {
      if (this.session.devMode) {
        // Dev tokens have no refresh path; mint a fresh one if the API is up.
        const fresh = await api.devToken({
          actorId: this.session.user.id,
          tenantId: this.session.tenant.id,
          role: "admin",
        });
        this.session = {
          ...this.session,
          accessToken: fresh.access_token,
          accessExpiresAt: Date.now() + config.accessTtlMs,
          refreshExpiresAt: Date.now() + config.refreshTtlMs,
        };
        saveSession(this.session);
      } else {
        const tokens = await api.refresh(this.session.refreshToken);
        this.session = this.fromTokens(tokens, false);
        saveSession(this.session);
      }
      this.lastError = null;
      this.setState("signedIn", { silent: true });
      await this.loadEntitlements();
      this.emit("changed", this.status());
    } catch (err) {
      if (err instanceof ApiError && err.isAuth) {
        this.lastError = err.message;
        this.setState("expired");
      } else if (
        err instanceof NetworkError ||
        (err instanceof ApiError && err.status >= 500)
      ) {
        this.lastError = err.message;
        this.setState("offlineGrace");
      } else {
        this.lastError = err instanceof Error ? err.message : String(err);
        this.setState("offlineGrace");
      }
    }
    return this.status();
  }

  private async loadEntitlements(): Promise<void> {
    const token = this.accessToken();
    if (!token) return;
    try {
      const me = await api.meDesktop(token);
      this.entitlements = me.entitlements;
      this.portalUrls = me.portalUrls;
      if (this.session) {
        this.session = { ...this.session, user: me.user, tenant: me.tenant };
        saveSession(this.session);
      }
    } catch (err) {
      // Entitlements are advisory; never block the ledger on them.
      if (this.devMode && err instanceof ApiError && err.status === 404) {
        this.entitlements = {
          plan: "free",
          status: "active",
          currentPeriodEnd: null,
          credits: { kyc: 0, aml: 0, kyt: 0 },
          features: { hostedSync: false, vendorKyc: false, extraSeats: false },
        };
      }
    }
  }

  private fromTokens(t: TokenResponse, devMode: boolean): StoredSession {
    return {
      accessToken: t.access_token,
      refreshToken: t.refresh_token,
      accessExpiresAt:
        Date.parse(t.expires_at) || Date.now() + config.accessTtlMs,
      refreshExpiresAt: Date.now() + config.refreshTtlMs,
      user: t.user,
      tenant: t.tenant,
      devMode,
    };
  }

  // ---- interactive sign-in ---------------------------------------------------

  /**
   * Opens the hosted Clerk page in an auth window. The page completes the
   * standard flows (password, OAuth, magic link, reset, verification) and
   * finally navigates to opendram://auth/callback?token=<clerk jwt>&state=…
   * which we intercept here, exchange, and store.
   */
  async signIn(mode: "signIn" | "signUp" = "signIn"): Promise<AuthStatus> {
    if (this.devMode) return this.devSignIn();
    if (!config.remoteReady) {
      this.lastError = "NOT_CONFIGURED";
      this.emit("changed", this.status());
      return this.status();
    }
    if (this.authWindow) {
      this.authWindow.focus();
      return this.status();
    }
    this.pendingState = randomBytes(16).toString("hex");
    this.setState("signingIn");
    const url = new URL("/desktop/sign-in", config.webOrigin);
    url.searchParams.set("mode", mode);
    url.searchParams.set("state", this.pendingState);
    url.searchParams.set(
      "redirect",
      `${config.protocolScheme}://auth/callback`,
    );

    const win = new BrowserWindow({
      width: 480,
      height: 720,
      title: hostCopy(
        settings().get().locale,
        mode === "signUp" ? "auth.signUpTitle" : "auth.signInTitle",
      ),
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        partition: AuthManager.AUTH_PARTITION,
      },
    });
    this.authWindow = win;
    const intercept = (event: { preventDefault(): void }, target: string) => {
      if (isDesktopProtocol(target)) {
        event.preventDefault();
        void this.handleCallback(target);
      }
    };
    win.webContents.on("will-navigate", intercept);
    win.webContents.on("will-redirect", intercept);
    win.webContents.setWindowOpenHandler(({ url: popup }) => {
      // OAuth providers may open popups; keep them in-window.
      void win.loadURL(popup);
      return { action: "deny" };
    });
    win.on("closed", () => {
      this.authWindow = null;
      if (this.state === "signingIn") {
        this.setState(this.session ? "signedIn" : "signedOut");
        this.pendingResolve?.(this.status());
        this.pendingResolve = null;
      }
    });
    void win.loadURL(url.toString());

    return new Promise<AuthStatus>((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  /** Called for opendram://auth/callback from the auth window or the OS. */
  async handleCallback(rawUrl: string): Promise<void> {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return;
    }
    if (
      !isDesktopProtocol(rawUrl) ||
      url.host !== "auth" ||
      url.pathname !== "/callback"
    )
      return;
    const token = url.searchParams.get("token");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");
    if (error) {
      this.lastError = error;
      this.finishSignIn(this.session ? "signedIn" : "signedOut");
      return;
    }
    if (!token || !state || state !== this.pendingState) {
      this.lastError = "STATE_MISMATCH";
      this.finishSignIn(this.session ? "signedIn" : "signedOut");
      return;
    }
    try {
      const tokens = await api.exchange(token);
      this.session = this.fromTokens(tokens, false);
      saveSession(this.session);
      this.lastError = null;
      await this.loadEntitlements();
      this.scheduleRefresh();
      this.finishSignIn("signedIn");
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.finishSignIn(this.session ? "signedIn" : "signedOut");
    }
  }

  private finishSignIn(state: AuthStatus["state"]) {
    this.pendingState = null;
    const win = this.authWindow;
    this.authWindow = null;
    if (win && !win.isDestroyed()) win.close();
    this.setState(state);
    this.pendingResolve?.(this.status());
    this.pendingResolve = null;
  }

  /** Development fallback: no IdP configured → dev token against apollo-be. */
  private async devSignIn(): Promise<AuthStatus> {
    const actorId =
      process.env.CASP_DEV_ACTOR ?? "11111111-1111-1111-1111-111111111111";
    const tenantId =
      process.env.CASP_DEV_TENANT ?? "22222222-2222-2222-2222-222222222222";
    try {
      const fresh = await api.devToken({ actorId, tenantId, role: "admin" });
      this.session = {
        accessToken: fresh.access_token,
        refreshToken: "dev",
        accessExpiresAt: Date.now() + config.accessTtlMs,
        refreshExpiresAt: Date.now() + config.refreshTtlMs,
        user: { id: actorId, email: "dev@localhost" },
        tenant: { id: tenantId, displayName: "Dev tenant" },
        devMode: true,
      };
      saveSession(this.session);
      this.lastError = null;
      this.setState("signedIn", { silent: true });
      await this.loadEntitlements();
      this.scheduleRefresh();
      this.emit("changed", this.status());
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.setState("signedOut");
    }
    return this.status();
  }

  async signOut(): Promise<AuthStatus> {
    const s = this.session;
    this.session = null;
    this.entitlements = null;
    this.portalUrls = null;
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    clearSession();
    // Without this the next "Sign in" silently reuses the previous person's
    // Clerk session from the auth window.
    try {
      await session
        .fromPartition(AuthManager.AUTH_PARTITION)
        .clearStorageData();
    } catch {
      /* best effort */
    }
    if (s && !s.devMode) {
      try {
        await api.revoke(s.refreshToken);
      } catch {
        /* best effort */
      }
    }
    this.setState("signedOut");
    return this.status();
  }

  /** Opens the hosted page in the system browser as a fallback (e.g. auth window blocked). */
  openInBrowser(mode: "signIn" | "signUp"): void {
    if (!config.remoteReady) return;
    const url = new URL("/desktop/sign-in", config.webOrigin);
    url.searchParams.set("mode", mode);
    void shell.openExternal(url.toString());
  }
}
