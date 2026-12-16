import { useI18n } from "@apollo/kit";
import type { KycConfig, KycMethod } from "@apollo/engine/schema";
import { enumLabel } from "../../i18n";
import { useLocale } from "../bits";
import { ManualKycFields } from "./ManualKycFields";
import { SumsubRecap } from "./SumsubRecap";
import type { ManualKycValue } from "./manual-kyc";

/**
 * The KYC half of "New user". No method picker: the vault default decides,
 * and the dialog footer offers the two fallbacks (spec §6.2, §7.9).
 */
export function NewUserKycSection({
  method,
  config,
  manual,
  onManualChange,
  email,
  phone,
  showErrors,
}: {
  method: KycMethod;
  config: KycConfig | null;
  manual: ManualKycValue;
  onManualChange: (v: ManualKycValue) => void;
  email?: string;
  phone?: string;
  showErrors?: boolean;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  return (
    <section
      className="border-border bg-muted/30 space-y-3 rounded-md border p-3"
      aria-labelledby="new-user-kyc"
    >
      <div className="flex items-baseline gap-2">
        <h3 id="new-user-kyc" className="text-sm font-medium">
          {t("kyc.new.section")} · {enumLabel(method, locale)}
        </h3>
        <p className="text-muted-foreground text-xs">
          {t(`kyc.method.${method}.hint`)}
        </p>
      </div>
      {method === "sumsub" && config?.sumsub ? (
        <SumsubRecap connection={config.sumsub} email={email} phone={phone} />
      ) : method === "manual" ? (
        <ManualKycFields
          value={manual}
          onChange={onManualChange}
          idPrefix="nu-kyc"
          showErrors={showErrors}
        />
      ) : (
        <p className="text-muted-foreground text-xs">{t("kyc.new.skipNote")}</p>
      )}
    </section>
  );
}
