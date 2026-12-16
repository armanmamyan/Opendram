import { useI18n } from "@apollo/kit";
import {
  DISBURSED_RAILS,
  FX_SOURCES,
  PROVIDED_RAILS,
  SOURCES_OF_FUNDS,
} from "@apollo/engine/schema";
import { Input } from "../../../components/controls";
import { EnumSelect, Field } from "../../../components/bits";
import type { TxFormApi } from "./tx-form";

/** Money received from and disbursed to the client, plus the FX between them. */
export function EconomicsLegs({ api }: { api: TxFormApi }) {
  const { t } = useI18n();
  const { f, set, errFor, locale } = api;
  return (
    <>
      <p className="text-muted-foreground col-span-full text-xs font-medium">
        {t("tx.form.provided")}
      </p>
      <Field
        label={t("tx.form.asset")}
        htmlFor="tf-prov-asset"
        error={errFor("providedAsset")}
      >
        <Input
          id="tf-prov-asset"
          value={f.providedAsset}
          onChange={(e) => set("providedAsset", e.target.value)}
          className="mono h-8"
        />
      </Field>
      <Field
        label={t("tx.form.amount")}
        htmlFor="tf-prov-amt"
        error={errFor("providedAmountMinor")}
      >
        <Input
          id="tf-prov-amt"
          inputMode="decimal"
          value={f.providedAmount}
          onChange={(e) => set("providedAmount", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field label={t("tx.form.decimals")} htmlFor="tf-prov-dec">
        <Input
          id="tf-prov-dec"
          inputMode="numeric"
          value={f.providedDecimals}
          onChange={(e) => set("providedDecimals", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field label={t("tx.form.rail")} htmlFor="tf-prov-rail">
        <EnumSelect
          id="tf-prov-rail"
          value={f.providedRail}
          values={PROVIDED_RAILS}
          allowEmpty
          onChange={(v) => set("providedRail", v)}
          locale={locale}
        />
      </Field>
      <Field
        label={t("tx.form.railRef")}
        htmlFor="tf-prov-ref"
        error={errFor("providedRailRef")}
      >
        <Input
          id="tf-prov-ref"
          value={f.providedRailRef}
          onChange={(e) => set("providedRailRef", e.target.value)}
          className="mono h-8"
        />
      </Field>
      <Field
        label={t("tx.form.accountRef")}
        htmlFor="tf-prov-acct"
        error={errFor("providedAccountRef")}
      >
        <Input
          id="tf-prov-acct"
          value={f.providedAccountRef}
          onChange={(e) => set("providedAccountRef", e.target.value)}
          className="mono h-8"
        />
      </Field>
      <Field
        label={t("tx.form.sourceOfFunds")}
        htmlFor="tf-sof"
        error={errFor("sourceOfFunds")}
      >
        <EnumSelect
          id="tf-sof"
          value={f.sourceOfFunds}
          values={SOURCES_OF_FUNDS}
          allowEmpty
          onChange={(v) => set("sourceOfFunds", v)}
          locale={locale}
        />
      </Field>
      <p className="text-muted-foreground col-span-full text-xs font-medium">
        {t("tx.form.disbursed")}
      </p>
      <Field
        label={t("tx.form.asset")}
        htmlFor="tf-dis-asset"
        error={errFor("disbursedAsset")}
      >
        <Input
          id="tf-dis-asset"
          value={f.disbursedAsset}
          onChange={(e) => set("disbursedAsset", e.target.value)}
          className="mono h-8"
        />
      </Field>
      <Field label={t("tx.form.amount")} htmlFor="tf-dis-amt">
        <Input
          id="tf-dis-amt"
          inputMode="decimal"
          value={f.disbursedAmount}
          onChange={(e) => set("disbursedAmount", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field label={t("tx.form.decimals")} htmlFor="tf-dis-dec">
        <Input
          id="tf-dis-dec"
          inputMode="numeric"
          value={f.disbursedDecimals}
          onChange={(e) => set("disbursedDecimals", e.target.value)}
          className="num h-8"
        />
      </Field>
      <Field label={t("tx.form.rail")} htmlFor="tf-dis-rail">
        <EnumSelect
          id="tf-dis-rail"
          value={f.disbursedRail}
          values={DISBURSED_RAILS}
          allowEmpty
          onChange={(v) => set("disbursedRail", v)}
          locale={locale}
        />
      </Field>
      <Field
        label={t("tx.form.fxRate")}
        htmlFor="tf-fx"
        error={errFor("fxRateNum")}
      >
        <Input
          id="tf-fx"
          value={f.fxRate}
          onChange={(e) => set("fxRate", e.target.value)}
          className="num h-8"
          placeholder="408.333333"
        />
      </Field>
      <Field label={t("tx.form.fxSource")} htmlFor="tf-fx-src">
        <EnumSelect
          id="tf-fx-src"
          value={f.fxSource}
          values={FX_SOURCES}
          allowEmpty
          onChange={(v) => set("fxSource", v)}
          locale={locale}
        />
      </Field>
    </>
  );
}
