import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  aiDriver,
  type AiProvider,
  type AiProviderConfig,
  type AiProviderStatus,
  type AiSignIn,
  ownHome,
} from "../../shared/ai.ts";
import { prepareShadowHome } from "./drivers/codex.ts";
import { drivers as builtIn } from "./drivers/index.ts";
import type { Driver, DriverContext, SignInFlow } from "./drivers/types.ts";
import { AiError } from "./errors.ts";
import { expandHome, findBinary, splitArgs, toolEnv } from "./launch.ts";
import type { ProviderStore } from "./store.ts";

const UNCHECKED: AiProviderStatus = {
  state: "unchecked",
  version: null,
  account: null,
  models: [],
  detail: null,
  checkedAt: null,
};

export interface ProviderDeps {
  store: ProviderStore;
  /** Private folder for probes and sign-ins. */
  scratch: string;
  appVersion: string;
  /** Opens a page in the user's browser. */
  openUrl: (url: string) => Promise<void>;
  /** Asks the user, outside the page, before a different program may run. */
  confirmRun: (config: AiProviderConfig) => Promise<boolean>;
  onChanged: (providers: AiProvider[]) => void;
  /** Running chats must drop a provider whose settings changed. */
  onStale: (id: string) => void;
  drivers?: Record<string, Driver>;
}

interface ActiveSignIn {
  flow: SignInFlow;
  view: AiSignIn;
}

/** What decides which program runs and which settings it loads. */
const runKey = (c: AiProviderConfig) =>
  JSON.stringify([c.binaryPath, c.launchArgs, c.homePath, c.shadowHomePath]);
const accountKey = (c: AiProviderConfig) =>
  JSON.stringify([runKey(c), c.enabled, c.env]);

/** Keeps provider settings, checks the tools and runs their sign-ins. */
export class ProviderManager {
  private readonly deps: ProviderDeps;
  private readonly drivers: Record<string, Driver>;
  private readonly status = new Map<string, AiProviderStatus>();
  private readonly checks = new Map<string, Promise<void>>();
  /** Raised when settings change, so a slower old check is ignored. */
  private readonly generation = new Map<string, number>();
  private readonly signIns = new Map<string, ActiveSignIn>();

  constructor(deps: ProviderDeps) {
    this.deps = deps;
    this.drivers = deps.drivers ?? builtIn;
    mkdirSync(deps.scratch, { recursive: true, mode: 0o700 });
  }

  /** Current view; tools not looked at yet are checked in the background. */
  list(): AiProvider[] {
    for (const p of this.deps.store.list())
      if (p.enabled && !this.status.has(p.id)) void this.check(p.id);
    return this.view();
  }

  private view(): AiProvider[] {
    return this.deps.store.list().map((p) => ({
      ...p,
      status: this.status.get(p.id) ?? UNCHECKED,
      signIn: this.signIns.get(p.id)?.view ?? null,
    }));
  }

  private changed(): void {
    this.deps.onChanged(this.view());
  }

  private require(id: string): AiProviderConfig {
    const config = this.deps.store.get(id);
    if (!config) throw new AiError("NO_PROVIDER");
    return config;
  }

  driver(config: AiProviderConfig): Driver {
    return this.drivers[config.driver]!;
  }

  /** Finds the program and fills in its environment. */
  async context(id: string): Promise<DriverContext> {
    const config = this.require(id);
    const info = aiDriver(config.driver);
    const env = await toolEnv(this.deps.store.env(id));
    const command = findBinary(config.binaryPath || info.binary, env["PATH"]);
    if (!command) throw new AiError("NOT_INSTALLED", info.binary);
    if (info.home && config.homePath)
      env[info.home.env] = expandHome(config.homePath);
    if (config.driver === "codex" && config.shadowHomePath) {
      const home = expandHome(
        config.homePath || env["CODEX_HOME"] || info.home!.placeholder,
      );
      const shadow = expandHome(config.shadowHomePath);
      if (!path.isAbsolute(shadow) || !path.isAbsolute(home))
        throw new AiError("PATH_NOT_ABSOLUTE");
      prepareShadowHome(shadow, home);
      env["CODEX_HOME"] = shadow;
    }
    return {
      config,
      target: { command, extraArgs: splitArgs(config.launchArgs), env },
      scratch: this.deps.scratch,
      appVersion: this.deps.appVersion,
    };
  }

  private bump(id: string): void {
    this.generation.set(id, (this.generation.get(id) ?? 0) + 1);
    this.checks.delete(id);
  }

  private check(id: string): Promise<void> {
    const running = this.checks.get(id);
    if (running) return running;
    const generation = this.generation.get(id) ?? 0;
    const current = () => (this.generation.get(id) ?? 0) === generation;
    this.status.set(id, {
      ...(this.status.get(id) ?? UNCHECKED),
      state: "checking",
    });
    const work = async () => {
      let next: AiProviderStatus;
      const at = new Date().toISOString();
      try {
        const ctx = await this.context(id);
        const found = await this.driver(ctx.config).probe(ctx);
        next = {
          state: found.signedIn ? "ready" : "signedOut",
          version: found.version,
          account: found.account,
          models: found.models,
          detail: null,
          checkedAt: at,
        };
      } catch (err) {
        const missing = err instanceof AiError && err.code === "NOT_INSTALLED";
        next = {
          ...UNCHECKED,
          state: missing ? "missing" : "error",
          detail: missing
            ? null
            : err instanceof AiError
              ? err.detail || err.code
              : err instanceof Error
                ? err.message
                : String(err),
          checkedAt: at,
        };
      }
      if (!current()) return;
      this.checks.delete(id);
      this.status.set(id, next);
      this.changed();
    };
    const promise = work();
    this.checks.set(id, promise);
    return promise;
  }

  async refresh(id?: string): Promise<AiProvider[]> {
    const ids = this.deps.store
      .list()
      .filter((p) => (id ? p.id === id : p.enabled))
      .map((p) => p.id);
    const checks = ids.map((one) => this.check(one));
    this.changed();
    await Promise.all(checks);
    return this.view();
  }

  async save(raw: AiProviderConfig, create: boolean): Promise<AiProvider[]> {
    const before = create ? null : this.require(raw.id);
    // The folder the app itself suggests needs no question.
    const own = ownHome(raw.driver, raw.id);
    const custom =
      raw.binaryPath ||
      raw.launchArgs ||
      ((raw.homePath || raw.shadowHomePath) &&
        (raw.homePath !== own.homePath ||
          raw.shadowHomePath !== own.shadowHomePath));
    if (custom && (!before || runKey(before) !== runKey(raw)))
      if (!(await this.deps.confirmRun(raw)))
        throw new AiError("NOT_CONFIRMED");
    const next = this.deps.store.save(raw, create);
    const secretsSent = raw.env.some((v) => v.secret && v.value !== null);
    if (!before || secretsSent || accountKey(before) !== accountKey(next)) {
      this.cancelSignIn(next.id);
      this.bump(next.id);
      this.status.delete(next.id);
      this.deps.onStale(next.id);
    }
    const view = this.list();
    this.deps.onChanged(view);
    return view;
  }

  remove(id: string): AiProvider[] {
    this.require(id);
    this.cancelSignIn(id);
    this.bump(id);
    this.status.delete(id);
    this.deps.onStale(id);
    this.deps.store.remove(id);
    this.changed();
    return this.view();
  }

  async startSignIn(id: string): Promise<AiProvider[]> {
    const ctx = await this.context(id);
    const driver = this.driver(ctx.config);
    if (!driver.signIn) throw new AiError("TERMINAL_SIGN_IN");
    this.cancelSignIn(id);
    const view: AiSignIn = { phase: "starting", url: null, needsCode: false };
    let openFailed: unknown = null;
    const flow = driver.signIn(ctx, {
      onUrl: (url, { needsCode, opened }) => {
        view.phase = "waiting";
        view.url = url;
        view.needsCode = needsCode;
        this.changed();
        if (!opened)
          this.deps.openUrl(url).catch((err: unknown) => (openFailed = err));
      },
    });
    const active: ActiveSignIn = { flow, view };
    this.signIns.set(id, active);
    const timer = setTimeout(() => flow.cancel(), 10 * 60_000);
    const settle = (error: AiError | null) => {
      clearTimeout(timer);
      if (this.signIns.get(id) !== active) return;
      this.signIns.delete(id);
      this.bump(id);
      if (error && error.code !== "SIGN_IN_CANCELLED") {
        this.status.set(id, {
          ...UNCHECKED,
          state: "signedOut",
          version: this.status.get(id)?.version ?? null,
          detail:
            error.detail || (openFailed ? String(openFailed) : error.code),
          checkedAt: new Date().toISOString(),
        });
        this.changed();
        return;
      }
      this.deps.onStale(id);
      void this.check(id);
      this.changed();
    };
    flow.done.then(
      () => settle(null),
      (err: unknown) =>
        settle(
          err instanceof AiError
            ? err
            : new AiError("SIGN_IN_FAILED", String(err)),
        ),
    );
    this.changed();
    return this.view();
  }

  submitCode(id: string, code: string): void {
    const active = this.signIns.get(id);
    const clean = typeof code === "string" ? code.trim() : "";
    // One line of visible characters: it is typed into the tool's prompt.
    if (!active || !/^[\x21-\x7e]{4,4096}$/.test(clean))
      throw new AiError("BAD_CODE");
    active.view.phase = "finishing";
    active.flow.submitCode(clean);
    this.changed();
  }

  cancelSignIn(id: string): AiProvider[] {
    const active = this.signIns.get(id);
    if (active) {
      this.signIns.delete(id);
      active.flow.cancel();
      this.changed();
    }
    return this.view();
  }

  async openSignIn(id: string): Promise<{ ok: boolean }> {
    const url = this.signIns.get(id)?.view.url;
    if (!url) return { ok: false };
    await this.deps.openUrl(url);
    return { ok: true };
  }

  async useApiKey(id: string, raw: string): Promise<AiProvider[]> {
    const key = typeof raw === "string" ? raw.trim() : "";
    if (!/^[\x21-\x7e]{8,4096}$/.test(key)) throw new AiError("BAD_API_KEY");
    const config = this.require(id);
    const driver = this.driver(config);
    this.cancelSignIn(id);
    if (driver.saveApiKey) await driver.saveApiKey(await this.context(id), key);
    else {
      const name = aiDriver(config.driver).apiKeyEnv;
      if (!name) throw new AiError("TERMINAL_SIGN_IN");
      this.deps.store.save(
        {
          ...config,
          env: [
            ...config.env.filter((v) => v.name !== name),
            { name, value: key, secret: true },
          ],
        },
        false,
      );
    }
    this.bump(id);
    this.deps.onStale(id);
    return this.refresh(id);
  }

  /** Signs the tool out and forgets a key saved here. */
  async signOut(id: string): Promise<AiProvider[]> {
    const config = this.require(id);
    this.cancelSignIn(id);
    const name = aiDriver(config.driver).apiKeyEnv;
    const hasKey = config.env.some((v) => v.name === name);
    this.deps.onStale(id);
    if (hasKey)
      this.deps.store.save(
        { ...config, env: config.env.filter((v) => v.name !== name) },
        false,
      );
    else {
      const driver = this.driver(config);
      if (!driver.signOut) throw new AiError("TERMINAL_SIGN_IN");
      await driver.signOut(await this.context(id));
    }
    this.bump(id);
    return this.refresh(id);
  }

  close(): void {
    for (const id of [...this.signIns.keys()]) this.cancelSignIn(id);
  }
}
