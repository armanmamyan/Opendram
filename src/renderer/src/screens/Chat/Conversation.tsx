import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import {
  ArrowDown,
  ClipboardCheck,
  Loader2,
  MessageSquareOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiChatOptions, AiProvider } from "../../../../shared/ai";
import { aiErrorText } from "../../components/ai";
import { EmptyState, ErrorBanner } from "../../components/bits";
import { useRouter } from "../../lib/router";
import { ChatItem } from "./ChatItem";
import { Composer } from "./Composer";
import { useChat } from "./useChat";

/** An open chat: its messages, and the box to answer in. */
export function Conversation({
  chatId,
  providers,
}: {
  chatId: string;
  providers: AiProvider[];
}) {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const state = useChat(chatId);
  const scroller = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(true);
  const [draft, setDraft] = useState("");
  /** Choices for the next message; null follows the chat. */
  const [picked, setPicked] = useState<AiChatOptions | null>(null);
  const items = state.status === "ready" ? state.chat.items : null;

  const toEnd = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  useEffect(() => {
    if (atEnd) toEnd();
  }, [items, atEnd]);

  if (state.status === "loading")
    return (
      <p className="text-muted-foreground m-auto text-sm" role="status">
        {t("ai.chat.loading")}
      </p>
    );
  if (state.status === "failed")
    return (
      <ErrorBanner className="m-6" message={aiErrorText(state.error, locale)} />
    );
  if (state.status === "gone")
    return (
      <EmptyState
        icon={MessageSquareOff}
        title={t("ai.chat.gone")}
        action={
          <Button variant="outline" onClick={() => navigate("/chat")}>
            {t("ai.chat.new")}
          </Button>
        }
      />
    );

  const { chat } = state;
  const waiting = chat.items.some(
    (i) => i.type === "approval" && i.status === "pending",
  );
  const proposed = chat.items.some(
    (i) =>
      i.type === "tool" &&
      i.kind === "edit" &&
      i.status === "done" &&
      /(^|[\\/])proposals[\\/]/.test(i.detail),
  );
  return (
    <>
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          setAtEnd(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
        }}
      >
        <div
          className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-6 py-6"
          role="log"
          aria-label={chat.title}
          aria-busy={chat.running}
        >
          {chat.items.map((item) => (
            <ChatItem key={item.id} chatId={chat.id} item={item} />
          ))}
          {chat.running && !waiting ? (
            <p
              className="text-muted-foreground flex items-center gap-2 text-xs"
              role="status"
            >
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {t("ai.chat.working")}
            </p>
          ) : null}
          {proposed && !chat.running ? (
            <Button
              size="sm"
              variant="outline"
              className="justify-self-start"
              onClick={() => navigate("/help?section=ai")}
            >
              <ClipboardCheck aria-hidden /> {t("ai.chat.proposals")}
            </Button>
          ) : null}
        </div>
      </div>
      <div className="relative mx-auto w-full max-w-3xl px-6 pb-4">
        {atEnd ? null : (
          <Button
            size="icon"
            variant="outline"
            className="absolute -top-11 left-1/2 size-8 -translate-x-1/2 rounded-full"
            aria-label={t("ai.chat.latest")}
            title={t("ai.chat.latest")}
            onClick={toEnd}
          >
            <ArrowDown aria-hidden />
          </Button>
        )}
        <Composer
          chatId={chat.id}
          running={chat.running}
          providers={providers}
          options={
            picked ?? {
              providerId: chat.providerId,
              model: chat.model,
              effort: chat.effort,
              access: chat.access,
            }
          }
          draft={draft}
          onDraft={setDraft}
          onOptions={setPicked}
          onSent={() => {
            setPicked(null);
            setAtEnd(true);
          }}
        />
      </div>
    </>
  );
}
