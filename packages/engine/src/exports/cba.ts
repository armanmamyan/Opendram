import Big from "big.js";
import type {
  Chain,
  KycStatus,
  SubjectKind,
  SubjectStatus,
  TxDirection,
  TxStatus,
} from "../schema/enums.ts";
import { SCHEMA_VERSION, VAULT_FORMAT } from "../schema/enums.ts";
import type { AssetsConfig } from "../schema/vault-config.ts";
import type { Vault } from "../vault/vault.ts";
import { iso2ToIso3 } from "./iso3166.ts";
import type { ExportDataset, ResolvedExportScope } from "./scope.ts";

/**
 * CBA presentation layer (CASP_LEDGER_DIRECTIONAL §0, §5, §14). The vault
 * keeps its own storage vocabulary; exports translate it into the shape the
 * regulator reads: UTC timestamps with milliseconds, integer minor units,
 * ISO-3 countries, CAIP-2 chains and the locked enums from the spec.
 */

/** §5 kyc_status. The vault stores the spec enum as-is. */
export const KYC_STATUS_TO_CBA: Record<KycStatus, string> = {
  not_started: "not_started",
  link_issued: "link_issued",
  pending: "pending",
  need_docs: "need_docs",
  approved: "approved",
  rejected: "rejected",
  expired: "expired",
  overridden: "overridden",
};

/** §5 customer.status. */
export const SUBJECT_STATUS_TO_CBA: Record<SubjectStatus, string> = {
  draft: "prospect",
  active: "active",
  frozen: "restricted",
  closed: "closed",
  rejected: "closed",
};

/** §4.3 customer_type. */
export const SUBJECT_KIND_TO_CBA: Record<SubjectKind, string> = {
  natural_person: "individual",
  legal_entity: "company",
};

/** §5 tx.status. Drafts never reach exports; adjustment rows are booked. */
export const TX_STATUS_TO_CBA: Record<TxStatus, string> = {
  draft: "draft",
  posted: "booked",
  void: "reversed",
  adjustment: "booked",
};

/** §4.10 direction — value flow relative to the CASP's own books. */
export const TX_DIRECTION_TO_CBA: Record<TxDirection, string> = {
  buy: "in",
  transfer_in: "in",
  sell: "out",
  transfer_out: "out",
  fee: "out",
  exchange: "internal",
  adjustment: "internal",
  other: "internal",
  // No crypto moves on a consultancy row (qty 0, asset = valuation
  // currency); the fee is in the fee/VAT block, so it is no asset flow.
  consultancy: "internal",
};

/** §0.8 chain = CAIP-2 (mainnets; the wallet's network column keeps detail). */
export const CHAIN_TO_CAIP2: Record<Chain, string> = {
  bitcoin: "bip122:000000000019d6689c085ae165831e93",
  ethereum: "eip155:1",
  tron: "tron:0x2b6653dc",
  solana: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  other: "other",
};

/** §0.6 — any stored ISO-8601 (with offset) → UTC with milliseconds. */
export function utcMs(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toISOString();
}

/** §0.7 — decimals per asset: crypto from config/assets.yaml, fiat is 2. */
export function assetDecimals(
  assets: AssetsConfig,
  asset: string,
): number | null {
  const crypto = assets.crypto.find((a) => a.code === asset);
  if (crypto) return crypto.decimals;
  if (assets.fiat.some((a) => a.code === asset)) return 2;
  return null;
}

/** §0.7 — decimal string → integer minor units. Never a float. */
export function toMinorUnits(qty: string, decimals: number): string {
  return new Big(qty).times(new Big(10).pow(decimals)).toFixed(0);
}

/** Extra fields collect() adds to every exported subject row. */
export interface CbaSubjectFields {
  kindCba: string;
  statusCba: string;
  kycStatusCba: string;
  residencyIso3: string;
  nationalityIso3: string;
  docCountryIso3: string;
}

/** Extra fields collect() adds to every exported transaction row. */
export interface CbaTxFields {
  occurredAtUtc: string;
  statusCba: string;
  directionCba: string;
  amountMinor: string | null;
  assetDecimals: number | null;
  feeMinor: string | null;
  /** §4.10 txid — the ledger's txRef under the regulator's name. */
  txid: string;
}

/** Extra fields collect() adds to every exported wallet row. */
export interface CbaWalletFields {
  chainCaip2: string;
}

export function decorateSubjectCba<
  T extends {
    kind: SubjectKind;
    status: SubjectStatus;
    kycStatus: KycStatus;
    residency: string;
    nationality: string;
    docCountry: string;
  },
>(s: T): T & CbaSubjectFields {
  return {
    ...s,
    kindCba: SUBJECT_KIND_TO_CBA[s.kind],
    statusCba: SUBJECT_STATUS_TO_CBA[s.status],
    kycStatusCba: KYC_STATUS_TO_CBA[s.kycStatus],
    residencyIso3: iso2ToIso3(s.residency),
    nationalityIso3: iso2ToIso3(s.nationality),
    docCountryIso3: iso2ToIso3(s.docCountry),
  };
}

export function decorateTxCba<
  T extends {
    status: TxStatus;
    direction: TxDirection;
    bookedAt: string;
    asset: string;
    qty: string;
    fee: string | null;
    feeCcy: string | null;
    feeAsset?: string | null;
    feeAmountMinor?: number | null;
    txRef: string;
  },
>(t: T, assets: AssetsConfig): T & CbaTxFields {
  const decimals = assetDecimals(assets, t.asset);
  const plainFeeDecimals = t.feeCcy ? assetDecimals(assets, t.feeCcy) : null;
  const plainFeeMinor =
    t.fee && plainFeeDecimals !== null
      ? toMinorUnits(t.fee, plainFeeDecimals)
      : null;
  const feeMinor =
    t.feeAmountMinor != null ? String(t.feeAmountMinor) : plainFeeMinor;
  const feeAsset = t.feeAsset ?? t.feeCcy ?? null;
  return {
    ...t,
    occurredAtUtc: utcMs(t.bookedAt),
    statusCba: TX_STATUS_TO_CBA[t.status],
    directionCba: TX_DIRECTION_TO_CBA[t.direction],
    amountMinor: decimals === null ? null : toMinorUnits(t.qty, decimals),
    assetDecimals: decimals,
    feeMinor,
    feeAsset,
    feeAmountMinor:
      t.feeAmountMinor != null
        ? t.feeAmountMinor
        : feeMinor != null
          ? Number(feeMinor)
          : null,
    txid: t.txRef,
  };
}

export function decorateWalletCba<T extends { chain: Chain }>(
  w: T,
): T & CbaWalletFields {
  return { ...w, chainCaip2: CHAIN_TO_CAIP2[w.chain] ?? w.chain };
}

/** §14 — the provenance block every format carries. */
export interface CbaManifest {
  caspId: string;
  orgDisplayName: string;
  orgLegalName: string;
  generatedAtUtc: string;
  entrySeqFrom: number;
  entrySeqTo: number;
  headHash: string;
  scopeFrom: string | null;
  scopeTo: string | null;
  scopeSubjectId: string | null;
  scopeTxIds: string[] | null;
  includeSeed: boolean;
  packId: string;
  packVersion: number;
  vaultFormat: string;
  schemaVersion: number;
  rowCounts: {
    subjects: number;
    wallets: number;
    transactions: number;
    links: number;
  };
}

export function buildManifest(
  vault: Vault,
  scope: ResolvedExportScope,
  generatedAtUtc: string,
  counts: CbaManifest["rowCounts"],
  includedTxs: { localNo: number }[],
): CbaManifest {
  const seqs = includedTxs.map((t) => t.localNo).filter((n) => n > 0);
  return {
    caspId: vault.config.vaultId,
    orgDisplayName: vault.config.org.displayName,
    orgLegalName: vault.config.org.legalName,
    generatedAtUtc,
    entrySeqFrom: seqs.length ? Math.min(...seqs) : 0,
    entrySeqTo: seqs.length ? Math.max(...seqs) : 0,
    headHash: vault.state.chainHead,
    scopeFrom: scope.from ?? null,
    scopeTo: scope.to ?? null,
    scopeSubjectId: scope.subjectId ?? null,
    scopeTxIds: scope.txIds ?? null,
    includeSeed: scope.includeSeed,
    packId: vault.state.pack.id,
    packVersion: vault.state.pack.version,
    vaultFormat: VAULT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    rowCounts: counts,
  };
}

/**
 * §14 generalized to a period/full dump: the spec's object is per-request
 * (singular customer); an ad-hoc export carries arrays. Fields the engine
 * does not store yet (external_user_id, applicant data, cba_casp_code) are
 * emitted as null / empty rather than invented.
 *
 * Pass `profile: "generic"` for neutral rate field names (`rate_num` /
 * `rate_date`) and without CBA-only top-level keys. AM-2026 keeps the
 * historical CBA shape.
 */
export function buildCbaExportObject(
  data: ExportDataset,
  opts: { profile?: "cba" | "generic" | "mica_rts" } = {},
): unknown {
  const profile = opts.profile ?? "cba";
  const cba = profile === "cba";
  const m = data.manifest;
  return {
    casp_id: m.caspId,
    ...(cba
      ? { cba_casp_code: null, cba_ref: null }
      : { regulator_code: null, regulator_ref: null }),
    generated_at: m.generatedAtUtc,
    entry_seq_from: m.entrySeqFrom,
    entry_seq_to: m.entrySeqTo,
    head_hash: m.headHash,
    scope: {
      from: m.scopeFrom,
      to: m.scopeTo,
      subject_id: m.scopeSubjectId,
      tx_ids: m.scopeTxIds,
      include_seed: m.includeSeed,
    },
    customers: data.subjects.map((s) => ({
      customer_id: s.id,
      external_user_id: s.id,
      current_applicant_id: s.currentApplicantId,
      customer_type: s.kindCba,
      current_kyc_status: s.kycStatusCba,
      status: s.statusCba,
      risk_rating: s.risk,
      residency: s.residencyIso3,
      nationality: s.nationalityIso3,
      doc_type: s.docType,
      doc_country: s.docCountryIso3,
    })),
    applicants: data.applicants.map((a) => ({
      applicant_id: a.id,
      customer_id: a.customerId,
      provider_connection_id: a.providerConnectionId,
      provider: a.provider,
      provider_ref: a.providerRef,
      external_user_id: a.externalUserId,
      level_name: a.levelName,
      flow: a.flow,
      kyc_status: a.kycStatus,
      overridden: a.overridden,
      review_status: a.reviewStatus,
      review_answer: a.reviewAnswer,
      aml_status: a.amlStatus,
      liveness_status: a.livenessStatus,
      doc_type: a.docType,
      doc_country: a.docCountry ? iso2ToIso3(a.docCountry) : null,
      doc_valid_until: a.docValidUntil,
      created_at: new Date(a.createdAt).toISOString(),
      updated_at: new Date(a.updatedAt).toISOString(),
    })),
    wallets: data.wallets.map((w) => ({
      wallet_id: w.id,
      chain: w.chainCaip2,
      address: w.address,
      ownership: w.addressType,
      risk: w.risk,
      status: w.status,
    })),
    transactions: data.transactions.map((t) => ({
      tx_id: t.id,
      direction: t.directionCba,
      asset: t.asset,
      amount_minor: t.amountMinor,
      decimals: t.assetDecimals,
      fee_minor: t.feeMinor,
      fee_asset: t.feeAsset ?? null,
      provided_asset: t.providedAsset ?? null,
      provided_amount_minor: t.providedAmountMinor ?? null,
      provided_decimals: t.providedDecimals ?? null,
      provided_rail: t.providedRail ?? null,
      provided_rail_ref: t.providedRailRef ?? null,
      disbursed_asset: t.disbursedAsset ?? null,
      disbursed_amount_minor: t.disbursedAmountMinor ?? null,
      disbursed_decimals: t.disbursedDecimals ?? null,
      disbursed_rail: t.disbursedRail ?? null,
      fx_from: t.fxFrom ?? null,
      fx_to: t.fxTo ?? null,
      fx_rate_num: t.fxRateNum ?? null,
      fx_rate_at: t.fxRateAt ?? null,
      fx_source: t.fxSource ?? null,
      network: t.network ?? null,
      ...(cba
        ? {
            cba_rate_num: t.calcRateNum ?? null,
            cba_rate_date: t.calcRateDate ?? null,
          }
        : {
            rate_num: t.calcRateNum ?? null,
            rate_date: t.calcRateDate ?? null,
          }),
      tx_rate_num: t.txRateNum ?? null,
      source_of_funds: t.sourceOfFunds ?? null,
      fee_type: t.feeType ?? null,
      fee_amount_minor: t.feeAmountMinor ?? null,
      fee_decimals: t.feeDecimals ?? null,
      fee_side: t.feeSide ?? null,
      fee_included_in_provided: t.feeIncludedInProvided ?? null,
      vat_applicable: t.vatApplicable ?? null,
      vat_rate_bps: t.vatRateBps ?? null,
      vat_amount_minor: t.vatAmountMinor ?? null,
      fee_quote_id: t.feeQuoteId ?? null,
      txid: t.txid || null,
      status: t.statusCba,
      occurred_at: t.occurredAtUtc,
      customer_id: t.primarySubjectId,
    })),
  };
}
