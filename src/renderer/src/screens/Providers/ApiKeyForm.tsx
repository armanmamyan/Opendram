import { useId, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AiProvider } from "../../../../shared/ai";
import { aiErrorText } from "../../components/ai";
import { Input } from "../../components/controls";
import { call } from "../../lib/casp";

/** Signs in with a key instead of an account. The key is never shown again. */
export function ApiKeyForm({
  provider,
  onList,
  onClose,
}: {
  provider: AiProvider;
  onList: (list: AiProvider[]) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const [key, setKey] = useState("");
  const [busy, startTransition] = useTransition();
  return (
    <form
      className="grid gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          try {
            onList(await call("ai.auth.apiKey", { id: provider.id, key }));
            onClose();
          } catch (err) {
            toast.error(aiErrorText(err, locale));
          }
        });
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        {t("ai.key.label")}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          type="password"
          autoFocus
          required
          autoComplete="off"
          aria-describedby={`${id}-hint`}
          className="min-w-48 flex-1 font-mono text-xs"
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <Button type="submit" disabled={busy || !key.trim()}>
          {t("ai.key.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-muted-foreground text-xs">
        {/* Codex files the key in its own auth.json. */}
        {provider.driver === "codex"
          ? t("ai.key.hintTool", { name: provider.label })
          : t("ai.key.hint")}
      </p>
    </form>
  );
}
