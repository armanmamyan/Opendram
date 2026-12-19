import type { Deal, DealTotals } from "@apollo/engine/deal";
import type { Translate } from "@apollo/kit";
import { fmtMoney, formatMinor } from "../../../lib/format";

/** Integer minor units (2 decimals) → grouped amount with the currency. */
export function fmtDealMoney(
  minor: number | null | undefined,
  ccy?: string | null,
): string {
  if (minor == null) return "—";
  return fmtMoney(formatMinor(minor, 2), ccy);
}

/** Basis points → "20" / "12.5". */
export function fmtBps(bps: number): string {
  const s = formatMinor(bps, 2);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** The amount that moves with the customer, as the list and headers show it. */
export function dealTotalMinor(
  totals: DealTotals | null | undefined,
): number | null {
  if (!totals) return null;
  return totals.fiatMinor;
}

/**
 * Short asset label for lists: "USDT", "USDT +1 more", "BTC → USDT +1 more",
 * or the first service name for consultancy.
 */
export function dealAssetLabel(deal: Deal, t: Translate): string {
  const more = (n: number) => (n > 0 ? ` ${t("deal.list.more", { n })}` : "");
  const first = (rows: { asset: string }[]) => rows[0]?.asset || "—";
  switch (deal.type) {
    case "buy":
      return first(deal.receives) + more(deal.receives.length - 1);
    case "sell":
      return first(deal.gives) + more(deal.gives.length - 1);
    case "exchange":
      return `${first(deal.gives)} → ${first(deal.receives)}${more(
        deal.gives.length + deal.receives.length - 2,
      )}`;
    case "consultancy":
      return (deal.services[0]?.name || "—") + more(deal.services.length - 1);
  }
}
