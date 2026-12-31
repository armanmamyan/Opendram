import { useI18n } from "@apollo/kit";
import { cn } from "@apollo/ui";
import { Switch } from "@/components/ui/switch";
import type { AiProvider } from "../../../../shared/ai";
import { ProviderIcon, statusText } from "../../components/ai";
import { useSaveProvider } from "./useSaveProvider";

/** One provider in the list: mark, name, version, state and on/off switch. */
export function ProviderRow({
  provider,
  selected,
  onSelect,
  onList,
}: {
  provider: AiProvider;
  selected: boolean;
  onSelect: () => void;
  onList: (list: AiProvider[]) => void;
}) {
  const { t } = useI18n();
  const save = useSaveProvider(provider, onList);
  const status = statusText(provider, t);
  return (
    <li
      className={cn(
        "relative flex items-center gap-3 border-b px-4 py-3",
        selected ? "bg-accent" : "hover:bg-accent/50",
      )}
    >
      <button
        type="button"
        className="focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded text-left after:absolute after:inset-0 focus-visible:ring-2 focus-visible:outline-none"
        aria-current={selected ? "true" : undefined}
        onClick={onSelect}
      >
        <ProviderIcon
          driver={provider.driver}
          accent={provider.accent}
          className="mt-0.5"
        />
        <span className="min-w-0">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-medium">
              {provider.label}
            </span>
            {provider.status.version ? (
              <span className="text-muted-foreground truncate font-mono text-xs">
                {provider.status.version}
              </span>
            ) : null}
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            {status.tone === "bad" ? (
              <span
                className="bg-destructive size-1.5 shrink-0 rounded-full"
                aria-hidden
              />
            ) : null}
            <span className="truncate">{status.text}</span>
          </span>
        </span>
      </button>
      <Switch
        className="relative z-10 data-[state=checked]:bg-blue-500"
        checked={provider.enabled}
        aria-label={t("ai.providers.enable", { name: provider.label })}
        onCheckedChange={(enabled) => void save({ enabled })}
      />
    </li>
  );
}
