import type { Translate } from "@apollo/kit";
import {
  fiatFlow,
  type Deal,
  type DealIssue,
  type DealTotals,
} from "@apollo/engine/deal";
import type { Locale, PackResolved } from "@apollo/engine/schema";
import {
  packRateRequiredQuoteCcys,
  packVatRateBpsDefault,
} from "@apollo/engine/schema";
import { refRateText } from "../../../lib/ref-rate";
import { fmtDealMoney } from "./deal-format";

/** Pay-in rails where the engine asks for the source of funds. */
const SOURCE_OF_FUNDS_RAILS = new Set<string>([
  "bank_transfer",
  "cash_desk",
  "card",
]);

/**
 * Posting rules the engine applies to the ledger fields a deal mirrors into
 * (applyEconomicsRules, the pack reference-rate check), listed before Create
 * so the summary never says "ready" while posting would still be refused.
 * Amounts are calculateDeal's totals; nothing is recalculated here.
 */
export function ledgerRuleIssues(
  deal: Deal,
  totals: DealTotals,
  opts: {
    pack: Pick<PackResolved, "id" | "quoteCcy" | "rules">;
    /** Stablecoins with no reference rate for the booking date; null while loading. */
    missingRates: ReadonlySet<string> | null;
  },
): DealIssue[] {
  const out: DealIssue[] = [];
  const method = deal.fiat?.method ?? null;
  const payIn = fiatFlow(deal.type) === "in" && totals.fiatMinor > 0;
  if (
    payIn &&
    method &&
    SOURCE_OF_FUNDS_RAILS.has(method) &&
    !deal.fiat?.sourceOfFunds
  )
    out.push({
      code: "REQUIRED",
      field: "deal.fiat.sourceOfFunds",
      detail: "source of funds",
    });
  const cashDesk = opts.pack.rules?.economics?.cashDesk;
  if (payIn && method === "cash_desk" && cashDesk) {
    if (deal.valuationCcy.toUpperCase() !== cashDesk.ccy.toUpperCase())
      out.push({
        code: "VALIDATION",
        field: "deal.fiat.method",
        detail: "cashAmd",
      });
    else if (totals.fiatMinor > cashDesk.capMinor)
      out.push({
        code: "VALIDATION",
        field: "deal.fiat.method",
        detail: "cashCap",
      });
  }
  const requiredQuotes = packRateRequiredQuoteCcys(opts.pack);
  if (
    opts.missingRates &&
    requiredQuotes.includes(deal.valuationCcy.toUpperCase()) &&
    (deal.type === "buy" || deal.type === "sell")
  )
    for (const side of ["gives", "receives"] as const)
      deal[side].forEach((m, i) => {
        if (opts.missingRates!.has(m.asset.trim().toUpperCase()))
          out.push({
            code: "REQUIRED",
            field: `deal.${side}.${i}.rate`,
            detail: "cbaRate",
          });
      });
  return out;
}

/**
 * calculateDeal reports posting blockers with English details; the form shows
 * them in the interface language, keyed by code and field.
 */
export function issueMessage(
  issue: DealIssue,
  t: Translate,
  pack: Pick<PackResolved, "quoteCcy" | "rules"> | null,
  locale: Locale,
): string {
  const f = issue.field;
  const cashDesk = pack?.rules?.economics?.cashDesk;
  if (issue.detail === "number") return t("deal.issue.number");
  if (issue.detail === "vat") return t("deal.issue.vat");
  if (issue.detail === "cashAmd")
    return t("deal.issue.cashAmd", { ccy: cashDesk?.ccy ?? "AMD" });
  if (issue.detail === "cashCap")
    return t("deal.issue.cashCap", {
      cap: fmtDealMoney(cashDesk?.capMinor ?? 0, cashDesk?.ccy ?? "AMD"),
    });
  if (issue.detail === "cbaRate")
    return refRateText("deal.issue.cbaRate", { t, pack, locale });
  if (f === "customer") return t("deal.issue.customer");
  if (/^deal\.(gives|receives|services)$/.test(f))
    return t("deal.issue.needRow");
  if (issue.code === "REQUIRED") {
    if (f.endsWith(".destination.walletId"))
      return t("deal.issue.walletOrAddress");
    if (f === "deal.charges.otherExpensesDescription")
      return t("deal.issue.describeOther");
    return t("common.required");
  }
  if (/\.(qty|rate|priceMinor)$/.test(f)) return t("deal.issue.positive");
  if (f.endsWith(".destination.kind")) return t("deal.issue.destinationSide");
  if (f === "deal.charges.companyCommission.input")
    return t("deal.issue.commission");
  if (f === "deal.totals.payoutMinor") return t("deal.issue.negativePayout");
  if (f === "deal.fiat.method") return t("deal.issue.method");
  if (f === "deal.fiat.destination") return t("deal.issue.destinationSide");
  if (f === "deal.totals") return t("deal.issue.tooLarge");
  return t("deal.issue.invalid");
}

/** Short field name for the summary's list of what blocks posting. */
export function fieldLabel(path: string, t: Translate): string {
  const row = /^deal\.(gives|receives|services)\.(\d+)\.(.+)$/.exec(path);
  if (row) {
    const [, side, i, rest] = row;
    const where = `${t(`deal.${side}`)} · ${t("deal.row", { n: Number(i) + 1 })}`;
    const what = rest!.startsWith("destination")
      ? t("deal.destination")
      : rest === "priceMinor"
        ? t("deal.servicePriceShort")
        : rest === "name"
          ? t("deal.serviceName")
          : rest === "sourceWalletId"
            ? t("deal.sourceWallet")
            : rest === "rate"
              ? t("deal.rateShort")
              : rest === "asset" || rest === "network" || rest === "qty"
                ? t(`deal.${rest}`)
                : null;
    // Never show a raw path: an unnamed part (e.g. the row id) names the row.
    if (what === null) return where;
    return `${where} · ${what}`;
  }
  const labels: Record<string, string> = {
    customer: "deal.customer",
    "deal.operator.name": "deal.operator",
    "deal.gives": "deal.gives",
    "deal.receives": "deal.receives",
    "deal.services": "deal.services",
    "deal.charges.otherExpensesDescription": "deal.otherExpensesDescription",
    "deal.charges.companyCommission.input": "deal.commissionMode",
    "deal.charges.vatRateBps": "deal.vatRate",
    "deal.charges.exchangeCommissionMinor": "deal.sum.reimbursement",
    "deal.charges.networkCommissionMinor": "deal.sum.reimbursement",
    "deal.charges.otherExpensesMinor": "deal.sum.reimbursement",
    "deal.fiat.method": "deal.fiatMethod",
    "deal.fiat.destination": "deal.fiatDestination",
    "deal.fiat.accountRef": "deal.fiatDestination",
    "deal.fiat.sourceOfFunds": "deal.sourceOfFunds",
    "deal.totals.payoutMinor": "deal.sum.payout",
    "deal.totals": "deal.summary",
    bookedAt: "deal.bookedAt",
  };
  return t(labels[path] ?? "deal.summary");
}

/** Kept for callers that still want the pack VAT default without importing schema helpers. */
export function defaultVatFromPack(
  pack: Pick<PackResolved, "rules"> | null | undefined,
): number {
  return pack ? packVatRateBpsDefault(pack) : 0;
}
