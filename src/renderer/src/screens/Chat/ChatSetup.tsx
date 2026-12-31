import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { ProviderIcon } from "../../components/ai";
import { useRouter } from "../../lib/router";

/** Shown while no provider can answer. */
export function ChatSetup() {
  const { t } = useI18n();
  const { navigate } = useRouter();
  return (
    <div className="m-auto grid max-w-md justify-items-center gap-4 px-6 text-center">
      <div className="text-muted-foreground flex gap-4">
        <ProviderIcon driver="codex" className="size-7" />
        <ProviderIcon driver="claude" className="size-7" />
        <ProviderIcon driver="cursor" className="size-7" />
      </div>
      <h1 className="text-xl font-semibold">{t("ai.chat.setup")}</h1>
      <p className="text-muted-foreground text-sm">{t("ai.chat.setupHint")}</p>
      <Button onClick={() => navigate("/settings/providers")}>
        {t("ai.chat.setupAction")}
      </Button>
    </div>
  );
}
