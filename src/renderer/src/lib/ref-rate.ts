import type { Translate } from "@apollo/kit";
import {
  packReferenceQuoteCcy,
  type Locale,
  type PackResolved,
} from "@apollo/engine/schema";

export type RefRatePack = Pick<PackResolved, "quoteCcy" | "rules">;

/**
 * Copy that names the pack's reference rate. Each key holds the Central Bank
 * of Armenia wording; its `.any` twin takes {label} and {ccy} from the pack.
 * Two versions, because the Armenian copy inflects the rate's name
 * ("курсы ЦБ", "курс ЦБ") and one interpolated label cannot.
 */
export const REF_RATE_KEYS = [
  "nav.rates",
  "rates.title",
  "rates.description",
  "rates.rate",
  "rates.missingBanner",
  "tx.form.calcRate",
  "tx.form.perUnit",
  "tx.form.rateMissing",
  "tx.form.amdAtCalc",
  "orders.detail.cbaRate",
  "deal.refRate",
  "deal.refRateStale",
  "deal.refRateMissing",
  "deal.issue.cbaRate",
  "deal.detail.refRate",
] as const;
export type RefRateKey = (typeof REF_RATE_KEYS)[number];

export function refRateText(
  key: RefRateKey,
  ctx: {
    t: Translate;
    pack: RefRatePack | null | undefined;
    locale: Locale;
  },
  vars?: Record<string, string | number>,
): string {
  const { t, pack, locale } = ctx;
  const ccy = pack ? packReferenceQuoteCcy(pack) : "";
  const cba = pack?.rules?.regulator?.code === "CBA" && ccy === "AMD";
  const labels = pack?.rules?.referenceRate?.label;
  const label = labels?.[locale] ?? labels?.en ?? t("rates.refLabel");
  return t(cba ? key : `${key}.any`, { label, ccy, ...vars });
}
