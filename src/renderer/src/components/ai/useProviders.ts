import { useCallback, useEffect, useState } from "react";
import type { AiProvider } from "../../../../shared/ai";
import { call, onEvent } from "../../lib/casp";

/** Providers with live status. `set` takes the list an op returned. */
export function useProviders() {
  const [providers, setProviders] = useState<AiProvider[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let cancelled = false;
    const off = onEvent((msg) => {
      if (msg.event === "ai.providers") setProviders(msg.data);
    });
    call("ai.providers.list").then(
      (list) => !cancelled && setProviders(list),
      (err: unknown) => !cancelled && setError(err),
    );
    return () => {
      cancelled = true;
      off();
    };
  }, []);
  return {
    providers,
    error,
    set: useCallback((list: AiProvider[]) => setProviders(list), []),
  };
}
