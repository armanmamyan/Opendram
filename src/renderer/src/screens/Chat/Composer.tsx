import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import { ArrowUp, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AI_ACCESS,
  aiDriver,
  type AiAccess,
  type AiChatOptions,
  type AiProvider,
} from "../../../../shared/ai";
import { ProviderIcon, aiErrorText, statusText } from "../../components/ai";
import { call } from "../../lib/casp";
import { OptionMenu } from "./OptionMenu";
import { rememberOptions } from "./chat-options";

/** The message box, with who answers and what they may touch under it. */
export function Composer({
  chatId,
  running,
  providers,
  options,
  draft,
  onDraft,
  onOptions,
  onSent,
}: {
  chatId: string | null;
  running: boolean;
  providers: AiProvider[];
  options: AiChatOptions;
  draft: string;
  onDraft: (text: string) => void;
  onOptions: (options: AiChatOptions) => void;
  onSent: (chatId: string) => void;
}) {
  const { t, locale } = useI18n();
  const box = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState(false);
  const enabled = providers.filter((p) => p.enabled);
  const provider = enabled.find((p) => p.id === options.providerId);
  const models = provider?.status.models ?? [];
  const model =
    models.find((m) => m.id === options.model) ??
    models.find((m) => m.isDefault);
  const efforts = model?.efforts ?? [];
  const info = provider && aiDriver(provider.driver);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [draft]);
  useEffect(() => box.current?.focus(), [chatId]);

  const choose = (patch: Partial<AiChatOptions>) => {
    const next = { ...options, ...patch };
    rememberOptions(next);
    onOptions(next);
  };

  async function send() {
    const text = draft.trim();
    if (!text || running || sending || !provider) return;
    setSending(true);
    try {
      const chat = await call("ai.chats.send", { id: chatId, text, options });
      onDraft("");
      onSent(chat.id);
    } catch (err) {
      toast.error(aiErrorText(err, locale));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-1.5">
      <form
        className="bg-background focus-within:border-muted-foreground rounded-xl border shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={box}
          rows={2}
          value={draft}
          aria-label={t("ai.chat.message")}
          placeholder={t("ai.chat.placeholder")}
          className="chat-input placeholder:text-muted-foreground block w-full resize-none bg-transparent px-4 pt-3 pb-1 text-sm outline-none"
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter also confirms a word in some input methods.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
              return;
            e.preventDefault();
            void send();
          }}
        />
        <div className="flex items-center gap-1 px-2 pb-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            <OptionMenu
              label={t("ai.chat.provider")}
              value={provider?.id ?? ""}
              options={enabled.map((p) => ({
                value: p.id,
                label: p.label,
                hint: statusText(p, t).text,
                icon: <ProviderIcon driver={p.driver} accent={p.accent} />,
              }))}
              onChange={(providerId) =>
                choose({ providerId, model: null, effort: null })
              }
            />
            {models.length > 0 ? (
              <OptionMenu
                label={t("ai.chat.model")}
                value={options.model ?? ""}
                options={[
                  { value: "", label: t("ai.chat.modelDefault") },
                  ...models
                    // Claude lists its own "default" entry.
                    .filter((m) => m.id !== "default")
                    .map((m) => ({ value: m.id, label: m.name })),
                ]}
                onChange={(id) => choose({ model: id || null, effort: null })}
              />
            ) : null}
            {efforts.length > 0 ? (
              <OptionMenu
                label={t("ai.chat.effort")}
                value={options.effort ?? ""}
                options={[
                  { value: "", label: t("ai.chat.effortDefault") },
                  ...efforts.map((e) => ({ value: e, label: e })),
                ]}
                onChange={(effort) => choose({ effort: effort || null })}
              />
            ) : null}
            <OptionMenu
              label={t("ai.chat.access")}
              value={options.access}
              options={AI_ACCESS.map((a) => ({
                value: a,
                label: t(`ai.access.${a}`),
                hint: t(`ai.access.${a}.hint`),
              }))}
              onChange={(access) => choose({ access: access as AiAccess })}
            />
          </div>
          {running && chatId ? (
            <Button
              type="button"
              size="icon"
              className="size-8 rounded-full"
              aria-label={t("ai.chat.stop")}
              title={t("ai.chat.stop")}
              onClick={() =>
                void call("ai.chats.stop", { id: chatId }).catch(
                  (err: unknown) => toast.error(aiErrorText(err, locale)),
                )
              }
            >
              <Square className="size-3! fill-current" aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              className="size-8 rounded-full"
              disabled={!draft.trim() || sending || !provider}
              aria-label={t("ai.chat.send")}
              title={t("ai.chat.send")}
            >
              <ArrowUp aria-hidden />
            </Button>
          )}
        </div>
      </form>
      {info ? (
        <p className="text-muted-foreground px-2 text-center text-xs">
          {options.access === "ask" && !info.canAsk
            ? `${t("ai.access.askReadOnly", { name: info.label })} `
            : null}
          {t("ai.chat.privacy", { account: info.account })}
        </p>
      ) : null}
    </div>
  );
}
