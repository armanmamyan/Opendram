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

/**
 * Every row and service of the order, from its normalised terms (a single-asset
 * single-asset order reads as one row). The engine matches the posted deal
 * against these rows, the customer, the type and the valuation currency.
 * Null when the order is not a customer deal (transfers in or out).
 */
export function dealPrefillFromOrder(
  order: OrderMeta,
): DealOrderPrefill | null {
  const side = order.side;
  if (
    side !== "buy" &&
    side !== "sell" &&
    side !== "exchange" &&
    side !== "consultancy"
  )
    return null;
  const ccy = order.quoteCcy.toUpperCase();
  const valuationCcy: DealValuationCcy = ccy === "USD" ? "USD" : "AMD";
  const terms = orderTerms(order);
  const row = (r: OrderRow): DealOrderPrefillMovement => ({
    asset: r.asset,
    network: r.network,
    qty: r.qty,
    // Quoted in the order's currency, which is the valuation currency.
    rate: ccy === valuationCcy ? r.quotedRate : null,
  });
  return {
    type: side,
    valuationCcy,
    customerId: order.subjectId,
    operatorId: order.operatorId ?? null,
    dueDate: order.dueAt,
    gives: terms.gives.map(row),
    receives: terms.receives.map(row),
    services: terms.services.map((s) => ({
      name: s.name,
      priceMinor: s.price ? majorToMinor(s.price) : null,
    })),
  };
}
