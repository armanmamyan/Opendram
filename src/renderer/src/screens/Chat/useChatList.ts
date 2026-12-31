import { useEffect, useState } from "react";
import type { AiChatList } from "../../../../shared/ai";
import { call, onEvent } from "../../lib/casp";
import { useApp } from "../../lib/store";

/** Chats of the open vault, newest first. */
export function useChatList() {
  const { vault, workspace } = useApp();
  const place = workspace?.project ?? vault?.path ?? "";
  const [list, setList] = useState<AiChatList | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      call("ai.chats.list").then(
        (next) => !cancelled && setList(next),
        (err: unknown) => !cancelled && setError(err),
      );
    const off = onEvent((msg) => {
      if (msg.event !== "ai.chat") return;
      const { chatId, patch } = msg.data;
      if (patch.type !== "meta" && patch.type !== "removed") return;
      setList(
        (current) =>
          current && {
            ...current,
            chats: [
              ...(patch.type === "meta" ? [patch.meta] : []),
              ...current.chats.filter((c) => c.id !== chatId),
            ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          },
      );
    });
    void load();
    return () => {
      cancelled = true;
      off();
    };
  }, [place]);
  return { list, error };
}
