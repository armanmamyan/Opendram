export interface Route {
  path: string;
  segments: string[];
  query: URLSearchParams;
}

export interface RouterValue {
  route: Route;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
  /** Merge query keys onto the current path without dropping the rest. */
  setQuery: (
    updates: Record<string, string | null>,
    opts?: { replace?: boolean },
  ) => void;
  back: () => void;
  forward: () => void;
  /** False at the first page of the open vault, so Back never leaves it. */
  canBack: boolean;
  canForward: boolean;
  /** Start a fresh history boundary (call when the vault or workspace changes). */
  resetHistory: () => void;
  registerGuard: (guard: () => boolean) => () => void;
}
