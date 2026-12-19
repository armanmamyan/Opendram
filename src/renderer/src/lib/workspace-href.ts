const RECORD_HEADS = new Set([
  "subjects",
  "wallets",
  "transactions",
  "cases",
  "orders",
]);
const LIST_FILTERS: Record<string, readonly string[]> = {
  orders: [
    "subject",
    "queue",
    "q",
    "operator",
    "risk",
    "asset",
    "network",
    "kyc",
    "kyt",
    "from",
    "to",
    "stage",
  ],
  transactions: ["subject", "wallet", "status"],
};

/** Workspace chrome that belongs to the inspector, not the list. */
export const INSPECTOR_QUERY = ["view", "tab", "draft", "new", "open"] as const;

/**
 * Keep full-screen and same-collection list filters when a caller rebuilds
 * the hash from scratch (tabs already go through setQuery).
 */
export function carryWorkspaceQuery(
  to: string,
  current: { path: string; query: URLSearchParams },
): string {
  const raw = to.startsWith("/") ? to : `/${to}`;
  const [path, qs] = raw.split("?");
  const segments = (path ?? "/").split("/").filter(Boolean);
  const next = new URLSearchParams(qs ?? "");
  const head = segments[0];
  const currentHead = current.path.split("/").filter(Boolean)[0];
  let changed = false;

  if (
    current.query.get("view") === "full" &&
    segments.length >= 2 &&
    head &&
    RECORD_HEADS.has(head) &&
    !next.has("view")
  ) {
    next.set("view", "full");
    changed = true;
  }

  if (head && head === currentHead && segments.length >= 2) {
    for (const key of LIST_FILTERS[head] ?? []) {
      const value = current.query.get(key);
      if (value && !next.has(key)) {
        next.set(key, value);
        changed = true;
      }
    }
  }

  if (!changed) return raw;
  const out = next.toString();
  return out ? `${path}?${out}` : (path ?? raw);
}

/** Close the inspector but keep list filters (subject, wallet, …). */
export function listHref(base: string, query: URLSearchParams): string {
  const next = new URLSearchParams(query);
  for (const key of INSPECTOR_QUERY) next.delete(key);
  const qs = next.toString();
  return qs ? `${base}?${qs}` : base;
}
