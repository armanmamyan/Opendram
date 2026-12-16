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
  registerGuard: (guard: () => boolean) => () => void;
}
