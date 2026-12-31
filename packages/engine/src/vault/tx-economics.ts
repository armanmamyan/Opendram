import { EngineError } from "../protocol/errors.ts";
import { VAT_SERVICE_FEE_TYPES, type FeeType } from "../schema/enums.ts";
import type { PackResolved } from "../schema/pack.ts";

/**
 * Mutable slice of a transaction the funding rules read and, for Armenia VAT
 * defaults, fill in before the row is hashed.
 */
export interface EconomicsInput {
  direction: string;
  qty: string;
  asset?: string;
  providedAsset?: string | null;
  providedAmountMinor?: number | null;
  providedDecimals?: number | null;
  providedRail?: string | null;
  providedRailRef?: string | null;
  providedAccountRef?: string | null;
  disbursedAsset?: string | null;
  disbursedAmountMinor?: number | null;
  disbursedDecimals?: number | null;
  disbursedRail?: string | null;
  fxFrom?: string | null;
  fxTo?: string | null;
  fxRateNum?: string | null;
  fxSource?: string | null;
  sourceOfFunds?: string | null;
  feeType?: FeeType | string | null;
  feeAsset?: string | null;
  feeAmountMinor?: number | null;
  feeDecimals?: number | null;
  feeSide?: string | null;
  vatApplicable?: boolean | null;
  vatRateBps?: number | null;
  vatAmountMinor?: number | null;
  relatedId?: string | null;
}

const PROVIDED_CORE = [
  "providedAsset",
  "providedAmountMinor",
  "providedDecimals",
  "providedRail",
] as const;

const DISBURSED_CORE = [
  "disbursedAsset",
  "disbursedAmountMinor",
  "disbursedDecimals",
  "disbursedRail",
] as const;

const FIAT_IN_RAILS = new Set(["bank_transfer", "cash_desk", "card"]);
const SERVICE_FEES = new Set<string>(VAT_SERVICE_FEE_TYPES);

/** Full IBAN, or a value that is only a card number. */
const IBAN_RE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i;
const PAN_RE = /^\d{13,19}$/;

function present(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

function isZeroQty(qty: string): boolean {
  return /^0+(\.0+)?$/.test(qty);
}

export function assertRefSafe(
  field: string,
  value: string | null | undefined,
): void {
  if (!present(value)) return;
  const compact = String(value).replace(/[\s-]/g, "");
  if (IBAN_RE.test(compact) || PAN_RE.test(compact))
    throw new EngineError("VALIDATION", {
      field,
      detail: "store a reference, not a full IBAN or card number",
    });
}

function requireGroup(
  tx: EconomicsInput,
  keys: readonly (keyof EconomicsInput)[],
  field: string,
): void {
  const any = keys.some((k) => present(tx[k]));
  if (!any) return;
  const missing = keys.filter((k) => !present(tx[k]));
  if (missing.length > 0)
    throw new EngineError("REQUIRED", {
      field,
      detail: missing.join(", "),
    });
}

/**
 * Pack economics defaults (VAT, cash desk), then the closed rules for rails,
 * fees, and FX. Mutates `tx` only to fill omitted VAT flags. Does not touch
 * rows that never reach posting.
 */
export function applyEconomicsRules(
  tx: EconomicsInput,
  pack: Pick<PackResolved, "id" | "rules">,
): void {
  const vatDefault = pack.rules?.economics?.vatRateBpsDefault;
  if (vatDefault != null && vatDefault > 0) {
    const customerService =
      tx.feeSide === "charged_to_customer" &&
      tx.feeType != null &&
      SERVICE_FEES.has(tx.feeType);
    const caspPays = tx.feeSide === "paid_by_casp" || tx.feeType === "network";
    if (tx.vatApplicable == null) {
      if (customerService) tx.vatApplicable = true;
      else if (caspPays) tx.vatApplicable = false;
    }
    if (tx.vatApplicable === true && tx.vatRateBps == null)
      tx.vatRateBps = vatDefault;
  }

  requireGroup(tx, PROVIDED_CORE, "providedAsset");
  requireGroup(tx, DISBURSED_CORE, "disbursedAsset");

  if (
    present(tx.providedAsset) &&
    present(tx.disbursedAsset) &&
    tx.providedAsset !== tx.disbursedAsset &&
    (!present(tx.fxFrom) ||
      !present(tx.fxTo) ||
      !present(tx.fxRateNum) ||
      !present(tx.fxSource))
  )
    throw new EngineError("REQUIRED", { field: "fxRateNum" });

  if (tx.feeAmountMinor != null && tx.feeAmountMinor > 0) {
    for (const field of [
      "feeType",
      "feeAsset",
      "feeDecimals",
      "feeSide",
    ] as const) {
      if (!present(tx[field])) throw new EngineError("REQUIRED", { field });
    }
  }

  if (tx.direction === "fee") {
    for (const field of [
      "feeType",
      "feeAsset",
      "feeAmountMinor",
      "feeDecimals",
      "feeSide",
    ] as const) {
      if (!present(tx[field]) && tx[field] !== 0)
        throw new EngineError("REQUIRED", { field });
    }
    if (!isZeroQty(tx.qty))
      throw new EngineError("VALIDATION", {
        field: "qty",
        detail: "a fee row books 0; the charge lives in the fee block",
      });
    if (
      PROVIDED_CORE.some((k) => present(tx[k])) ||
      DISBURSED_CORE.some((k) => present(tx[k]))
    )
      throw new EngineError("VALIDATION", {
        field: "providedAsset",
        detail: "a fee row has no provided or disbursed leg",
      });
  }

  if (
    present(tx.providedRail) &&
    FIAT_IN_RAILS.has(String(tx.providedRail)) &&
    !present(tx.sourceOfFunds)
  )
    throw new EngineError("REQUIRED", { field: "sourceOfFunds" });

  if (tx.vatApplicable === true) {
    if (tx.vatRateBps == null)
      throw new EngineError("REQUIRED", { field: "vatRateBps" });
    if (tx.vatAmountMinor == null)
      throw new EngineError("REQUIRED", { field: "vatAmountMinor" });
  }

  const cashDesk = pack.rules?.economics?.cashDesk;
  if (cashDesk && tx.providedRail === "cash_desk") {
    const decimals = cashDesk.decimals ?? 2;
    if (tx.providedAsset !== cashDesk.ccy || tx.providedDecimals !== decimals)
      throw new EngineError("VALIDATION", {
        field: "providedAsset",
        detail: `cash desk on ${pack.id} is ${cashDesk.ccy} with ${decimals} decimals`,
      });
    if ((tx.providedAmountMinor ?? 0) > cashDesk.capMinor)
      throw new EngineError("VALIDATION", {
        field: "providedAmountMinor",
        detail: `cash desk cap is ${(cashDesk.capMinor / 10 ** decimals).toFixed(decimals)} ${cashDesk.ccy}`,
      });
  }

  assertRefSafe("providedAccountRef", tx.providedAccountRef);
  assertRefSafe("providedRailRef", tx.providedRailRef);

  const record = tx as unknown as Record<string, unknown>;
  for (const key of ECONOMICS_KEYS) {
    if (record[key] === null || record[key] === undefined) delete record[key];
  }
}

const ECONOMICS_KEYS = [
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
  "fxFrom",
  "fxTo",
  "fxRateNum",
  "fxRateAt",
  "fxSource",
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
  "feeQuoteId",
  "relatedId",
  "railStatus",
  "network",
  "calcRateNum",
  "calcRateDate",
  "calcRateId",
  "txRateNum",
] as const;
