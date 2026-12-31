import { memo } from "react";
import { useI18n } from "@apollo/kit";
import { AlertTriangle, ChevronRight } from "lucide-react";
import type { AiChatItem } from "../../../../shared/ai";
import { ApprovalCard } from "./ApprovalCard";
import { Markdown } from "./Markdown";
import { ToolRow } from "./ToolRow";

/** One row of a conversation. */
export const ChatItem = memo(function ChatItem({
  chatId,
  item,
}: {
  chatId: string;
  item: AiChatItem;
}) {
  const { t } = useI18n();
  switch (item.type) {
    case "user":
      return (
        <div className="bg-muted ml-auto max-w-[80%] rounded-2xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap">
          {item.text}
        </div>
      );
    case "assistant":
      return <Markdown text={item.text} />;
    case "reasoning":
      return item.text.trim() ? (
        <details className="group text-muted-foreground text-xs">
          <summary className="flex cursor-pointer list-none items-center gap-1.5">
            {t("ai.chat.reasoning")}
            <ChevronRight
              className="size-3.5 transition-transform group-open:rotate-90"
              aria-hidden
            />
          </summary>
          <div className="mt-1.5 border-l pl-3">
            <Markdown text={item.text} />
          </div>
        </details>
      ) : null;
    case "tool":
      return <ToolRow item={item} />;
    case "approval":
      return <ApprovalCard chatId={chatId} item={item} />;
    case "error":
      return (
        <div
          role="alert"
          className="text-destructive border-destructive/40 bg-destructive/10 flex gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="min-w-0">
            {item.code ? <p>{t(`ai.error.${item.code}`)}</p> : null}
            {item.text ? (
              <p className="break-words whitespace-pre-wrap opacity-80">
                {item.text}
              </p>
            ) : null}
          </div>
        </div>
      );
  }
});
