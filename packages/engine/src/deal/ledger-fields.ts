import type {
  DisbursedRail,
  ProvidedRail,
  Settlement,
  SourceOfFunds,
  TxDirection,
  TxKind,
} from "../schema/enums.ts";
import {
  DEAL_MINOR_DECIMALS,
  type Deal,
  type DealMovement,
  type DealTotals,
} from "../schema/deal.ts";
import { fiatFlow, minorToMajor } from "./calc.ts";

/**
 * The top-level transaction fields a deal row carries so that every consumer
 * that does not know about `deal` (lists, order queue, wallet/subject links,
 * CBA/XLSX/Markdown/PDF ledger exports, dashboard, KYT) keeps working. The
 * engine writes these itself; whatever a caller sends for them is replaced.
 *
 * - direction = deal type; quoteCcy = valuation currency.
 * - Buy: the primary movement is receives[0]. Sell: gives[0].
 *   Exchange: asset/qty = gives[0] (what the customer gives) and
 *   assetOut/qtyOut = receives[0] (what the customer receives).
 * - price = the primary agreed rate; txRateNum = the same rate when the deal
 *   is valued in a pack reference-rate currency (txRateNum is quote per unit),
 *   else unset.
 * - notionalQuote = gross value in major units (for exchange: the value the
 *   customer gives), never the sum of both exchange sides.
 * - fromWalletId = primary sourceWalletId; toWalletId = the wallet the
 *   primary crypto is delivered to (Exchange: receives[0]'s destination).
 * - Fiat leg: Buy/Consultancy (payable) and Exchange (charges) mirror into
 *   provided*, Sell (payout) into disbursed*. Crypto quantities are never
 *   mirrored into *AmountMinor (18-decimal assets overflow safe integers).
 * - Total compensation mirrors into the fee block (commission charged to the
 *   customer) and VAT into vat*, so applyEconomicsRules keeps enforcing source
 *   of funds for fiat-in rails, the pack cash-desk cap and fee/VAT groups.
 *
 * Consultancy has no crypto asset. Its row mirrors like a fee row: asset =
 * the valuation currency, qty = "0", price/notionalQuote null and kind
 * "other", so exports and the dashboard never count it as crypto turnover;
 * the money is in the provided leg (amount the customer pays) and the fee/VAT
 * block, and the services are itemised in `deal.services`.
 */
export interface DealLedgerFields {
  direction: TxDirection;
  kind?: TxKind;
  asset: string;
  assetOut: string | null;
  qty: string;
  qtyOut: string | null;
  price: string | null;
  quoteCcy: string;
  notionalQuote: string | null;
  txRateNum: string | null;
  network: string | null;
  fromWalletId: string | null;
  toWalletId: string | null;
  settlement: Settlement;
  providedAsset: string | null;
  providedAmountMinor: number | null;
  providedDecimals: number | null;
  providedRail: ProvidedRail | null;
  providedRailRef: string | null;
  providedAccountRef: string | null;
  disbursedAsset: string | null;
  disbursedAmountMinor: number | null;
  disbursedDecimals: number | null;
  disbursedRail: DisbursedRail | null;
  sourceOfFunds: SourceOfFunds | null;
  sourceOfFundsText: string | null;
  feeType: "commission" | null;
  feeAsset: string | null;
  feeAmountMinor: number | null;
  feeDecimals: number | null;
  feeSide: "charged_to_customer" | null;
  feeIncludedInProvided: boolean | null;
  vatApplicable: boolean | null;
  vatRateBps: number | null;
  vatAmountMinor: number | null;
}

/** Every top-level key dealLedgerFields may write. */
export const DEAL_LEDGER_KEYS = [
  "direction",
  "kind",
  "asset",
  "assetOut",
  "qty",
  "qtyOut",
  "price",
  "quoteCcy",
  "notionalQuote",
  "txRateNum",
  "network",
  "fromWalletId",
  "toWalletId",
  "settlement",
  "providedAsset",
  "providedAmountMinor",
  "providedDecimals",
  "providedRail",
  "providedRailRef",
  "providedAccountRef",
  "disbursedAsset",
  "disbursedAmountMinor",
  "disbursedDecimals",
  "disbursedRail",
  "sourceOfFunds",
  "sourceOfFundsText",
  "feeType",
  "feeAsset",
  "feeAmountMinor",
  "feeDecimals",
  "feeSide",
  "feeIncludedInProvided",
  "vatApplicable",
  "vatRateBps",
  "vatAmountMinor",
] as const satisfies readonly (keyof DealLedgerFields)[];

/** The movement whose asset/qty/rate stand for the whole deal in the ledger fields. */
export function primaryMovement(deal: Deal): DealMovement | null {
  if (deal.type === "buy") return deal.receives[0] ?? null;
  if (deal.type === "consultancy") return null;
  return deal.gives[0] ?? null;
}

export function dealLedgerFields(
  deal: Deal,
  totals: DealTotals,
  opts: { rateQuoteCcys?: readonly string[] } = {},
): DealLedgerFields {
  const ccy = deal.valuationCcy;
  const primary = primaryMovement(deal);
  const out = deal.type === "exchange" ? (deal.receives[0] ?? null) : null;
  const consultancy = deal.type === "consultancy";
  const fiat = deal.fiat ?? null;
  const method = fiat?.method ?? null;
  const fiatIn = fiatFlow(deal.type) === "in";
  // Negative payouts only exist in drafts; posting rejects them.
  const fiatAmount = totals.fiatMinor > 0 ? totals.fiatMinor : null;
  const hasFiat = fiatAmount !== null;
  const qty = primary?.qty && primary.qty !== "" ? primary.qty : "0";
  const deliveredTo = deal.type === "exchange" ? out : primary;
  const charged = totals.compensationMinor > 0;
  const rateQuoteCcys = (opts.rateQuoteCcys ?? ["AMD"]).map((c) =>
    c.toUpperCase(),
  );

  return {
    direction: deal.type,
    ...(consultancy ? { kind: "other" as const } : {}),
    asset: primary?.asset.trim() ? primary.asset : ccy,
    assetOut: out ? out.asset || null : null,
    qtyOut: out ? (out.qty ?? null) : null,
    qty,
    price: primary?.rate ?? null,
    quoteCcy: ccy,
    notionalQuote: consultancy ? null : minorToMajor(totals.grossMinor),
    txRateNum: rateQuoteCcys.includes(ccy.toUpperCase())
      ? (primary?.rate ?? null)
      : null,
    network: primary?.network.trim() ? primary.network : null,
    fromWalletId: primary?.sourceWalletId ?? null,
    toWalletId: deliveredTo?.destination?.walletId ?? null,
    settlement: method === "cash_desk" ? "cash" : "non_cash",
    providedAsset: hasFiat && fiatIn ? ccy : null,
    providedAmountMinor: hasFiat && fiatIn ? fiatAmount : null,
    providedDecimals: hasFiat && fiatIn ? DEAL_MINOR_DECIMALS : null,
    providedRail: hasFiat && fiatIn ? ((method as ProvidedRail) ?? null) : null,
    providedRailRef: hasFiat && fiatIn ? (fiat?.railRef ?? null) : null,
    providedAccountRef: hasFiat && fiatIn ? (fiat?.accountRef ?? null) : null,
    disbursedAsset: hasFiat && !fiatIn ? ccy : null,
    disbursedAmountMinor: hasFiat && !fiatIn ? fiatAmount : null,
    disbursedDecimals: hasFiat && !fiatIn ? DEAL_MINOR_DECIMALS : null,
    disbursedRail:
      hasFiat && !fiatIn ? ((method as DisbursedRail) ?? null) : null,
    sourceOfFunds: hasFiat && fiatIn ? (fiat?.sourceOfFunds ?? null) : null,
    sourceOfFundsText:
      hasFiat && fiatIn ? (fiat?.sourceOfFundsText ?? null) : null,
    feeType: charged ? "commission" : null,
    feeAsset: charged ? ccy : null,
    feeAmountMinor: charged ? totals.compensationMinor : null,
    feeDecimals: charged ? DEAL_MINOR_DECIMALS : null,
    feeSide: charged ? "charged_to_customer" : null,
    // Buy/Consultancy/Exchange: the provided amount already includes charges.
    feeIncludedInProvided: charged && hasFiat && fiatIn ? true : null,
    vatApplicable: totals.vatRateBps > 0,
    vatRateBps: totals.vatRateBps,
    vatAmountMinor: Math.max(0, totals.vatMinor),
  };
}
