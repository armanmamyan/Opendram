import { useApp } from "../../lib/store";
import { useI18n } from "@apollo/kit";
import { AML_STATUSES, DOC_TYPES } from "@apollo/engine/schema";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "../controls";
import { EnumSelect, Field, useLocale } from "../bits";
import {
  MANUAL_DECISIONS,
  manualNeedsReason,
  type ManualKycValue,
} from "./manual-kyc";

/** Spec §3.3 "Manual" step: the staff decision plus the document snapshot. */
export function ManualKycFields({
  value,
  onChange,
  idPrefix = "mk",
  showErrors,
}: {
  value: ManualKycValue;
  onChange: (v: ManualKycValue) => void;
  idPrefix?: string;
  showErrors?: boolean;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const operator = useApp().workspace?.profile.role === "operator";
  const set = <K extends keyof ManualKycValue>(k: K, v: ManualKycValue[K]) =>
    onChange({ ...value, [k]: v });
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t("kyc.manual.status")} htmlFor={id("status")}>
        <EnumSelect
          id={id("status")}
          value={value.kycStatus}
          values={operator ? ["pending", "need_docs"] : MANUAL_DECISIONS}
          onChange={(v) => v && set("kycStatus", v)}
          locale={locale}
        />
      </Field>
      {operator ? (
        <p className="text-muted-foreground self-end text-xs">
          {t("workspace.kycOperator")}
        </p>
      ) : (
        <Field label={t("kyc.manual.aml")} htmlFor={id("aml")}>
          <EnumSelect
            id={id("aml")}
            value={value.amlStatus}
            values={AML_STATUSES}
            onChange={(v) => v && set("amlStatus", v)}
            locale={locale}
          />
        </Field>
      )}
      <Field label={t("kyc.manual.docType")} htmlFor={id("docType")}>
        <EnumSelect
          id={id("docType")}
          value={value.docType}
          values={DOC_TYPES}
          onChange={(v) => v && set("docType", v)}
          locale={locale}
        />
      </Field>
      <Field label={t("kyc.manual.docCountry")} htmlFor={id("docCountry")}>
        <Input
          id={id("docCountry")}
          value={value.docCountry}
          maxLength={2}
          placeholder="AM"
          onChange={(e) => set("docCountry", e.target.value.toUpperCase())}
          className="mono h-8"
        />
      </Field>
      <Field label={t("kyc.manual.nameOnDoc")} htmlFor={id("nameOnDoc")}>
        <Input
          id={id("nameOnDoc")}
          value={value.nameOnDoc}
          onChange={(e) => set("nameOnDoc", e.target.value)}
          className="h-8"
        />
      </Field>
      <Field label={t("kyc.manual.dobOnDoc")} htmlFor={id("dobOnDoc")}>
        <Input
          id={id("dobOnDoc")}
          type="date"
          value={value.dobOnDoc}
          onChange={(e) => set("dobOnDoc", e.target.value)}
          className="h-8"
        />
      </Field>
      <Field label={t("kyc.manual.docValidUntil")} htmlFor={id("validUntil")}>
        <Input
          id={id("validUntil")}
          type="date"
          value={value.docValidUntil}
          onChange={(e) => set("docValidUntil", e.target.value)}
          className="h-8"
        />
      </Field>
      <Field
        className="col-span-2"
        label={t("kyc.manual.reason")}
        htmlFor={id("reason")}
        hint={t("kyc.manual.reasonHint")}
        error={
          showErrors && manualNeedsReason(value)
            ? t("kyc.manual.reasonHint")
            : null
        }
      >
        <Textarea
          id={id("reason")}
          value={value.reasonText}
          rows={2}
          onChange={(e) => set("reasonText", e.target.value)}
          aria-invalid={Boolean(showErrors && manualNeedsReason(value))}
        />
      </Field>
    </div>
  );
}
