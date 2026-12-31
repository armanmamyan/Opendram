import {
  majorToMinor,
  type DealType,
  type DealValuationCcy,
} from "@apollo/engine/deal";
import {
  orderTerms,
  type OrderMeta,
  type OrderRow,
} from "@apollo/engine/schema";
import { asDealCcy } from "./deal-ccy";

/**
 * What a linked client order carries into the deal form. This is the only
 * place that reads an order's shape for the form.
 */
export interface DealOrderPrefill {
  type: DealType;
  valuationCcy: DealValuationCcy;
  customerId: string;
  /** The order's assigned operator, when there is one. */
  operatorId: string | null;
  /** YYYY-MM-DD execution deadline. */
  dueDate: string | null;
  gives: DealOrderPrefillMovement[];
  receives: DealOrderPrefillMovement[];
  services: { name: string; priceMinor: number | null }[];
}

export interface DealOrderPrefillMovement {
  asset: string;
  network: string | null;
  qty: string | null;
  /** Agreed rate in the valuation currency. */
  rate: string | null;
}

/** Buy, sell, exchange and consultancy are customer deals; transfers are not. */
export function isDealOrder(
  order: OrderMeta,
): order is OrderMeta & { side: DealType } {
  return (
    order.side === "buy" ||
    order.side === "sell" ||
    order.side === "exchange" ||
    order.side === "consultancy"
  );
}

/**
 * Every row and service of the order, from its normalised terms (a single-asset
 * single-asset order reads as one row). The engine matches the posted deal
 * against these rows, the customer, the type and the valuation currency.
 * Null when the order is not a customer deal (transfers in or out).
 *
 * An order in a currency deals cannot be valued in falls back to
 * `fallbackCcy`; its rates and prices are dropped, not relabelled.
 */
export function dealPrefillFromOrder(
  order: OrderMeta,
  fallbackCcy: DealValuationCcy,
): DealOrderPrefill | null {
  if (!isDealOrder(order)) return null;
  const quoted = asDealCcy(order.quoteCcy);
  const terms = orderTerms(order);
  const row = (r: OrderRow): DealOrderPrefillMovement => ({
    asset: r.asset,
    network: r.network,
    qty: r.qty,
    rate: quoted ? r.quotedRate : null,
  });
  return {
    type: order.side,
    valuationCcy: quoted ?? fallbackCcy,
    customerId: order.subjectId,
    operatorId: order.operatorId ?? null,
    dueDate: order.dueAt,
    gives: terms.gives.map(row),
    receives: terms.receives.map(row),
    services: terms.services.map((s) => ({
      name: s.name,
      priceMinor: quoted && s.price ? majorToMinor(s.price) : null,
    })),
  };
}
