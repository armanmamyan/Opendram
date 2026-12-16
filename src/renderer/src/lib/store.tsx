import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useI18n } from "@apollo/kit";
import { DEFAULT_NAMING } from "@apollo/engine/schema";
import type { Naming, PackResolved } from "@apollo/engine/schema";
import type { VaultStat } from "@apollo/engine";
import type {
  AuthStatus,
  HostInfo,
  HostSettings,
  RecentVault,
  UpdateState,
} from "../../../shared/host-ops";
import type { WorkspaceSessionInfo } from "../../../shared/workspace";
import { call, errorText, invoke, isElectron, onEvent } from "./casp";

/**
 * App-level state: what vault is open, who is signed in, host info and
 * settings. Screens fetch their own lists via `useOp` and re-run when the
 * engine reports a change.
 */
export interface AppState {
  ready: boolean;
  vault: VaultStat | null;
  workspace: WorkspaceSessionInfo | null;
  showWorkspace: () => void;
  workspaceDialog: boolean;
  hideWorkspace: () => void;
  naming: Naming | null;
  pack: PackResolved | null;
  auth: AuthStatus | null;
  host: HostInfo | null;
  settings: HostSettings | null;
  recents: RecentVault[];
  update: { state: UpdateState; version: string | null; percent?: number };
  engineCrashed: boolean;
  /** Increments on every engine change; use as an effect dependency. */
  changeTick: number;
  refreshVault: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  setSettings: (patch: Partial<HostSettings>) => Promise<void>;
  openVault: (path: string) => Promise<VaultStat>;
  closeVault: () => Promise<void>;
  pendingDeepLink: string | null;
  clearDeepLink: () => void;
  menuCommand: { id: number; command: string } | null;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [vault, setVault] = useState<VaultStat | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSessionInfo | null>(null);
  const [workspaceDialog, setWorkspaceDialog] = useState(false);
  const showWorkspace = useCallback(() => setWorkspaceDialog(true), []);
  const hideWorkspace = useCallback(() => setWorkspaceDialog(false), []);
  const [naming, setNaming] = useState<Naming | null>(null);
  const pack: PackResolved | null = vault?.pack ?? null;
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [host, setHost] = useState<HostInfo | null>(null);
  const [settings, setSettingsState] = useState<HostSettings | null>(null);
  const [recents, setRecents] = useState<RecentVault[]>([]);
  const [update, setUpdate] = useState<AppState["update"]>({
    state: "idle",
    version: null,
  });
  const [engineCrashed, setEngineCrashed] = useState(false);
  const [changeTick, setChangeTick] = useState(0);
  const [pendingDeepLink, setPendingDeepLink] = useState<string | null>(null);
  const [menuCommand, setMenuCommand] = useState<AppState["menuCommand"]>(null);
  const menuSeq = useRef(0);

  const refreshSequence = useRef(0);
  const refreshVault = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    const stat = await invoke("vault.stat");
    const shared = isElectron ? await invoke("workspace.status") : null;
    if (sequence !== refreshSequence.current) return;
    if (shared?.ok) setWorkspace(shared.data);
    if (stat.ok) {
      setVault(stat.data);
      if (stat.data) {
        const n = await invoke("naming.get");
        if (n.ok && sequence === refreshSequence.current) {
          const labels = {
            en: ["User", "Users"],
            ru: ["Пользователь", "Пользователи"],
            hy: ["Օգտատեր", "Օգտատերեր"],
          }[stat.data.locale];
          const legacy = Object.values(DEFAULT_NAMING);
          setNaming({
            ...n.data,
            subject: legacy.some((item) => item.subject === n.data.subject)
              ? labels[0]!
              : n.data.subject,
            subjects: legacy.some((item) => item.subjects === n.data.subjects)
              ? labels[1]!
              : n.data.subjects,
          });
        }
      } else setNaming(null);
    }
    const r = await invoke("host.recents");
    if (r.ok) setRecents(r.data);
  }, []);

  const refreshAuth = useCallback(async () => {
    const s = await invoke("auth.status");
    if (s.ok) setAuth(s.data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [h, s] = await Promise.all([
        invoke("host.info"),
        invoke("host.settings.get"),
      ]);
      if (cancelled) return;
      if (h.ok) setHost(h.data);
      if (s.ok) setSettingsState(s.data);
      await Promise.all([refreshVault(), refreshAuth()]);
      if (!cancelled) setReady(true);
    })();
    const off = onEvent((msg) => {
      switch (msg.event) {
        case "changed":
          setChangeTick((t) => t + 1);
          if (
            msg.data.op.startsWith("vault.") ||
            msg.data.op === "workspace.refresh" ||
            msg.data.op === "workspace.permissions" ||
            msg.data.op === "org.update" ||
            msg.data.op.startsWith("seed.") ||
            msg.data.op.startsWith("pack.") ||
            msg.data.op === "tour.completed.set"
          )
            void refreshVault();
          break;
        case "auth.changed":
          setAuth(msg.data);
          break;
        case "update.changed":
          setUpdate(msg.data);
          break;
        case "engine.crashed":
          setEngineCrashed(true);
          break;
        case "engine.ready":
          setEngineCrashed(false);
          void refreshVault();
          break;
        case "deeplink.workspace":
          showWorkspace();
          break;
        case "deeplink.open":
          setPendingDeepLink(msg.data.path);
          break;
        case "menu":
          setMenuCommand({
            id: ++menuSeq.current,
            command: msg.data.command,
          });
          break;
      }
    });
    return () => {
      cancelled = true;
      off();
    };
  }, [refreshVault, refreshAuth, showWorkspace]);

  const setSettings = useCallback(async (patch: Partial<HostSettings>) => {
    const next = await call("host.settings.set", patch);
    setSettingsState(next);
  }, []);

  const openVault = useCallback(
    async (path: string) => {
      const stat = await call("vault.open", { path });
      await refreshVault();
      return stat;
    },
    [refreshVault],
  );

  const closeVault = useCallback(async () => {
    await call("vault.close");
    setVault(null);
    setNaming(null);
    await refreshVault();
  }, [refreshVault]);

  const clearDeepLink = useCallback(() => setPendingDeepLink(null), []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      vault,
      workspace,
      showWorkspace,
      workspaceDialog,
      hideWorkspace,
      naming,
      pack,
      auth,
      host,
      settings:
        workspace && settings
          ? { ...settings, deskRole: workspace.profile.role }
          : settings,
      recents,
      update,
      engineCrashed,
      changeTick,
      refreshVault,
      refreshAuth,
      setSettings,
      openVault,
      closeVault,
      pendingDeepLink,
      clearDeepLink,
      menuCommand,
    }),
    [
      ready,
      vault,
      workspace,
      showWorkspace,
      workspaceDialog,
      hideWorkspace,
      naming,
      pack,
      auth,
      host,
      settings,
      recents,
      update,
      engineCrashed,
      changeTick,
      refreshVault,
      refreshAuth,
      setSettings,
      openVault,
      closeVault,
      pendingDeepLink,
      clearDeepLink,
      menuCommand,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppStateProvider");
  return v;
}

/**
 * Fetches an engine op, re-running when the engine changes or deps change.
 * Keep the previous result on refetch (no list flicker). Drop it only when
 * the query identity (`deps`) changes, matching React 19's keep-previous
 * data guidance for async UI.
 */
export function useOp<T>(
  run: () => Promise<T>,
  deps: unknown[],
): {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
} {
  const { changeTick } = useApp();
  const { locale } = useI18n();
  const depKey = JSON.stringify(deps);
  const [state, setState] = useState<{
    data: T | null;
    caught: unknown | null;
    loading: boolean;
    depKey: string;
  }>({ data: null, caught: null, loading: true, depKey: "" });
  const [tick, setTick] = useState(0);
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({
      data: s.depKey === depKey ? s.data : null,
      caught: s.depKey === depKey ? s.caught : null,
      loading: s.depKey !== depKey || s.data === null,
      depKey,
    }));
    runRef
      .current()
      .then((d) => {
        if (!cancelled)
          setState({ data: d, caught: null, loading: false, depKey });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setState((s) => ({
            data: s.depKey === depKey ? s.data : null,
            caught: e,
            loading: false,
            depKey,
          }));
      });
    return () => {
      cancelled = true;
    };
  }, [changeTick, tick, depKey]);
  return {
    data: state.data,
    error: state.caught == null ? null : errorText(state.caught, locale),
    loading: state.loading,
    reload: () => setTick((t) => t + 1),
  };
}
