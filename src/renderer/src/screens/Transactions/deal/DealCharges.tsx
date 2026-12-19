import { useI18n } from "@apollo/kit";
import { COMMISSION_MODES } from "@apollo/engine/deal";
import { Input } from "../../../components/controls";
import { enumLabel } from "../../../i18n";
import { TxSection } from "../form/TxSection";
import { DealChoice } from "./DealChoice";
import { DealField } from "./DealField";
import { fmtBps, fmtDealMoney } from "./deal-format";
import { fieldA11y, fieldDomId, type DealFormApi } from "./deal-form";

/** Step 4: reimbursements, company commission and VAT. */
export function DealCharges({
  api,
  defaultVatRateBps,
}: {
  api: DealFormApi;
  defaultVatRateBps: number;
}) {
  const { t } = useI18n();
  const { f, set, errFor, calc, locale } = api;
  const ccy = f.valuationCcy;
  const moneyField = (
    k: "exchangeCommission" | "networkCommission" | "otherExpenses",
    path: string,
    label: string,
  ) => {
    const err = errFor(path);
    return (
      <DealField alignLabel label={label} path={path} error={err}>
        <Input
          {...fieldA11y(path, err)}
          inputMode="decimal"
          value={f[k]}
          onChange={(e) => set(k, e.target.value)}
          className="num h-8"
          placeholder="0.00"
        />
      </DealField>
    );
  };
  const commissionPath = "deal.charges.companyCommission.input";
  const commissionErr = errFor(commissionPath);
  const descErr = errFor("deal.charges.otherExpensesDescription");
  const vatErr = errFor("deal.charges.vatRateBps");
  const base = calc.totals.commissionBaseMinor;
  return (
    <TxSection
      step={4}
      title={t("deal.section.charges")}
      hint={t("deal.section.chargesHint")}
    >
      {moneyField(
        "exchangeCommission",
        "deal.charges.exchangeCommissionMinor",
        t("deal.exchangeCommission", { ccy }),
      )}
      {moneyField(
        "networkCommission",
        "deal.charges.networkCommissionMinor",
        t("deal.networkCommission", { ccy }),
      )}
      {moneyField(
        "otherExpenses",
        "deal.charges.otherExpensesMinor",
        t("deal.otherExpenses", { ccy }),
      )}
      <DealField
        alignLabel
        label={t("deal.otherExpensesDescription")}
        path="deal.charges.otherExpensesDescription"
        error={descErr}
      >
        <Input
          {...fieldA11y("deal.charges.otherExpensesDescription", descErr)}
          value={f.otherExpensesDescription}
          onChange={(e) => set("otherExpensesDescription", e.target.value)}
          className="h-8"
        />
      </DealField>
      <DealField
        alignLabel
        label={t("deal.commissionMode")}
        path="deal.charges.companyCommission.mode"
        className="col-span-2"
      >
        <DealChoice
          id={fieldDomId("deal.charges.companyCommission.mode")}
          label={t("deal.commissionMode")}
          value={f.commissionMode}
          options={COMMISSION_MODES.map((m) => ({
            value: m,
            label: enumLabel(m, locale),
          }))}
          onChange={(m) => set("commissionMode", m)}
        />
      </DealField>
      <DealField
        alignLabel
        label={
          f.commissionMode === "percent"
            ? t("deal.companyCommissionPercent")
            : t("deal.companyCommission", { ccy })
        }
        path={commissionPath}
        error={commissionErr}
      >
        <Input
          {...fieldA11y(commissionPath, commissionErr)}
          inputMode="decimal"
          value={f.commissionInput}
          onChange={(e) => set("commissionInput", e.target.value)}
          className="num h-8"
          placeholder="0"
        />
      </DealField>
      <DealField
        alignLabel
        label={t("deal.vatRate")}
        path="deal.charges.vatRateBps"
        error={vatErr}
      >
        <Input
          {...fieldA11y("deal.charges.vatRateBps", vatErr)}
          inputMode="decimal"
          value={f.vatRate}
          onChange={(e) => set("vatRate", e.target.value)}
          className="num h-8"
          placeholder={fmtBps(defaultVatRateBps)}
        />
      </DealField>
    </TxSection>
  );
}
