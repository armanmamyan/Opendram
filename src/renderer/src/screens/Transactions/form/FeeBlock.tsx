import { useI18n } from "@apollo/kit";
import { FEE_SIDES, FEE_TYPES } from "@apollo/engine/schema";
import { Checkbox, Input } from "../../../components/controls";
import { EnumSelect, Field } from "../../../components/bits";
import type { TxFormApi } from "./tx-form";

/** Service fee and VAT block. */
export function FeeBlock({ api }: { api: TxFormApi }) {
  const { t } = useI18n();
  const { f, set, errFor, locale } = api;
  return (
    <>
      <p className="text-muted-foreground col-span-full text-xs font-medium">
        {t("tx.form.feeBlock")}
      </p>
      <Field
        label={t("tx.form.feeType")}
        htmlFor="tf-fee-type"
        error={errFor("feeType")}
      >
        <EnumSelect
          id="tf-fee-type"
          value={f.feeType}
          values={FEE_TYPES}
          allowEmpty
          onChange={(v) => set("feeType", v)}
          locale={locale}
        />
      </Field>
      <Field
        label={t("tx.form.asset")}
        htmlFor="tf-fee-asset"
        error={errFor("feeAsset")}
      >
        <Input
          id="tf-fee-asset"
          value={f.feeAsset}
          onChange={(e) => set("feeAsset", e.target.value)}
          className="mono h-8"
        />
      </Field>
      <Field
        label={t("tx.form.amount")}
        htmlFor="tf-fee-amt"
        error={errFor("feeAmountMinor")}
      >
        <Input
          id="tf-fee-amt"
          inputMode="decimal"
          value={f.feeAmount}
          onChange={(e) => set("feeAmount", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field
        label={t("tx.form.decimals")}
        htmlFor="tf-fee-dec"
        error={errFor("feeDecimals")}
      >
        <Input
          id="tf-fee-dec"
          inputMode="numeric"
          value={f.feeDecimals}
          onChange={(e) => set("feeDecimals", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field
        label={t("tx.form.feeSide")}
        htmlFor="tf-fee-side"
        error={errFor("feeSide")}
      >
        <EnumSelect
          id="tf-fee-side"
          value={f.feeSide}
          values={FEE_SIDES}
          allowEmpty
          onChange={(v) => set("feeSide", v)}
          locale={locale}
        />
      </Field>
      <Field
        label={t("tx.form.vatRate")}
        htmlFor="tf-vat-bps"
        error={errFor("vatRateBps")}
      >
        <Input
          id="tf-vat-bps"
          inputMode="numeric"
          value={f.vatRateBps}
          onChange={(e) => set("vatRateBps", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field
        label={t("tx.form.vatAmount")}
        htmlFor="tf-vat-amt"
        error={errFor("vatAmountMinor")}
      >
        <Input
          id="tf-vat-amt"
          inputMode="decimal"
          value={f.vatAmount}
          onChange={(e) => set("vatAmount", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field label={t("tx.form.feeQuote")} htmlFor="tf-fee-quote">
        <Input
          id="tf-fee-quote"
          value={f.feeQuoteId}
          onChange={(e) => set("feeQuoteId", e.target.value)}
          className="mono h-8"
        />
      </Field>
      <label className="col-span-2 flex items-center gap-2 text-sm">
        <Checkbox
          checked={f.feeIncluded}
          onCheckedChange={(v) => set("feeIncluded", v === true)}
        />
        {t("tx.form.feeIncluded")}
      </label>
      <label className="col-span-2 flex items-center gap-2 text-sm">
        <Checkbox
          checked={f.vatApplicable}
          onCheckedChange={(v) => set("vatApplicable", v === true)}
        />
        {t("tx.form.vat")}
      </label>
    </>
  );
}
