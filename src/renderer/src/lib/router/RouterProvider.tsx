import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";

import { useI18n } from "@apollo/kit";
import { ConfirmDialog } from "../../components/bits";
import { carryWorkspaceQuery } from "../workspace-href";
import { Ctx } from "./context";
import type { Route } from "./types";

/**
 * Hash router, small on purpose. Routes:
 *   /              dashboard
 *   /subjects[/:id]        /wallets[/:id]        /transactions[/:id]
 *   /transactions/new      /cases[/:id]
 *   /exports  /settings  /help
 * Query: ?subject=…&wallet=…&tab=…
 */
function parse(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const segments = (path ?? "/").split("/").filter(Boolean);
  return { path: path ?? "/", segments, query: new URLSearchParams(qs ?? "") };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  const current = useRef(route);
  const guards = useRef(new Set<() => boolean>());
  const [pending, setPending] = useState<{
    to: string;
    replace?: boolean;
  } | null>(null);
  const bypass = useRef(false);
  const isDirty = useCallback(
    () => [...guards.current].some((guard) => guard()),
    [],
  );
  const registerGuard = useCallback((guard: () => boolean) => {
    guards.current.add(guard);
    return () => {
      guards.current.delete(guard);
    };
  }, []);
  const commit = useCallback((to: string, replace = false) => {
    const next = `#${to.startsWith("/") ? to : `/${to}`}`;
    if (replace) window.history.replaceState(null, "", next);
    else window.history.pushState(null, "", next);
    const nextRoute = parse(next);
    current.current = nextRoute;
    setRoute(nextRoute);
  }, []);
  const go = useCallback(
    (to: string, opts?: { replace?: boolean }) => {
      if (isDirty() && !bypass.current) {
        setPending({ to, replace: opts?.replace });
        return;
      }
      bypass.current = false;
      commit(to, opts?.replace);
    },
    [isDirty, commit],
  );
  const navigate = useCallback(
    (to: string, opts?: { replace?: boolean }) => {
      go(carryWorkspaceQuery(to, current.current), opts);
    },
    [go],
  );
  const setQuery = useCallback(
    (updates: Record<string, string | null>, opts?: { replace?: boolean }) => {
      const query = new URLSearchParams(current.current.query);
      for (const [key, value] of Object.entries(updates)) {
        if (value == null) query.delete(key);
        else query.set(key, value);
      }
      const qs = query.toString();
      go(`${current.current.path}${qs ? `?${qs}` : ""}`, opts);
    },
    [go],
  );
  useEffect(() => {
    const onChange = () => {
      const next = parse(window.location.hash);
      if (isDirty()) {
        const previous = current.current;
        const query = previous.query.toString();
        window.history.replaceState(
          null,
          "",
          `#${previous.path}${query ? `?${query}` : ""}`,
        );
        const qs = next.query.toString();
        setPending({ to: `${next.path}${qs ? `?${qs}` : ""}`, replace: true });
      } else {
        current.current = next;
        setRoute(next);
      }
    };
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("hashchange", onChange);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("hashchange", onChange);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [isDirty]);
  const back = useCallback(() => window.history.back(), []);
  const value = useMemo(
    () => ({ route, navigate, setQuery, back, registerGuard }),
    [route, navigate, setQuery, back, registerGuard],
  );
  return (
    <Ctx.Provider value={value}>
      {children}
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title={t("desktop.unsavedTitle")}
        body={t("desktop.unsavedBody")}
        confirmLabel={t("desktop.discard")}
        onConfirm={() => {
          if (pending) {
            bypass.current = true;
            go(pending.to, { replace: pending.replace });
            setPending(null);
          }
        }}
      />
    </Ctx.Provider>
  );
}
