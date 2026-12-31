import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { cn } from "@apollo/ui";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { aiErrorText, useProviders } from "../../components/ai";
import { ErrorBanner } from "../../components/bits";
import { call } from "../../lib/casp";
import { AddProviderDialog } from "./AddProviderDialog";
import { ProviderDetail } from "./ProviderDetail";
import { ProviderRow } from "./ProviderRow";

/** Settings → Providers: the AI accounts chat can use. */
export function ProvidersPage() {
  const { t, locale } = useI18n();
  const { providers, error, set } = useProviders();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  if (error) return <ErrorBanner message={aiErrorText(error, locale)} />;
  if (!providers) return null;

  const selected =
    providers.find((p) => p.id === selectedId) ?? providers[0] ?? null;
  const checking = providers.some(
    (p) => p.enabled && p.status.state === "checking",
  );
  const checkedAt = providers
    .map((p) => p.status.checkedAt)
    .filter((at) => at !== null)
    .sort()
    .at(-1);

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          className="mr-auto"
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden /> {t("ai.providers.add")}
        </Button>
        <span className="text-muted-foreground text-xs" role="status">
          {checking
            ? t("ai.providers.checking")
            : checkedAt
              ? t("ai.providers.checked", {
                  time: new Date(checkedAt).toLocaleTimeString(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                })
              : null}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={checking}
          onClick={() =>
            void call("ai.providers.refresh").then(set, (err: unknown) =>
              toast.error(aiErrorText(err, locale)),
            )
          }
        >
          <RefreshCw className={cn(checking && "animate-spin")} aria-hidden />
          {t("ai.providers.check")}
        </Button>
      </div>
      <div className="providers-card">
        <div className="providers-list">
          <ul aria-label={t("ai.providers.list")}>
            {providers.map((provider) => (
              <ProviderRow
                key={provider.id}
                provider={provider}
                selected={provider.id === selected?.id}
                onSelect={() => setSelectedId(provider.id)}
                onList={set}
              />
            ))}
          </ul>
          <button
            type="button"
            className="text-muted-foreground hover:bg-accent/50 hover:text-foreground flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-sm"
            onClick={() => setAdding(true)}
          >
            <Plus className="size-4" aria-hidden /> {t("ai.providers.add")}
          </button>
        </div>
        {selected ? (
          <ProviderDetail key={selected.id} provider={selected} onList={set} />
        ) : (
          <p className="text-muted-foreground p-5 text-sm">
            {t("ai.providers.none")}
          </p>
        )}
      </div>
      {adding ? (
        <AddProviderDialog
          providers={providers}
          onList={set}
          onAdded={setSelectedId}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </div>
  );
}
