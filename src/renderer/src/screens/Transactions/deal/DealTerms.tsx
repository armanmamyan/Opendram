import { useI18n } from "@apollo/kit";
import {
  DEAL_TYPES,
  DEAL_VALUATION_CCYS,
  type DealType,
  type DealValuationCcy,
} from "@apollo/engine/deal";
import { Input } from "../../../components/controls";
import { enumLabel } from "../../../i18n";
import { TxSection } from "../form/TxSection";
import { DealChoice } from "./DealChoice";
import { DealField } from "./DealField";
import { fieldA11y, fieldDomId, type DealFormApi } from "./deal-form";

/** Step 2: id, type, valuation currency and dates. */
export function DealTerms({
  api,
  lockType,
  onType,
  valuationCcys,
}: {
  api: DealFormApi;
  /** An adjustment keeps the type of the row it corrects. */
  lockType: boolean;
  onType: (type: DealType) => void;
  /** From pack.rules.economics.valuationCcys when set. */
  valuationCcys?: readonly string[];
}) {
  const { t } = useI18n();
  const { f, set, errFor, locale } = api;
  const ccys: readonly DealValuationCcy[] =
    valuationCcys && valuationCcys.length > 0
      ? (valuationCcys.filter((c): c is DealValuationCcy =>
          (DEAL_VALUATION_CCYS as readonly string[]).includes(c),
        ) as DealValuationCcy[])
      : DEAL_VALUATION_CCYS;
  const bookedErr = errFor("bookedAt");
  const dueErr = errFor("deal.dueAt");
  const endedErr = errFor("endedAt");
  return (
    <TxSection
      step={2}
      title={t("deal.section.terms")}
      hint={t("deal.section.termsHint")}
    >
      <DealField label={t("deal.txId")} path="txId" className="col-span-2">
        <Input
          id={fieldDomId("txId")}
          aria-labelledby={`${fieldDomId("txId")}-label`}
          value={f.txId}
          readOnly
          className="mono bg-muted/40 h-8 text-xs"
          onFocus={(e) => e.currentTarget.select()}
        />
      </DealField>
      <DealField
        label={t("deal.valuationCcy")}
        path="deal.valuationCcy"
        className="col-span-2"
      >
        <DealChoice
          id={fieldDomId("deal.valuationCcy")}
          label={t("deal.valuationCcy")}
          value={f.valuationCcy}
          options={ccys.map((c) => ({ value: c, label: c }))}
          onChange={(v) => set("valuationCcy", v)}
        />
      </DealField>
      <DealField
        label={t("deal.type")}
        path="deal.type"
        className="col-span-full"
      >
        <DealChoice
          id={fieldDomId("deal.type")}
          label={t("deal.type")}
          value={f.type}
          options={DEAL_TYPES.map((v) => ({
            value: v,
            label: enumLabel(v, locale),
          }))}
          onChange={onType}
          disabled={lockType}
        />
      </DealField>
      <DealField
        label={t("deal.bookedAt")}
        path="bookedAt"
        error={bookedErr}
        className="col-span-2"
      >
        <Input
          {...fieldA11y("bookedAt", bookedErr)}
          type="datetime-local"
          value={f.bookedAt}
          onChange={(e) => set("bookedAt", e.target.value)}
          className="num h-8"
          required
        />
      </DealField>
      <DealField
        label={t("deal.dueAt")}
        path="deal.dueAt"
        error={dueErr}
        className="col-span-2"
      >
        <Input
          {...fieldA11y("deal.dueAt", dueErr)}
          type="datetime-local"
          value={f.dueAt}
          onChange={(e) => set("dueAt", e.target.value)}
          className="num h-8"
        />
      </DealField>
      <DealField
        label={t("deal.endedAt")}
        path="endedAt"
        error={endedErr}
        className="col-span-2"
      >
        <Input
          {...fieldA11y("endedAt", endedErr)}
          type="datetime-local"
          value={f.endedAt}
          onChange={(e) => set("endedAt", e.target.value)}
          className="num h-8"
        />
      </DealField>
    </TxSection>
  );
}
