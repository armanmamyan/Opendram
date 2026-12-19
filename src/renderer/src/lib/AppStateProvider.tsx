import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useI18n } from "@apollo/kit";
import { localizedNaming } from "./naming";
import type { Naming } from "@apollo/engine/schema";
import type { VaultStat } from "@apollo/engine";
import type {
  AuthStatus,
  HostInfo,
  HostSettings,
  RecentVault,
  UpdateState,
} from "../../../shared/host-ops";
import type { WorkspaceSessionInfo } from "../../../shared/workspace";
import { call, invoke, isElectron, onEvent } from "./casp";
import {
  Ctx,
  type AppState,
  type SignInTarget,
  type WorkspaceMode,
} from "./store";

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [vault, setVault] = useState<VaultStat | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSessionInfo | null>(null);
  const [workspaceDialog, setWorkspaceDialog] = useState<WorkspaceMode | null>(
    null,
  );
  const [workspaceTarget, setWorkspaceTarget] = useState<SignInTarget | null>(
    null,
  );
  const showWorkspace = useCallback(
    (mode: WorkspaceMode, target?: SignInTarget) => {
      setWorkspaceTarget(target ?? null);
      setWorkspaceDialog(mode);
    },
    [],
  );
  const hideWorkspace = useCallback(() => setWorkspaceDialog(null), []);
  const { locale } = useI18n();
  const [savedNaming, setNaming] = useState<Naming | null>(null);
  const naming = useMemo(
    () => savedNaming && localizedNaming(savedNaming, locale),
    [savedNaming, locale],
  );
  const pack = vault?.pack ?? null;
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
        if (sequence !== refreshSequence.current) return;
        setNaming(n.ok ? n.data : null);
      } else setNaming(null);
    }
    const r = await invoke("host.recents");
    if (r.ok && sequence === refreshSequence.current) setRecents(r.data);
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
          if (msg.data.op === "workspace.offline") {
            setWorkspace(
              (previous) => previous && { ...previous, offline: true },
            );
            break;
          }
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
  }, [refreshVault, refreshAuth]);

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
      workspaceTarget,
      hideWorkspace,
      naming,
      pack,
      auth,
      host,
      settings:
        workspace && settings
          ? { ...settings, deskRole: workspace.profile.role }
          : vault?.localUser && settings
            ? { ...settings, deskRole: vault.localUser.role }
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
      workspaceTarget,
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
