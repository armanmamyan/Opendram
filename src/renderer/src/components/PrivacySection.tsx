import { useI18n } from "@apollo/kit";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "./controls";
import { SectionTitle } from "./bits";
import { call } from "../lib/casp";
import { useApp } from "../lib/store";

/** Usage and error reports toggle; hidden when the build cannot send them. */
export function PrivacySection() {
  const { t } = useI18n();
  const { host, settings, setSettings } = useApp();
  if (!host?.telemetryAvailable) return null;
  const enabled = settings?.telemetry !== false;
  return (
    <section id="privacy">
      <SectionTitle>{t("settings.privacy")}</SectionTitle>
      <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
        <label className="flex items-start gap-2">
          <Checkbox
            checked={enabled}
            onCheckedChange={(v) => void setSettings({ telemetry: v === true })}
            className="mt-0.5"
          />
          <span className="font-medium">{t("settings.privacy.telemetry")}</span>
        </label>
        <p className="text-muted-foreground text-xs">
          {t("settings.privacy.hint")}
        </p>
        <p className="text-muted-foreground text-xs">
          {t("settings.privacy.off")}
        </p>
        {host.privacyUrl ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void call("host.openExternal", { url: host.privacyUrl! })
            }
          >
            <ExternalLink aria-hidden /> {t("settings.privacy.learnMore")}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
