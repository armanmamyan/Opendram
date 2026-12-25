import { useI18n } from "@apollo/kit";
import { Input } from "../../../components/controls";
import { Field } from "../../../components/bits";
import { call } from "../../../lib/casp";
import { useOp } from "../../../lib/store";
import { useRefRateText } from "../../../lib/useRefRateText";
import { useRouter } from "../../../lib/router";
import { fmtDate, fmtMoney } from "../../../lib/format";
import { isDecimalInput, type TxFormApi } from "./tx-form";

/**
 * Pack reference rate for the booking date (read-only, from the Rates page)
 * next to the actual transaction rate, with the quote-currency amount at each.
 */
export function RatesBlock({
  api,
  editableTxRate,
}: {
  api: TxFormApi;
  /** False when the deal is not in a reference-rate quote currency. */
  editableTxRate: boolean;
}) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const rateText = useRefRateText();
  const { f, set, errFor, locale } = api;
  const asset = f.asset.trim().toUpperCase();
  const quoteCcy = f.quoteCcy.trim().toUpperCase() || "USD";
  const date = f.bookedAt.slice(0, 10);
  const { data: lookup } = useOp(
    async () =>
      date.length === 10 ? call("rates.lookup", { date, asset }) : null,
    [date, asset],
  );
  const calc = lookup?.entry?.rate ?? null;
  const qty = isDecimalInput(f.qty) ? f.qty.trim() : null;
  const txRate = isDecimalInput(f.txRate) ? f.txRate.trim() : null;
  // Display only; the engine recomputes notional with decimal arithmetic.
  const atCalc = qty && calc ? Number(qty) * Number(calc) : null;
  const atTx = qty && txRate ? Number(qty) * Number(txRate) : null;
  const diff = atCalc !== null && atTx !== null ? atTx - atCalc : null;
  const money = (v: number | null) =>
    v === null ? "—" : fmtMoney(v.toFixed(2), quoteCcy);
  const calcError = errFor("calcRateNum");

  return (
    <div className="bg-muted/40 border-border col-span-full grid grid-cols-2 gap-3 rounded-md border p-3 @xl:grid-cols-4">
      <Field
        label={rateText("tx.form.calcRate")}
        htmlFor="tf-calc-rate"
        className="col-span-2"
        error={calcError}
        hint={
          lookup?.entry
            ? lookup.stale
              ? t("tx.form.rateStale", {
                  date: fmtDate(lookup.entry.date, locale),
                })
              : t("tx.form.rateFor", {
                  date: fmtDate(lookup.entry.date, locale),
                })
            : undefined
        }
      >
        {calc ? (
          <div
            id="tf-calc-rate"
            className="num flex h-8 items-center text-sm font-medium"
          >
            {calc}
            <span className="text-muted-foreground ml-1 text-xs font-normal">
              {rateText("tx.form.perUnit", { asset })}
            </span>
          </div>
        ) : (
          <div
            id="tf-calc-rate"
            className="flex min-h-8 flex-wrap items-center gap-x-2 text-sm"
          >
            {lookup
              ? rateText("tx.form.rateMissing", { date: fmtDate(date, locale) })
              : t("common.loading")}
            {lookup ? (
              <button
                type="button"
                className="text-primary text-xs hover:underline"
                onClick={() => navigate(`/rates?date=${date}`)}
              >
                {t("tx.form.rateAdd")}
              </button>
            ) : null}
          </div>
        )}
      </Field>
      {editableTxRate ? (
        <Field
          label={t("tx.form.txRate")}
          htmlFor="tf-tx-rate"
          className="col-span-2"
          error={errFor("txRateNum") ?? errFor("price")}
          hint={rateText("tx.form.perUnit", { asset })}
        >
          <Input
            id="tf-tx-rate"
            inputMode="decimal"
            value={f.txRate}
            onChange={(e) => set("txRate", e.target.value)}
            className="num h-8"
            placeholder={calc ?? "389.50"}
            required
          />
        </Field>
      ) : null}
      {editableTxRate ? (
        <dl className="col-span-full grid grid-cols-1 gap-3 text-xs @md:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">
              {rateText("tx.form.amdAtCalc")}
            </dt>
            <dd className="num text-sm">{money(atCalc)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("tx.form.amdAtTx")}</dt>
            <dd className="num text-sm font-medium">{money(atTx)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("tx.form.amdDiff")}</dt>
            <dd className="num text-sm">
              {diff === null ? "—" : `${diff > 0 ? "+" : ""}${money(diff)}`}
            </dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
