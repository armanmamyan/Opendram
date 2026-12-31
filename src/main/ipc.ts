import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { installMenu } from "./menu.ts";
import { hostCopy } from "../shared/host-copy.ts";
import { validateShortcuts } from "../shared/shortcuts.ts";
import {
  BrowserWindow,
  app,
  dialog,
  ipcMain,
  nativeTheme,
  shell,
  type IpcMainInvokeEvent,
} from "electron";
import {
  INTERNAL_OPS,
  ROLE_STAMPED_OPS,
  isKnownOp,
  type EngineFailure,
  type OpName,
  type OpPayload,
} from "@apollo/engine/protocol";
import type { DeskRole } from "@apollo/engine/schema";
import * as sumsub from "./sumsub.ts";
import { config } from "./config.ts";
import type { AuthManager } from "./auth.ts";
import type { EngineHost } from "./engine-host.ts";
import { recents, settings } from "./store.ts";
import type { Updater } from "./updater.ts";
import type { Telemetry } from "./telemetry.ts";
import type { FunnelStep } from "../shared/telemetry.ts";
import type { VaultStat } from "@apollo/engine";
import { api } from "./api.ts";
import { AiError } from "./ai/errors.ts";
import { handleAiOp, isAiOp, type AiHost } from "./ai/ops.ts";
import type { WorkspaceAi } from "./workspace/ai.ts";
import { reportOps, type WorkspaceArtifacts } from "./workspace/artifacts.ts";
import type { WorkspaceManager } from "./workspace/manager.ts";
import { WorkspaceError } from "./workspace/http.ts";
import { backupVault, importVault } from "./workspace/transfer.ts";
import { deleteVault } from "./vault-delete.ts";
import {
  sameConnection,
  validSetupDraft,
  type WorkspaceConnection,
  type WorkspaceRoster,
  type WorkspaceSetupInput,
} from "../shared/workspace.ts";
import { isInside, isLaunchable } from "./guards.ts";
import { isAppContentsUrl } from "./window.ts";
import {
  hostFailure,
  isHostOp,
  type HostEvent,
  type HostOpName,
  type HostOps,
  type HostSettings,
} from "../shared/host-ops.ts";

export interface IpcDeps {
  engine: EngineHost;
  auth: AuthManager;
  workspace: WorkspaceManager;
  workspaceArtifacts: WorkspaceArtifacts;
  workspaceAi: WorkspaceAi;
  ai: AiHost;
  updater: Updater;
  telemetry: Telemetry;
  mainWindow: () => BrowserWindow | null;
}

/**
 * An owner setup that reached its activation link is kept (encrypted) until
 * the workspace opens, so a closed window or crash resumes at the password step.
 */
async function keepActivation(
  input: WorkspaceSetupInput & { mode: "create" | "upgrade" | "recover" },
  link: string | null,
): Promise<string | null> {
  if (link && input.mode === "create") {
    const { saveSetupDraft } = await import("./workspace/setup-draft.ts");
    saveSetupDraft({
      provider: input.provider,
      origin: input.origin,
      project: input.project,
      publishableKey: input.publishableKey,
      name: input.name,
      email: input.email,
      seatLimit: input.seatLimit,
      link,
      savedAt: Date.now(),
    });
  }
  return link;
}

/** Opening the drafted workspace (by link or sign-in) finishes its setup. */
async function finishDraft(opened: WorkspaceConnection): Promise<void> {
  const { loadSetupDraft, saveSetupDraft } =
    await import("./workspace/setup-draft.ts");
  try {
    const draft = loadSetupDraft();
    if (draft && sameConnection(draft, opened)) saveSetupDraft(null);
  } catch {
    // Never fail an open over draft cleanup; a stale draft is harmless.
  }
}

/**
 * One IPC door: `casp:invoke(op, payload)`. Host ops are answered here; every
 * other op is forwarded to the engine process. The sender must be our window.
 */
export function registerIpc(deps: IpcDeps): void {
  ipcMain.handle(
    "casp:invoke",
    async (event, op: unknown, payload: unknown) => {
      if (!isTrustedSender(event, deps.mainWindow()))
        return hostFailure("INTERNAL", "untrusted sender");
      if (typeof op !== "string") return hostFailure("UNKNOWN_OP");
      const started = performance.now();
      const shared = deps.workspace?.selected || op.startsWith("workspace.");
      const result = await dispatch(op, payload, deps);
      if (!shared && (isHostOp(op) || isKnownOp(op))) {
        const code = failureCode(result);
        deps.telemetry.recordOp(op, performance.now() - started, code);
        const step = MILESTONES[op];
        if (step && !code) deps.telemetry.milestone(step);
      }
      return result;
    },
  );
}

/** First successful use of each core workflow, reported once per install. */
const MILESTONES: Partial<Record<string, FunnelStep>> = {
  "vault.create": "vault_created",
  "subject.upsert": "first_user",
  "wallet.upsert": "first_wallet",
  "tx.post": "first_transaction",
  "case.upsert": "first_case",
  "export.xlsx": "first_export",
  "export.pdf": "first_export",
  "export.md": "first_export",
  "kyc.sumsub.connect": "sumsub_connected",
};

/**
 * Failure code of an IPC result, or null on success. Sumsub host ops return
 * ok:true with an outcome that can itself have failed.
 */
function failureCode(result: unknown): string | null {
  const r = result as { ok?: boolean; code?: unknown; data?: unknown };
  if (r?.ok === false) return typeof r.code === "string" ? r.code : "INTERNAL";
  const d = r?.data as { ok?: unknown; code?: unknown } | null | undefined;
  if (
    d &&
    typeof d === "object" &&
    d.ok === false &&
    typeof d.code === "string"
  )
    return d.code;
  return null;
}

async function dispatch(
  op: string,
  payload: unknown,
  deps: IpcDeps,
): Promise<unknown> {
  try {
    if (deps.workspace?.selected && op.startsWith("kyc.sumsub.")) {
      const data = await deps.workspace.api({
        action: "provider",
        op,
        payload,
      });
      if (op !== "kyc.sumsub.keys")
        sendEvent(deps.mainWindow(), { event: "changed", data: { op } });
      return { ok: true, data };
    }
    if (isAiOp(op))
      return { ok: true, data: await handleAiOp(op, payload, deps.ai) };
    if (isHostOp(op))
      return {
        ok: true,
        data: await handleHostOp(op, payload as never, deps),
      };
    if (!isKnownOp(op)) return hostFailure("UNKNOWN_OP", op);
    // Provider outcomes are recorded by main only (after signed HTTP).
    if (INTERNAL_OPS.has(op)) return hostFailure("UNKNOWN_OP", op);
    if (deps.workspace?.selected && op === "vault.close") {
      deps.workspace.close();
      return { ok: true, data: { closed: true } };
    }
    if (
      deps.workspace?.selected &&
      op !== "vault.open" &&
      op !== "vault.create" &&
      op !== "vault.recent"
    ) {
      if (op === "subject.attachFile") {
        const result = await deps.workspaceArtifacts.attach(
          payload as OpPayload<typeof op>,
        );
        sendEvent(deps.mainWindow(), { event: "changed", data: { op } });
        return result;
      }
      if (op === "subject.files.path")
        return await deps.workspaceArtifacts.filePath(
          payload as OpPayload<typeof op>,
        );
      if (op === "subject.files.remove") {
        const data = await deps.workspace.api({
          ...(payload as OpPayload<typeof op>),
          action: "evidence.remove",
        });
        void deps.workspace.api({ action: "evidence.cleanup" }).catch(() => {});
        sendEvent(deps.mainWindow(), { event: "changed", data: { op } });
        return { ok: true, data };
      }
      if (reportOps.has(op))
        return await deps.workspaceArtifacts.report(
          op,
          payload,
          async (name) => {
            const window = deps.mainWindow();
            const options = {
              defaultPath: path.join(app.getPath("documents"), name),
            };
            const saved = await (window
              ? dialog.showSaveDialog(window, options)
              : dialog.showSaveDialog(options));
            return saved.canceled ? undefined : saved.filePath;
          },
        );
      return await deps.workspace.invoke(op, payload);
    }
    const result = await deps.engine.invoke(
      op,
      stampRole(op, payload) as never,
    );
    // Tools still working for a chat must not outlive their vault.
    if (
      result.ok &&
      (op === "vault.open" || op === "vault.create" || op === "vault.close")
    )
      deps.ai.chats.closeAll();
    if (result.ok && (op === "vault.open" || op === "vault.create")) {
      if (deps.workspace?.selected) deps.workspace.close();
      const stat = result.data as {
        path: string;
        displayName: string;
        vaultId: string;
      };
      recents().touch({
        path: stat.path,
        displayName: stat.displayName,
        lastOpenedAt: new Date().toISOString(),
      });
      settings().set({ lastVaultPath: stat.path });
      // A vault with a local account acts in that account's role.
      const localRole = (result.data as VaultStat).localUser?.role;
      if (localRole) settings().set({ deskRole: localRole });
      deps.telemetry.vaultOpened(result.data as VaultStat);
      void heartbeat(deps, stat.vaultId);
    }
    if (result.ok && op === "vault.localUser.set")
      settings().set({ deskRole: (result.data as VaultStat).localUser!.role });
    if (result.ok && op === "vault.recent")
      return { ok: true, data: recents().list() };
    return result;
  } catch (err) {
    if (err instanceof WorkspaceError) return hostFailure("INTERNAL", err.code);
    // The code picks the sentence; the tool's own words travel beside it.
    if (err instanceof AiError)
      return hostFailure("INTERNAL", err.code, err.detail || null);
    return hostFailure(
      "INTERNAL",
      err instanceof Error ? err.message : String(err),
    );
  }
}

export function deskRole(): DeskRole {
  const role = settings().get().deskRole;
  return role === "compliance" || role === "operator" ? role : "owner";
}

/** The desk role always comes from host settings, never from the renderer payload. */
function stampRole(op: OpName, payload: unknown): unknown {
  if (!ROLE_STAMPED_OPS.has(op)) return payload;
  const base = payload && typeof payload === "object" ? payload : {};
  return { ...base, actorRole: deskRole() };
}

function sumsubDeps(deps: IpcDeps): sumsub.SumsubDeps {
  return { engine: deps.engine, role: deskRole };
}

/** Our window, its top frame, and only while it shows the app itself. */
function isTrustedSender(
  event: IpcMainInvokeEvent,
  win: BrowserWindow | null,
): boolean {
  if (win === null || win.isDestroyed()) return false;
  if (event.sender.id !== win.webContents.id) return false;
  const frame = event.senderFrame;
  if (!frame || frame.parent !== null) return false;
  return isAppContentsUrl(frame.url);
}

/**
 * Resolves a renderer-supplied path to its real location and returns it only
 * when it lies inside the vault that is open right now. Symlinks pointing out
 * of the vault resolve outside it and are refused.
 */
async function pathInOpenVault(
  deps: IpcDeps,
  raw: unknown,
): Promise<string | null> {
  if (typeof raw !== "string" || !raw.trim() || raw.includes("\0")) return null;
  if (deps.workspace?.selected) return deps.workspaceArtifacts.allowedPath(raw);
  const stat = await deps.engine.invoke("vault.stat", undefined);
  if (!stat.ok || !stat.data) return null;
  try {
    const root = await realpath(stat.data.path);
    const target = await realpath(path.resolve(stat.data.path, raw));
    return isInside(root, target) ? target : null;
  } catch {
    return null;
  }
}

export function sendEvent(win: BrowserWindow | null, msg: HostEvent): void {
  if (win && !win.isDestroyed()) win.webContents.send("casp:event", msg);
}

async function handleHostOp<K extends HostOpName>(
  op: K,
  payload: HostOps[K]["payload"],
  deps: IpcDeps,
): Promise<HostOps[K]["result"]> {
  const r = <T>(v: T) => v as HostOps[K]["result"];
  const win = deps.mainWindow();
  switch (op) {
    case "host.info":
      return r({
        appVersion: app.getVersion(),
        electronVersion: process.versions.electron ?? "",
        nodeVersion: process.versions.node,
        chromeVersion: process.versions.chrome ?? "",
        platform: process.platform as "darwin" | "win32" | "linux",
        isPackaged: app.isPackaged,
        hostedPortalEnabled: config.hostedPortalEnabled,
        apiUrl: config.apiUrl,
        telemetryAvailable: deps.telemetry.available,
        privacyUrl: config.remoteReady
          ? new URL("/privacy#telemetry", config.webOrigin).toString()
          : null,
        downloadUrl: config.remoteReady
          ? new URL("/download", config.webOrigin).toString()
          : null,
      });
    case "host.settings.get":
      return r(settings().get());
    case "host.settings.set": {
      const patch = payload as Partial<HostSettings>;
      if ("shortcuts" in patch) validateShortcuts(patch.shortcuts);
      const next = settings().set(patch);
      if ("shortcuts" in patch || "locale" in patch)
        installMenu(deps.mainWindow);
      if ("telemetry" in patch) deps.telemetry.settingsChanged();
      nativeTheme.themeSource = next.theme;
      return r(next);
    }
    case "host.shortcuts.capture": {
      const { active } =
        payload as HostOps["host.shortcuts.capture"]["payload"];
      win?.webContents.setIgnoreMenuShortcuts(active === true);
      return r(undefined);
    }
    case "host.pickFolder": {
      const p = payload as HostOps["host.pickFolder"]["payload"];
      const locale = settings().get().locale;
      const res = await dialog.showOpenDialog(win ?? undefined!, {
        title:
          p.title ??
          hostCopy(
            locale,
            p.mode === "create" ? "dialog.pickCreate" : "dialog.pickOpen",
          ),
        properties:
          p.mode === "create"
            ? ["openDirectory", "createDirectory"]
            : ["openDirectory"],
        buttonLabel:
          p.buttonLabel ??
          hostCopy(
            locale,
            p.mode === "create" ? "dialog.createHere" : "dialog.open",
          ),
      });
      return r({ path: res.canceled ? null : (res.filePaths[0] ?? null) });
    }
    case "host.pickFiles": {
      const p = payload as HostOps["host.pickFiles"]["payload"];
      const res = await dialog.showOpenDialog(win ?? undefined!, {
        title: p.title ?? hostCopy(settings().get().locale, "dialog.attach"),
        properties:
          p.multiple === false ? ["openFile"] : ["openFile", "multiSelections"],
      });
      const paths = res.canceled ? [] : res.filePaths;
      if (deps.workspace?.selected) deps.workspaceArtifacts.remember(paths);
      return r({ paths });
    }
    case "host.reveal": {
      const target = await pathInOpenVault(
        deps,
        (payload as HostOps["host.reveal"]["payload"] | undefined)?.path,
      );
      if (!target) return r({ ok: false });
      shell.showItemInFolder(target);
      return r({ ok: true });
    }
    case "host.openPath": {
      const target = await pathInOpenVault(
        deps,
        (payload as HostOps["host.openPath"]["payload"] | undefined)?.path,
      );
      if (!target)
        return r({
          ok: false,
          error: "OUTSIDE_VAULT",
        });
      // Programs and scripts are shown in their folder, never launched.
      if (isLaunchable(target)) {
        shell.showItemInFolder(target);
        return r({
          ok: false,
          error: "NOT_OPENABLE",
        });
      }
      const error = await shell.openPath(target);
      return r(error ? { ok: false, error } : { ok: true });
    }
    case "host.openExternal": {
      const { url } = payload as HostOps["host.openExternal"]["payload"];
      if (!/^https?:\/\//i.test(url)) return r({ ok: false });
      await shell.openExternal(url);
      return r({ ok: true });
    }
    case "host.openHelp": {
      const { slug, locale } = payload as HostOps["host.openHelp"]["payload"];
      if (!config.remoteReady || !/^[a-z0-9-]+$/.test(slug))
        return r({ ok: false, url: "" });
      const url = new URL(`/help/${slug}`, config.webOrigin);
      if (locale) url.searchParams.set("lang", locale);
      await shell.openExternal(url.toString());
      return r({ ok: true, url: url.toString() });
    }
    case "kyc.sumsub.keys":
      return r(await sumsub.keyStatus(sumsubDeps(deps)));
    case "kyc.sumsub.connect":
      return r(
        await sumsub.connect(
          sumsubDeps(deps),
          payload as HostOps["kyc.sumsub.connect"]["payload"],
        ),
      );
    case "kyc.sumsub.test":
      return r(await sumsub.test(sumsubDeps(deps)));
    case "kyc.sumsub.disconnect":
      return r(await sumsub.disconnect(sumsubDeps(deps)));
    case "kyc.sumsub.start":
      return r(
        await sumsub.start(
          sumsubDeps(deps),
          (payload as HostOps["kyc.sumsub.start"]["payload"]).subjectId,
        ),
      );
    case "kyc.sumsub.link":
      return r(
        await sumsub.link(
          sumsubDeps(deps),
          (payload as HostOps["kyc.sumsub.link"]["payload"]).applicantId,
        ),
      );
    case "kyc.sumsub.fetch":
      return r(
        await sumsub.fetchStatus(
          sumsubDeps(deps),
          (payload as HostOps["kyc.sumsub.fetch"]["payload"]).applicantId,
        ),
      );
    case "kyc.sumsub.kyt":
      return r(
        await sumsub.submitKyt(
          sumsubDeps(deps),
          (payload as HostOps["kyc.sumsub.kyt"]["payload"]).txId,
        ),
      );
    case "host.recents":
      return r(recents().list());
    case "host.recents.remove":
      return r(
        recents().remove(
          (payload as HostOps["host.recents.remove"]["payload"]).path,
        ),
      );
    case "host.vault.delete": {
      const { path: target } =
        payload as HostOps["host.vault.delete"]["payload"];
      if (typeof target !== "string" || !target)
        throw new WorkspaceError("VAULT_NOT_FOUND", 404);
      const resolve = (p: string) => realpath(p).catch(() => null);
      const result = await deleteVault(target, {
        recents: recents(),
        resolve,
        isVault: (folder) =>
          stat(path.join(folder, "vault.yaml")).then(
            (info) => info.isFile(),
            () => false,
          ),
        openVaultPath: async () => {
          if (deps.workspace?.selected) return null;
          const open = await deps.engine.invoke("vault.stat", undefined);
          const current = open.ok
            ? (open.data as { path?: string } | null)?.path
            : null;
          return current ? resolve(current) : null;
        },
        closeOpenVault: async () => {
          await deps.engine.invoke("vault.close", undefined);
        },
        workspace: {
          status: () => deps.workspace.status(),
          reopen: (target, quiet) => deps.workspace.reopen(target, quiet),
          close: (quiet) => deps.workspace.close(quiet),
          api: (body) => deps.workspace.api(body),
        },
        upload: (folder) => importVault(deps.workspace, folder),
        trash: (folder) => shell.trashItem(folder),
        clearLastVault: (p) => {
          if (settings().get().lastVaultPath === p)
            settings().set({ lastVaultPath: null });
        },
      });
      sendEvent(deps.mainWindow(), {
        event: "changed",
        data: { op: "vault.close" },
      });
      return r(result);
    }
    case "host.window.minimize":
      win?.minimize();
      return r(undefined);
    case "host.window.toggleMaximize":
      if (win) {
        if (win.isMaximized()) win.unmaximize();
        else win.maximize();
      }
      return r(undefined);
    case "host.window.close":
      win?.close();
      return r(undefined);
    case "host.telemetry.error": {
      const p = (payload ?? {}) as Partial<
        HostOps["host.telemetry.error"]["payload"]
      >;
      deps.telemetry.error(
        "renderer",
        p.kind === "unhandledRejection" ? "unhandledRejection" : "error",
        String(p.name ?? ""),
        typeof p.stack === "string" ? p.stack.slice(0, 8_000) : undefined,
      );
      return r(undefined);
    }

    case "workspace.status":
      return r(deps.workspace.status());
    case "workspace.list":
      return r(deps.workspace.list());
    case "workspace.neonPilot":
      return r(config.neonPilot);
    case "workspace.pending":
      return r(deps.workspace.takeLink());
    case "workspace.setup": {
      const input = payload as HostOps["workspace.setup"]["payload"];
      if (!["create", "upgrade", "recover"].includes(input.mode))
        throw new WorkspaceError("INVALID_REQUEST", 400);
      if (input.provider === "neon") {
        if (!config.neonPilot)
          throw new WorkspaceError("NEON_PILOT_REQUIRED", 403);
        const { provisionNeon } = await import("./workspace/neon-provision.ts");
        return r(
          await keepActivation(
            input,
            await provisionNeon(input, input.mode, async (preview) => {
              const locale = settings().get().locale;
              const result = await dialog.showMessageBox(win ?? undefined!, {
                type: "question",
                message: hostCopy(locale, "dialog.neonSetup"),
                detail: [
                  preview.project,
                  preview.branch,
                  preview.database,
                  preview.region,
                ].join(" · "),
                buttons: [
                  hostCopy(locale, "dialog.neonApply"),
                  hostCopy(locale, "dialog.cancel"),
                ],
                defaultId: 1,
                cancelId: 1,
              });
              return result.response === 0;
            }),
          ),
        );
      }
      const { provision } = await import("./workspace/provision.ts");
      return r(await keepActivation(input, await provision(input, input.mode)));
    }
    case "workspace.draft.get": {
      const { loadSetupDraft } = await import("./workspace/setup-draft.ts");
      return r(loadSetupDraft());
    }
    case "workspace.draft.save": {
      const draft = payload as HostOps["workspace.draft.save"]["payload"];
      const { saveSetupDraft } = await import("./workspace/setup-draft.ts");
      if (draft === null) saveSetupDraft(null);
      else {
        const next = {
          provider: draft.provider,
          origin: draft.origin,
          project: draft.project,
          publishableKey: draft.publishableKey,
          name: draft.name,
          email: draft.email,
          seatLimit: draft.seatLimit,
          savedAt: Date.now(),
        };
        if (!validSetupDraft(next))
          throw new WorkspaceError("INVALID_REQUEST", 400);
        saveSetupDraft(next);
      }
      return r(undefined);
    }
    case "workspace.accept": {
      const { link, password } =
        payload as HostOps["workspace.accept"]["payload"];
      const result = await deps.workspace.accept(link, password);
      if (!("passwordSaved" in result)) {
        await deps.engine.invoke("vault.close", undefined);
        await finishDraft(result);
      }
      return r(result);
    }
    case "workspace.signIn": {
      const profile = await deps.workspace.signIn(
        payload as HostOps["workspace.signIn"]["payload"],
      );
      await deps.engine.invoke("vault.close", undefined);
      await finishDraft(profile);
      return r(profile);
    }
    case "workspace.verifyReset": {
      const { code } = payload as HostOps["workspace.verifyReset"]["payload"];
      return r(await deps.workspace.verifyReset(code));
    }
    case "workspace.resetEmail": {
      const { project, token, mode } =
        payload as HostOps["workspace.resetEmail"]["payload"];
      const { setResetEmail } = await import("./workspace/provision.ts");
      return r(await setResetEmail({ project, token }, mode));
    }
    case "workspace.requestReset":
      return r(
        await deps.workspace.requestReset(
          payload as HostOps["workspace.requestReset"]["payload"],
        ),
      );
    case "workspace.open": {
      const connection = payload as HostOps["workspace.open"]["payload"];
      const profile = await deps.workspace.reopen({
        ...connection,
        publishableKey: "",
      });
      await deps.engine.invoke("vault.close", undefined);
      return r(profile);
    }
    case "workspace.signOut":
      return r(await deps.workspace.signOut());
    case "workspace.forget": {
      const connection = payload as HostOps["workspace.forget"]["payload"];
      return r(
        await deps.workspace.forget({ ...connection, publishableKey: "" }),
      );
    }
    case "workspace.ai.create": {
      const { selection } =
        payload as HostOps["workspace.ai.create"]["payload"];
      const picked = await dialog.showOpenDialog(win ?? undefined!, {
        properties: ["openDirectory"],
      });
      const parent = picked.filePaths[0];
      if (picked.canceled || !parent) return r({ path: null });
      const directory = await deps.workspaceAi.create(parent, selection);
      shell.showItemInFolder(directory);
      return r({ path: directory });
    }
    case "workspace.ai.review":
      return r(await deps.workspaceAi.review());
    case "workspace.ai.apply": {
      const result = await deps.workspaceAi.apply();
      sendEvent(deps.mainWindow(), {
        event: "changed",
        data: { op: "org.update" },
      });
      return r(result);
    }
    case "workspace.transfer": {
      const { action } = payload as HostOps["workspace.transfer"]["payload"];
      if (action === "cancelImport") {
        await deps.workspace.api({ action: "import.cancel" });
        return r({ completed: true });
      }
      if (action !== "backup" && action !== "import")
        throw new WorkspaceError("INVALID_REQUEST", 400);
      const profile = await deps.workspace.api<{ role: string }>({
        action: "profile",
      });
      if (profile.role !== "owner")
        throw new WorkspaceError("OWNER_REQUIRED", 403);
      const selection = await dialog.showOpenDialog(win ?? undefined!, {
        properties: ["openDirectory"],
      });
      const folder = selection.filePaths[0];
      if (selection.canceled || !folder) return r({ completed: false });
      if (action === "backup")
        return r({
          completed: true,
          path: await backupVault(
            deps.workspace,
            deps.workspaceArtifacts,
            folder,
          ),
        });
      await importVault(deps.workspace, folder);
      const into = deps.workspace.status();
      recents().archive(
        await realpath(folder),
        into
          ? {
              provider: into.provider,
              origin: into.origin,
              project: into.project,
              name: into.profile.name,
            }
          : undefined,
      );
      sendEvent(deps.mainWindow(), {
        event: "changed",
        data: { op: "vault.open" },
      });
      return r({ completed: true });
    }
    case "workspace.roster":
      return r(await deps.workspace.api<WorkspaceRoster>({ action: "roster" }));
    case "workspace.members":
      return r(
        await deps.workspace.memberAction(
          payload as HostOps["workspace.members"]["payload"],
        ),
      );
    case "auth.status":
      return r(deps.auth.status());
    case "auth.signIn": {
      const p = (payload as HostOps["auth.signIn"]["payload"]) ?? {
        mode: "signIn",
      };
      return r(await deps.auth.signIn(p?.mode ?? "signIn"));
    }
    case "auth.signOut":
      return r(await deps.auth.signOut());
    case "auth.refresh":
      return r(await deps.auth.refresh());

    case "hosted.portal": {
      const { which } = payload as HostOps["hosted.portal"]["payload"];
      const urls = deps.auth.cachedPortalUrls();
      const url = urls?.[which] ?? null;
      if (config.hostedPortalEnabled && url) {
        await shell.openExternal(url);
        return r({ comingSoon: false, opened: true, url });
      }
      return r({ comingSoon: true, opened: false, url });
    }
    case "hosted.heartbeat":
      return r(
        await heartbeat(
          deps,
          (payload as HostOps["hosted.heartbeat"]["payload"]).vaultId,
        ),
      );

    case "update.check":
      return r(await deps.updater.check());
    case "update.install":
      deps.updater.install();
      return r(undefined);
    default:
      throw new Error(`unknown host op ${String(op)}`);
  }
}

async function heartbeat(
  deps: IpcDeps,
  vaultId: string,
): Promise<{ linked: boolean; lastSeenAt: string | null } | null> {
  const token = deps.auth.accessToken();
  if (!token) return null;
  try {
    const res = await api.heartbeat(token, vaultId);
    return { linked: res.linked, lastSeenAt: res.lastSeenAt };
  } catch {
    return null;
  }
}

export type { EngineFailure };
