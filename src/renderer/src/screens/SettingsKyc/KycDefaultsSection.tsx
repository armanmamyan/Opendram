import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { KYC_METHODS, type KycMethod } from "@apollo/engine/schema";
import { call } from "../../lib/casp";
import { enumLabel } from "../../i18n";
import {
  ErrorBanner,
  SectionTitle,
  failureOf,
  useLocale,
} from "../../components/bits";
import { sumsubActive, useKycConfig } from "../../components/kyc";
import type { EngineFailure } from "@apollo/engine/protocol";

/** Settings → Defaults: default_kyc_method (spec §6.2, §7.9 step 2). */
export function KycDefaultsSection() {
  const { t } = useI18n();
  const locale = useLocale();
  const { data: cfg, reload } = useKycConfig();
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const connected = sumsubActive(cfg);

  async function choose(method: KycMethod) {
    setFailure(null);
    try {
      await call("kyc.config.setDefault", { method });
      reload();
    } catch (err) {
      setFailure(failureOf(err));
    }
  }

  return (
    <section id="kyc-default" data-tour="kyc-default-method">
      <SectionTitle>{t("settings.kyc.default.title")}</SectionTitle>
      <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
        <p className="text-muted-foreground text-xs">
          {t("settings.kyc.default.hint")}
        </p>
        <ErrorBanner failure={failure} />
        <div
          role="radiogroup"
          aria-label={t("settings.kyc.default.title")}
          className="grid gap-2 sm:grid-cols-3"
        >
          {KYC_METHODS.map((m) => {
            const disabled = m === "sumsub" && !connected;
            const selected = cfg?.defaultMethod === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                title={
                  disabled
                    ? t("settings.kyc.default.sumsubDisabled")
                    : undefined
                }
                onClick={() => void choose(m)}
                className="border-border aria-checked:border-primary aria-checked:bg-primary/5 rounded-md border p-3 text-left disabled:opacity-50"
              >
                <span className="block text-sm font-medium">
                  {enumLabel(m, locale)}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {disabled
                    ? t("settings.kyc.default.sumsubDisabled")
                    : t(`kyc.method.${m}.hint`)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
