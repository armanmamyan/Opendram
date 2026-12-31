import { useEffect, useState } from "react";
import type { AiChat } from "../../../../shared/ai";
import { call, onEvent } from "../../lib/casp";
import { applyPatch } from "./apply-patch";

type State =
  | { status: "loading" }
  | { status: "gone" }
  | { status: "failed"; error: unknown }
  | { status: "ready"; chat: AiChat };

/** One chat, kept current by the changes main sends. */
export function useChat(id: string): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    // Main answers and sends changes over one ordered channel, so everything
    // that arrives before the answer is already part of it.
    let loaded = false;
    const off = onEvent((msg) => {
      if (msg.event !== "ai.chat" || msg.data.chatId !== id || !loaded) return;
      const { patch } = msg.data;
      setState((s) =>
        patch.type === "removed"
          ? { status: "gone" }
          : s.status === "ready"
            ? { status: "ready", chat: applyPatch(s.chat, patch) }
            : s,
      );
    });
    setState({ status: "loading" });
    call("ai.chats.get", { id }).then(
      (chat) => {
        if (cancelled) return;
        loaded = true;
        setState(chat ? { status: "ready", chat } : { status: "gone" });
      },
      (error: unknown) => {
        if (!cancelled) setState({ status: "failed", error });
      },
    );
    return () => {
      cancelled = true;
      off();
    };
  }, [id]);
  return state;
}
