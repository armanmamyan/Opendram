import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { cn } from "@apollo/ui";
import { Loader2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AiChatMeta, AiProvider } from "../../../../shared/ai";
import { ProviderIcon } from "../../components/ai";
import { ConfirmDialog } from "../../components/bits";
import { Input } from "../../components/controls";
import { call } from "../../lib/casp";
import { Link } from "../../lib/router";

export function ChatListItem({
  chat,
  provider,
  selected,
  onRemoved,
}: {
  chat: AiChatMeta;
  provider: AiProvider | undefined;
  selected: boolean;
  onRemoved: () => void;
}) {
  const { t } = useI18n();
  const [dialog, setDialog] = useState<"rename" | "remove" | null>(null);
  const [title, setTitle] = useState(chat.title);
  const close = (open: boolean) => !open && setDialog(null);
  return (
    <li
      className={cn(
        "group relative flex items-center gap-2 rounded-md pr-1 pl-2",
        selected ? "bg-accent" : "hover:bg-accent/60",
      )}
    >
      {chat.running ? (
        <Loader2
          className="size-3.5 shrink-0 animate-spin"
          aria-label={t("ai.chat.running")}
        />
      ) : provider ? (
        <ProviderIcon
          driver={provider.driver}
          accent={provider.accent}
          className="text-muted-foreground size-3.5"
        />
      ) : null}
      <Link
        to={`/chat/${chat.id}`}
        className="min-w-0 flex-1 truncate py-2 text-sm"
        aria-current={selected ? "page" : undefined}
        title={chat.title}
      >
        {chat.title}
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground flex size-6 shrink-0 cursor-pointer items-center justify-center rounded opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
            aria-label={t("ai.chat.options", { name: chat.title })}
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              setTitle(chat.title);
              setDialog("rename");
            }}
          >
            {t("ai.chat.rename")}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive"
            onSelect={() => setDialog("remove")}
          >
            {t("ai.chat.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={dialog === "rename"}
        onOpenChange={close}
        title={t("ai.chat.rename")}
        confirmLabel={t("common.save")}
        onConfirm={() => call("ai.chats.rename", { id: chat.id, title })}
      >
        <Input
          autoFocus
          value={title}
          maxLength={120}
          aria-label={t("ai.chat.title")}
          onChange={(e) => setTitle(e.target.value)}
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={close}
        title={t("ai.chat.deleteTitle", { name: chat.title })}
        body={t("ai.chat.deleteBody")}
        confirmLabel={t("ai.chat.delete")}
        destructive
        onConfirm={async () => {
          await call("ai.chats.remove", { id: chat.id });
          if (selected) onRemoved();
        }}
      />
    </li>
  );
}
