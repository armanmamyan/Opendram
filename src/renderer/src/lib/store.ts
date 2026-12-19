import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import { errorText } from "./casp";
import type { Naming, PackResolved } from "@apollo/engine/schema";
import type { VaultStat } from "@apollo/engine";
import type {
  AuthStatus,
  HostInfo,
  HostSettings,
  RecentVault,
  UpdateState,
} from "../../../shared/host-ops";
import type {
  WorkspaceConnection,
  WorkspaceSessionInfo,
} from "../../../shared/workspace";
/**
 * App-level state: what vault is open, who is signed in, host info and
 * settings. Screens fetch their own lists via `useOp` and re-run when the
 * engine reports a change.
 */
export type WorkspaceMode =
  | "create"
  | "join"
  | "signIn"
  /** Verify an emailed code and choose a new password. */
  | "resetPassword"
  | "upgrade"
  | "recover"
  /** Continue the saved, unfinished owner setup. */
  | "resume";

/** The workspace a sign-in is for. */
export interface SignInTarget extends WorkspaceConnection {
  name?: string;
  email?: string;
  /** A link chose the address: show it before asking for a password. */
  fromLink?: boolean;
}

export interface AppState {
  ready: boolean;
  vault: VaultStat | null;
  workspace: WorkspaceSessionInfo | null;
  /** Open a step-by-step workspace flow (team settings live on /team). */
  showWorkspace: (mode: WorkspaceMode, target?: SignInTarget) => void;
  workspaceDialog: WorkspaceMode | null;
  workspaceTarget: SignInTarget | null;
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

export const Ctx = createContext<AppState | null>(null);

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
    data: state.depKey === depKey ? state.data : null,
    error: state.caught == null ? null : errorText(state.caught, locale),
    loading: state.loading,
    reload: () => setTick((t) => t + 1),
  };
}
