import { useI18n } from "@apollo/kit";
import {
  DISBURSED_RAILS,
  PROVIDED_RAILS,
  SOURCES_OF_FUNDS,
  type CompanyAccount,
} from "@apollo/engine/schema";
import { fiatFlow, type DealFiatMethod } from "@apollo/engine/deal";
import { Input, SelectField, SelectOption } from "../../../components/controls";
import { DealEnumSelect } from "./DealEnumSelect";
import { enumLabel } from "../../../i18n";
import { TxSection } from "../form/TxSection";
import { DealField } from "./DealField";
import { fmtDealMoney } from "./deal-format";
import { fieldA11y, type DealFormApi } from "./deal-form";

/** Rails where the engine asks where the customer's money came from. */
const SOF_RAILS = new Set<string>(["bank_transfer", "cash_desk", "card"]);

/** Step 5: how the fiat side is paid. Crypto destinations sit on each row. */
export function DealSettlement({
  api,
  companyAccounts,
}: {
  api: DealFormApi;
  companyAccounts: CompanyAccount[];
}) {
  const { t } = useI18n();
  const { f, set, errFor, calc, locale } = api;
  const flowIn = fiatFlow(f.type) === "in";
  const methods: readonly DealFiatMethod[] = flowIn
    ? PROVIDED_RAILS
    : DISBURSED_RAILS;
  const expected = flowIn ? "company_account" : "customer_account";
  const methodErr = errFor("deal.fiat.method");
  const destErr = errFor("deal.fiat.destination");
  const accountErr = errFor("deal.fiat.accountRef");
  const railErr = errFor("deal.fiat.railRef");
  const sofErr = errFor("deal.fiat.sourceOfFunds");
  const sofTextErr = errFor("deal.fiat.sourceOfFundsText");
  const amount = calc.totals.fiatMinor;
  return (
    <TxSection
      step={5}
      title={t("deal.section.settlement")}
      hint={t("deal.section.settlementHint")}
    >
      <p className="text-muted-foreground col-span-full text-xs">
        {flowIn ? t("deal.fiatIn") : t("deal.fiatOut")}{" "}
        <span className="text-foreground num font-medium">
          {fmtDealMoney(amount, f.valuationCcy)}
        </span>
      </p>
      <DealField
        label={flowIn ? t("deal.fiatMethodIn") : t("deal.fiatMethodOut")}
        path="deal.fiat.method"
        error={methodErr}
        className="col-span-2"
      >
        <SelectField
          {...fieldA11y("deal.fiat.method", methodErr)}
          value={f.fiatMethod}
          onValueChange={(v) => set("fiatMethod", v as DealFiatMethod | "")}
          className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
        >
          <SelectOption value="">{t("deal.notSpecified")}</SelectOption>
          {methods.map((m) => (
            <SelectOption key={m} value={m}>
              {enumLabel(m, locale)}
            </SelectOption>
          ))}
        </SelectField>
      </DealField>
      <DealField
        label={t("deal.railRef")}
        path="deal.fiat.railRef"
        error={railErr}
        className="col-span-2"
      >
        <Input
          {...fieldA11y("deal.fiat.railRef", railErr)}
          value={f.fiatRailRef}
          onChange={(e) => set("fiatRailRef", e.target.value)}
          className="mono h-8"
          spellCheck={false}
        />
      </DealField>
      <DealField
        label={t("deal.fiatDestination")}
        path="deal.fiat.destination"
        error={destErr}
        className="col-span-2"
      >
        <SelectField
          {...fieldA11y("deal.fiat.destination", destErr)}
          value={f.fiatDestination}
          onValueChange={(v) => {
            set("fiatDestination", v as typeof expected | "");
            set("fiatAccountRef", "");
          }}
          className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
        >
          <SelectOption value="">{t("deal.notSpecified")}</SelectOption>
          <SelectOption value={expected}>
            {enumLabel(expected, locale)}
          </SelectOption>
        </SelectField>
      </DealField>
      {f.fiatDestination ? (
        <DealField
          label={
            f.fiatDestination === "company_account"
              ? t("deal.companyAccount")
              : t("deal.destAccount")
          }
          path="deal.fiat.accountRef"
          error={accountErr}
          hint={
            f.fiatDestination === "customer_account"
              ? t("deal.destAccountHint")
              : null
          }
          className="col-span-2"
        >
          {f.fiatDestination === "company_account" &&
          companyAccounts.length > 0 ? (
            <SelectField
              {...fieldA11y("deal.fiat.accountRef", accountErr)}
              value={f.fiatAccountRef}
              onValueChange={(v) => set("fiatAccountRef", v)}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              <SelectOption value="">{t("deal.pickAccount")}</SelectOption>
              {companyAccounts.map((a) => (
                <SelectOption key={a.id} value={a.id}>
                  {a.label || a.bank} · {a.account} · {a.ccy}
                </SelectOption>
              ))}
            </SelectField>
          ) : (
            <Input
              {...fieldA11y("deal.fiat.accountRef", accountErr)}
              value={f.fiatAccountRef}
              onChange={(e) => set("fiatAccountRef", e.target.value)}
              className="mono h-8"
              spellCheck={false}
            />
          )}
        </DealField>
      ) : (
        <div className="col-span-2" />
      )}
      {flowIn ? (
        <>
          <DealField
            label={
              SOF_RAILS.has(f.fiatMethod)
                ? t("deal.sourceOfFunds")
                : `${t("deal.sourceOfFunds")} (${t("common.optional")})`
            }
            path="deal.fiat.sourceOfFunds"
            error={sofErr}
            className="col-span-2"
          >
            <DealEnumSelect
              a11y={fieldA11y("deal.fiat.sourceOfFunds", sofErr)}
              value={f.sourceOfFunds}
              values={SOURCES_OF_FUNDS}
              onChange={(v) => set("sourceOfFunds", v)}
              emptyLabel={t("deal.notSpecified")}
            />
          </DealField>
          <DealField
            label={t("deal.sourceOfFundsText")}
            path="deal.fiat.sourceOfFundsText"
            error={sofTextErr}
            className="col-span-2"
          >
            <Input
              {...fieldA11y("deal.fiat.sourceOfFundsText", sofTextErr)}
              value={f.sourceOfFundsText}
              onChange={(e) => set("sourceOfFundsText", e.target.value)}
              className="h-8"
            />
          </DealField>
        </>
      ) : null}
    </TxSection>
  );
}
