import type { Locale, TransactionDraft } from "@apollo/engine/schema";
import type { TxListItem } from "@apollo/engine";
import {
  decimalToMinor,
  formatMinor,
  fromInputDateTime,
  nowLocalInput,
  toInputDateTime,
} from "../../../lib/format";

export interface TxForm {
  bookedAt: string;
  /** Optional: when work on the deal began and when it was completed. */
  startedAt: string;
  endedAt: string;
  direction: string;
  kind: string;
  asset: string;
  network: string;
  assetOut: string;
  qty: string;
  qtyOut: string;
  price: string;
  txRate: string;
  quoteCcy: string;
  notionalQuote: string;
  fee: string;
  feeCcy: string;
  providedAsset: string;
  providedAmount: string;
  providedDecimals: string;
  providedRail: string;
  providedRailRef: string;
  providedAccountRef: string;
  disbursedAsset: string;
  disbursedAmount: string;
  disbursedDecimals: string;
  disbursedRail: string;
  fxRate: string;
  fxSource: string;
  sourceOfFunds: string;
  feeType: string;
  feeAsset: string;
  feeAmount: string;
  feeDecimals: string;
  feeSide: string;
  feeIncluded: boolean;
  vatApplicable: boolean;
  vatRateBps: string;
  vatAmount: string;
  feeQuoteId: string;
  settlement: string;
  venue: string;
  onChain: boolean;
  txRef: string;
  primarySubjectId: string;
  counterpartySubjectId: string;
  fromWalletId: string;
  toWalletId: string;
  note: string;
}

/** What every form section gets: state, setter, and the pack/error lookups. */
export interface TxFormApi {
  f: TxForm;
  set: <K extends keyof TxForm>(k: K, v: TxForm[K]) => void;
  errFor: (field: string) => string | null;
  visible: (key: string) => boolean;
  required: (key: string) => boolean;
  locale: Locale;
}

type TxSource = TxListItem | (TransactionDraft & { isDraft: true });

export function initialTxForm(
  src: TxSource | null,
  opts: {
    tz: string;
    subjectId: string | null;
    adjusting: boolean;
    quoteCcy?: string;
    /** Pack VAT default; fills the rate only where no fee is saved yet. */
    vatRateBpsDefault?: number;
  },
): TxForm {
  const minor = (v: number | null | undefined, d: number | null | undefined) =>
    v != null ? formatMinor(v, d ?? 0) : "";
  const feeSaved =
    src?.feeAmountMinor != null ||
    Boolean(src?.feeType) ||
    src?.vatAmountMinor != null;
  const vatRateBps =
    src?.vatRateBps ?? (feeSaved ? null : opts.vatRateBpsDefault);
  return {
    bookedAt: src ? toInputDateTime(src.bookedAt) : nowLocalInput(opts.tz),
    startedAt: src?.startedAt ? toInputDateTime(src.startedAt) : "",
    endedAt: src?.endedAt ? toInputDateTime(src.endedAt) : "",
    direction: src?.direction ?? "buy",
    kind: src?.kind ?? "otc",
    asset: src?.asset ?? "USDT",
    network: src?.network ?? "",
    assetOut: src?.assetOut ?? "",
    qty: src?.qty ?? "",
    qtyOut: src?.qtyOut ?? "",
    price: src?.price ?? "",
    txRate: src?.txRateNum ?? "",
    quoteCcy: src?.quoteCcy ?? opts.quoteCcy ?? "USD",
    notionalQuote: "",
    fee: src?.fee ?? "",
    feeCcy: src?.feeCcy ?? "",
    providedAsset: src?.providedAsset ?? "",
    providedAmount: minor(src?.providedAmountMinor, src?.providedDecimals),
    providedDecimals:
      src?.providedDecimals != null ? String(src.providedDecimals) : "2",
    providedRail: src?.providedRail ?? "",
    providedRailRef: src?.providedRailRef ?? "",
    providedAccountRef: src?.providedAccountRef ?? "",
    disbursedAsset: src?.disbursedAsset ?? "",
    disbursedAmount: minor(src?.disbursedAmountMinor, src?.disbursedDecimals),
    disbursedDecimals:
      src?.disbursedDecimals != null ? String(src.disbursedDecimals) : "6",
    disbursedRail: src?.disbursedRail ?? "",
    fxRate: src?.fxRateNum ?? "",
    fxSource: src?.fxSource ?? "",
    sourceOfFunds: src?.sourceOfFunds ?? "",
    feeType: src?.feeType ?? "",
    feeAsset: src?.feeAsset ?? "",
    feeAmount: minor(src?.feeAmountMinor, src?.feeDecimals),
    feeDecimals: src?.feeDecimals != null ? String(src.feeDecimals) : "2",
    feeSide: src?.feeSide ?? "",
    feeIncluded: src?.feeIncludedInProvided ?? false,
    vatApplicable: src?.vatApplicable ?? false,
    vatRateBps: vatRateBps != null ? String(vatRateBps) : "",
    vatAmount:
      src?.vatAmountMinor != null
        ? formatMinor(src.vatAmountMinor, src.feeDecimals ?? 2)
        : "",
    feeQuoteId: src?.feeQuoteId ?? "",
    settlement: src?.settlement ?? "non_cash",
    venue: src?.venue ?? "otc_desk",
    onChain: src?.onChain ?? true,
    txRef: src?.txRef ?? "",
    primarySubjectId: src?.primarySubjectId ?? opts.subjectId ?? "",
    counterpartySubjectId: src?.counterpartySubjectId ?? "",
    fromWalletId: src?.fromWalletId ?? "",
    toWalletId: src?.toWalletId ?? "",
    note: opts.adjusting ? "" : (src?.note ?? ""),
  };
}

const DECIMAL_RE = /^\d+(\.\d+)?$/;

export function isDecimalInput(v: string): boolean {
  return DECIMAL_RE.test(v.trim());
}

/**
 * A stablecoin bought or sold in a pack reference-rate currency: the
 * transaction rate is the price. Pass the pack's required quote currencies
 * (historically just AMD).
 */
export function usesTxRate(
  f: TxForm,
  stablecoins: readonly string[],
  rateQuoteCcys: readonly string[] = ["AMD"],
): boolean {
  const quotes = rateQuoteCcys.map((c) => c.toUpperCase());
  return (
    stablecoins.includes(f.asset.trim().toUpperCase()) &&
    quotes.includes(f.quoteCcy.trim().toUpperCase()) &&
    (f.direction === "buy" || f.direction === "sell")
  );
}

/** Keys rendered under "More details"; it opens itself when one is in use. */
export const MORE_DETAIL_KEYS: (keyof TxForm)[] = [
  "providedAsset",
  "providedAmount",
  "providedRail",
  "providedRailRef",
  "providedAccountRef",
  "disbursedAsset",
  "disbursedAmount",
  "disbursedRail",
  "fxRate",
  "fxSource",
  "sourceOfFunds",
  "feeType",
  "feeAsset",
  "feeAmount",
  "feeSide",
  "vatAmount",
  "feeQuoteId",
  "fee",
  "feeCcy",
];

const MORE_DETAIL_FIELDS = new Set<string>([
  ...MORE_DETAIL_KEYS,
  "providedAmountMinor",
  "providedDecimals",
  "disbursedAmountMinor",
  "disbursedDecimals",
  "fxRateNum",
  "fxFrom",
  "fxTo",
  "feeAmountMinor",
  "feeDecimals",
  "vatRateBps",
  "vatAmountMinor",
  "venue",
]);

export function isMoreDetailField(field: string | null | undefined): boolean {
  return Boolean(
    field && (MORE_DETAIL_FIELDS.has(field) || field.startsWith("extras")),
  );
}

export function hasMoreDetails(f: TxForm): boolean {
  return MORE_DETAIL_KEYS.some((k) => String(f[k] ?? "").trim() !== "");
}

/** Form state → `transactionInputSchema` payload (minor units, upper-cased codes). */
export function buildTxPayload(
  f: TxForm,
  opts: {
    draftId?: string;
    offset: string;
    stablecoins: readonly string[];
    rateQuoteCcys?: readonly string[];
    extras: Record<string, unknown> | null;
    /** Editing a saved row: an emptied date is sent as null so it clears. */
    editing?: boolean;
  },
): Record<string, unknown> {
  const nul = (v: string) => (v.trim() === "" ? null : v.trim());
  const dec = (v: string) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 ? n : 0;
  };
  const economics: Record<string, unknown> = {};
  // Left off new rows when empty, so a deal done in one step stores no period.
  for (const key of ["startedAt", "endedAt"] as const) {
    if (f[key]) economics[key] = fromInputDateTime(f[key], opts.offset);
    else if (opts.editing) economics[key] = null;
  }
  const putLeg = (
    prefix: "provided" | "disbursed",
    asset: string,
    amount: string,
    decimals: string,
    rail: string,
  ) => {
    if (!asset.trim() && !amount.trim() && !rail) return;
    const decimalsN = dec(decimals);
    economics[`${prefix}Asset`] = asset.trim().toUpperCase();
    economics[`${prefix}Decimals`] = decimalsN;
    economics[`${prefix}AmountMinor`] = decimalToMinor(amount, decimalsN);
    if (rail) economics[`${prefix}Rail`] = rail;
  };
  if (f.direction !== "fee") {
    putLeg(
      "provided",
      f.providedAsset,
      f.providedAmount,
      f.providedDecimals,
      f.providedRail,
    );
    putLeg(
      "disbursed",
      f.disbursedAsset,
      f.disbursedAmount,
      f.disbursedDecimals,
      f.disbursedRail,
    );
  }
  if (f.providedRailRef.trim())
    economics.providedRailRef = f.providedRailRef.trim();
  if (f.providedAccountRef.trim())
    economics.providedAccountRef = f.providedAccountRef.trim();
  if (
    f.providedAsset.trim() &&
    f.disbursedAsset.trim() &&
    f.providedAsset.trim().toUpperCase() !==
      f.disbursedAsset.trim().toUpperCase()
  ) {
    if (f.fxRate.trim()) economics.fxRateNum = f.fxRate.trim();
    if (f.fxSource) economics.fxSource = f.fxSource;
    economics.fxFrom = f.providedAsset.trim().toUpperCase();
    economics.fxTo = f.disbursedAsset.trim().toUpperCase();
  }
  if (f.sourceOfFunds) economics.sourceOfFunds = f.sourceOfFunds;
  const feeDec = dec(f.feeDecimals);
  const feeMinor = f.feeAmount.trim()
    ? decimalToMinor(f.feeAmount, feeDec)
    : f.direction === "fee"
      ? 0
      : null;
  if (feeMinor != null || f.feeType || f.direction === "fee") {
    economics.feeAmountMinor = feeMinor ?? 0;
    economics.feeDecimals = feeDec;
    if (f.feeType) economics.feeType = f.feeType;
    if (f.feeAsset.trim()) economics.feeAsset = f.feeAsset.trim().toUpperCase();
    if (f.feeSide) economics.feeSide = f.feeSide;
    economics.feeIncludedInProvided = f.feeIncluded;
    economics.vatApplicable = f.vatApplicable;
    // A blank rate is "not set", never 0: the engine then applies the pack's.
    const bpsText = f.vatRateBps.trim();
    const bps = /^\d+$/.test(bpsText) ? Number(bpsText) : null;
    if (bps !== null) economics.vatRateBps = bps;
    else if (!bpsText && opts.editing) economics.vatRateBps = null;
    let vat = f.vatAmount.trim() ? decimalToMinor(f.vatAmount, feeDec) : null;
    if (f.vatApplicable && vat == null && feeMinor != null && bps !== null)
      vat = Math.floor((feeMinor * bps) / 10_000);
    if (vat != null) economics.vatAmountMinor = vat;
  }
  if (f.feeQuoteId.trim()) economics.feeQuoteId = f.feeQuoteId.trim();
  const rated = usesTxRate(f, opts.stablecoins, opts.rateQuoteCcys);
  const txRate = rated ? nul(f.txRate) : null;
  return {
    id: opts.draftId,
    bookedAt: fromInputDateTime(f.bookedAt, opts.offset),
    direction: f.direction,
    kind: f.kind,
    asset: f.asset.trim().toUpperCase(),
    network: nul(f.network)?.toLowerCase() ?? null,
    assetOut: nul(f.assetOut)?.toUpperCase() ?? null,
    qty: f.direction === "fee" ? "0" : f.qty.trim(),
    qtyOut: nul(f.qtyOut),
    price: rated ? txRate : nul(f.price),
    txRateNum: txRate,
    quoteCcy: f.quoteCcy.trim().toUpperCase(),
    notionalQuote: nul(f.notionalQuote),
    fee: nul(f.fee),
    feeCcy: nul(f.feeCcy)?.toUpperCase() ?? null,
    ...economics,
    settlement: f.settlement,
    venue: f.venue,
    onChain: f.onChain,
    txRef: f.txRef.trim(),
    primarySubjectId: nul(f.primarySubjectId),
    counterpartySubjectId: nul(f.counterpartySubjectId),
    fromWalletId: nul(f.fromWalletId),
    toWalletId: nul(f.toWalletId),
    note: f.note,
    ...(opts.extras ? { extras: opts.extras } : {}),
  };
}
