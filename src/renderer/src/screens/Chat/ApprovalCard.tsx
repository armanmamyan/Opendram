import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AiChatItem, AiDecision } from "../../../../shared/ai";
import { aiErrorText } from "../../components/ai";
import { call } from "../../lib/casp";

/** The assistant wants to do something and waits for the user. */
export function ApprovalCard({
  chatId,
  item,
}: {
  chatId: string;
  item: Extract<AiChatItem, { type: "approval" }>;
}) {
  const { t, locale } = useI18n();
  const [sent, setSent] = useState(false);
  const decide = (decision: AiDecision) => {
    setSent(true);
    call("ai.chats.decide", { id: chatId, itemId: item.id, decision }).catch(
      (err: unknown) => {
        setSent(false);
        toast.error(aiErrorText(err, locale));
      },
    );
  };
  if (item.status !== "pending")
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-xs">
        <ShieldQuestion className="size-3.5 shrink-0" aria-hidden />
        <span className="shrink-0">{t(`ai.approve.${item.status}`)}</span>
        <code className="min-w-0 truncate">{item.detail.split("\n")[0]}</code>
      </p>
    );
  return (
    <div
      role="group"
      aria-label={t(`ai.approve.${item.kind}`)}
      className="grid gap-3 rounded-lg border border-blue-500/50 bg-blue-500/5 p-4"
    >
      <p className="flex items-center gap-2 text-sm font-medium" role="alert">
        <ShieldQuestion className="size-4 shrink-0" aria-hidden />
        {t(`ai.approve.${item.kind}`)}
      </p>
      {item.title && item.kind !== "edit" ? (
        <p className="text-muted-foreground text-sm">{item.title}</p>
      ) : null}
      {/* All of it: the user is agreeing to every line. */}
      <pre
        tabIndex={0}
        className="bg-background max-h-72 overflow-auto rounded-md border p-3 text-xs break-words whitespace-pre-wrap"
      >
        {item.detail || item.title}
      </pre>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={sent} onClick={() => decide("once")}>
          {t("ai.approve.once")}
        </Button>
        {item.canAllowSession ? (
          <Button
            size="sm"
            variant="outline"
            disabled={sent}
            onClick={() => decide("session")}
          >
            {t("ai.approve.session")}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          disabled={sent}
          onClick={() => decide("decline")}
        >
          {t("ai.approve.decline")}
        </Button>
      </div>
    </div>
  );
}
