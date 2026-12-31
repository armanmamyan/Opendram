import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { aiDriver, type AiProvider } from "../../../../shared/ai";
import { ProviderIcon } from "../../components/ai";
import { ConfirmDialog } from "../../components/bits";
import { call } from "../../lib/casp";
import { AccentPicker } from "./AccentPicker";
import { ProviderAccount } from "./ProviderAccount";
import { ProviderEnv } from "./ProviderEnv";
import { TextSetting } from "./TextSetting";
import { runtimeFields } from "./runtime-fields";
import { useSaveProvider } from "./useSaveProvider";

/** Everything about the selected provider. */
export function ProviderDetail({
  provider,
  onList,
}: {
  provider: AiProvider;
  onList: (list: AiProvider[]) => void;
}) {
  const { t } = useI18n();
  const [removing, setRemoving] = useState(false);
  const save = useSaveProvider(provider, onList);
  return (
    <div className="grid min-w-0 content-start gap-6 p-5">
      <header className="flex items-center gap-3">
        <ProviderIcon driver={provider.driver} className="size-6" />
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{provider.label}</h2>
          <p className="text-muted-foreground font-mono text-xs">
            {[aiDriver(provider.driver).label, provider.status.version]
              .filter(Boolean)
              .join(" ")}
          </p>
        </div>
      </header>
      <ProviderAccount provider={provider} onList={onList} />
      <TextSetting
        label={t("ai.field.label")}
        value={provider.label}
        required
        onSave={(label) => save({ label })}
        after={
          <AccentPicker
            value={provider.accent}
            onChange={(accent) => void save({ accent })}
          />
        }
      />
      <div className="grid gap-4 border-t pt-5">
        <h3 className="text-sm font-semibold">{t("ai.runtime")}</h3>
        {runtimeFields(provider.driver, t).map((field) => (
          <TextSetting
            key={field.key}
            mono
            label={field.label}
            hint={field.hint}
            placeholder={field.placeholder}
            value={provider[field.key]}
            onSave={(value) => save({ [field.key]: value })}
          />
        ))}
      </div>
      <div className="grid gap-4 border-t pt-5">
        <h3 className="text-sm font-semibold">{t("ai.env")}</h3>
        <ProviderEnv env={provider.env} onSave={(env) => save({ env })} />
      </div>
      <div className="border-t pt-5">
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive -ml-3"
          onClick={() => setRemoving(true)}
        >
          {t("ai.providers.remove")}
        </Button>
      </div>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={t("ai.providers.removeTitle", { name: provider.label })}
        body={t("ai.providers.removeBody")}
        confirmLabel={t("ai.providers.remove")}
        destructive
        onConfirm={async () =>
          onList(await call("ai.providers.remove", { id: provider.id }))
        }
      />
    </div>
  );
}
