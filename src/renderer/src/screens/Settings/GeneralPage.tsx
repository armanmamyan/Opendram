import { useI18n, type Locale } from "@apollo/kit";
import { SectionTitle } from "../../components/bits";
import { SelectField, SelectOption } from "../../components/controls";
import { PrivacySection } from "../../components/PrivacySection";
import { call } from "../../lib/casp";
import { useApp } from "../../lib/store";

/** Settings → General: how the app looks and reads on this computer. */
export function GeneralPage() {
  const { t, locale } = useI18n();
  const { vault, workspace, settings, setSettings, refreshVault } = useApp();

  async function changeLocale(l: Locale) {
    await setSettings({ locale: l });
    if (vault && !workspace) {
      await call("org.update", { locale: l });
      await refreshVault();
    }
  }

  return (
    <>
      <section id="appearance">
        <SectionTitle>{t("settings.appearance")}</SectionTitle>
        <p className="text-muted-foreground">{t("desktop.themeHint")}</p>
        <div
          className="theme-options"
          role="group"
          aria-label={t("settings.appearance")}
        >
          {(["light", "dark", "system"] as const).map((th) => (
            <button
              key={th}
              aria-pressed={(settings?.theme ?? "system") === th}
              onClick={() => void setSettings({ theme: th })}
            >
              {t(`settings.theme.${th}`)}
            </button>
          ))}
        </div>
      </section>
      <section id="language">
        <SectionTitle>{t("settings.org.locale")}</SectionTitle>
        <SelectField
          value={locale}
          onValueChange={(value) => void changeLocale(value as Locale)}
          aria-label={t("settings.org.locale")}
          className="border-input bg-background h-8 w-56 rounded-md border px-2 text-sm"
        >
          <SelectOption value="hy">Հայերեն</SelectOption>
          <SelectOption value="ru">Русский</SelectOption>
          <SelectOption value="en">English</SelectOption>
        </SelectField>
      </section>
      <PrivacySection />
    </>
  );
}
