import { useI18n } from "@apollo/kit";
import { SquarePen } from "lucide-react";
import { aiErrorText, useProviders } from "../../components/ai";
import { ErrorBanner } from "../../components/bits";
import { Link, useRouter } from "../../lib/router";
import { ChatListItem } from "./ChatListItem";
import { ChatSetup } from "./ChatSetup";
import { Conversation } from "./Conversation";
import { NewChat } from "./NewChat";
import { useChatList } from "./useChatList";

/** Chat with an AI tool that works inside the open vault. */
export function Chat({ chatId }: { chatId: string | null }) {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { providers, error } = useProviders();
  const { list, error: listError } = useChatList();
  const failed = error ?? listError;
  if (failed)
    return (
      <ErrorBanner className="m-6" message={aiErrorText(failed, locale)} />
    );
  if (!providers || !list) return null;
  const enabled = providers.filter((p) => p.enabled);
  const usable = enabled.some(
    (p) => p.status.state === "ready" || p.status.state === "error",
  );
  const checking = enabled.some(
    (p) => p.status.state === "checking" || p.status.state === "unchecked",
  );
  return (
    <div className="chat-layout">
      <aside className="chat-list">
        <Link
          to="/chat"
          className="hover:bg-accent flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium"
          aria-current={chatId ? undefined : "page"}
        >
          <SquarePen className="size-4" aria-hidden /> {t("ai.chat.new")}
        </Link>
        {list.chats.length > 0 ? (
          <ul
            aria-label={t("ai.chat.list")}
            className="grid grid-cols-[minmax(0,1fr)] gap-0.5"
          >
            {list.chats.map((chat) => (
              <ChatListItem
                key={chat.id}
                chat={chat}
                provider={providers.find((p) => p.id === chat.providerId)}
                selected={chat.id === chatId}
                onRemoved={() => navigate("/chat")}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground px-2 text-xs">
            {t("ai.chat.none")}
          </p>
        )}
      </aside>
      <section className="chat-main">
        {chatId ? (
          <Conversation key={chatId} chatId={chatId} providers={providers} />
        ) : usable || checking ? (
          <NewChat providers={providers} hasFolder={list.hasFolder} />
        ) : (
          <ChatSetup />
        )}
      </section>
    </div>
  );
}
