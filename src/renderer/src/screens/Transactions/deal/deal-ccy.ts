import {
  DEAL_VALUATION_CCYS,
  type DealValuationCcy,
} from "@apollo/engine/deal";
import { packValuationCcys, type PackResolved } from "@apollo/engine/schema";

/** The code as a deal valuation currency, or null when deals cannot use it. */
export function asDealCcy(
  code: string | null | undefined,
): DealValuationCcy | null {
  const upper = code?.trim().toUpperCase();
  return DEAL_VALUATION_CCYS.find((c) => c === upper) ?? null;
}

/** What a new deal is valued in: the pack's quote currency when supported. */
export function packDealCcy(
  pack: Pick<PackResolved, "quoteCcy" | "rules"> | null | undefined,
): DealValuationCcy {
  if (!pack) return "USD";
  for (const code of [pack.quoteCcy, ...packValuationCcys(pack)]) {
    const ccy = asDealCcy(code);
    if (ccy) return ccy;
  }
  return "USD";
}

/**
 * The pack's valuation currencies (all of them when it lists none), plus any
 * currency the deal already uses, so a saved deal never loses its own.
 */
export function valuationCcyOptions(
  packCcys: readonly string[] | undefined,
  inUse: readonly DealValuationCcy[],
): DealValuationCcy[] {
  const listed = (packCcys ?? [])
    .map(asDealCcy)
    .filter((c): c is DealValuationCcy => c !== null);
  return [
    ...new Set([...(listed.length ? listed : DEAL_VALUATION_CCYS), ...inUse]),
  ];
}
