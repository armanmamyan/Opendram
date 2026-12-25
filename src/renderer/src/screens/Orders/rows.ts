import type { OrderListItem } from "@apollo/engine";
import type {
  Locale,
  OrderRowInput,
  OrderServiceInput,
  OrderSide,
} from "@apollo/engine/schema";
import { enumLabel } from "../../i18n";
import { fmtMoney } from "../../lib/format";

/** One crypto row while it is being typed. */
export interface RowDraft {
  asset: string;
  network: string;
  qty: string;
  quotedRate: string;
}

/** One consultancy service while it is being typed. */
export interface ServiceDraft {
  name: string;
  price: string;
}

export const emptyRow = (asset = "USDT", network = "tron"): RowDraft => ({
  asset,
  network,
  qty: "",
  quotedRate: "",
});

export const emptyService = (): ServiceDraft => ({ name: "", price: "" });

export function toRowInput(r: RowDraft): OrderRowInput {
  return {
    asset: r.asset.trim().toUpperCase(),
    network: r.network.trim() || null,
    qty: r.qty.trim(),
    quotedRate: r.quotedRate.trim() || null,
  };
}

export function toServiceInput(s: ServiceDraft): OrderServiceInput {
  return { name: s.name.trim(), price: s.price.trim() || null };
}

/**
 * The currency an order is quoted in: what the user typed, else the active
 * pack's (null = not typed yet, so it follows a pack that loads later).
 */
export function orderQuoteCcy(
  typed: string | null,
  pack: { quoteCcy: string } | null | undefined,
): string {
  return typed ?? pack?.quoteCcy.toUpperCase() ?? "USD";
}

/** Sides whose terms are kept as rows; transfers stay single-asset. */
export function usesRows(side: OrderSide) {
  return side !== "transfer_in" && side !== "transfer_out";
}

export function sideLabel(
  side: OrderSide,
  locale: Locale,
  t: (key: string) => string,
) {
  return side === "consultancy"
    ? t("orders.side.consultancy")
    : enumLabel(side, locale);
}

/** Primary row as text plus how many more rows the order carries. */
export function orderHeadline(o: OrderListItem) {
  const service = o.terms.services[0];
  const primary =
    o.side === "consultancy" && service
      ? service.name
      : fmtMoney(o.qty, o.asset);
  return { primary, more: Math.max(0, o.rowCount - 1) };
}
