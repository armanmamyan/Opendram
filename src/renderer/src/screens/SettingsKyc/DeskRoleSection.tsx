import { useI18n } from "@apollo/kit";
import { DESK_ROLES } from "@apollo/engine/schema";
import { enumLabel } from "../../i18n";
import { useApp } from "../../lib/store";
import { SectionTitle, useLocale } from "../../components/bits";

/** Per-install desk role; main stamps it on KYC events and bookings. */
export function DeskRoleSection() {
  const { t } = useI18n();
  const locale = useLocale();
  const { settings, setSettings } = useApp();
  const role = settings?.deskRole ?? "owner";
  return (
    <section id="desk-role" data-tour="desk-role">
      <SectionTitle>{t("settings.kyc.role.title")}</SectionTitle>
      <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
        <p className="text-muted-foreground text-xs">
          {t("settings.kyc.role.hint")}
        </p>
        <div
          className="theme-options"
          role="radiogroup"
          aria-label={t("settings.kyc.role.title")}
        >
          {DESK_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              aria-pressed={role === r}
              onClick={() => void setSettings({ deskRole: r })}
            >
              {enumLabel(r, locale)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
