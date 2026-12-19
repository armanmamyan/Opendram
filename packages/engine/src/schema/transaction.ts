import { z } from "zod";
import {
  DISBURSED_RAILS,
  FEE_SIDES,
  FEE_TYPES,
  FX_SOURCES,
  PROVIDED_RAILS,
  RAIL_STATUSES,
  SCHEMA_VERSION,
  SETTLEMENTS,
  SOURCES_OF_FUNDS,
  TX_DIRECTIONS,
  TX_KINDS,
  TX_STATUSES,
  VENUES,
} from "./enums.ts";
import {
  decimalString,
  idSchema,
  isoDate,
  isoDateTime,
  nullableDecimalString,
  revision,
  sha256Ref,
} from "./primitives.ts";
import { dealSchema } from "./deal.ts";

/**
 * Funding, FX, source of funds, and the service-fee block.
 * Every key is nullish with no default: rows that do not use a key leave it
 * off the hashed object.
 */
const minor = z.number().int().nonnegative();
const economicsFields = {
  // Optional: only rows tied to an order carry them.
  orderId: idSchema("order").optional(),
  orderRole: z.enum(["sourcing", "fulfil"]).optional(),
  providedAsset: z.string().min(1).nullish(),
  providedAmountMinor: minor.nullish(),
  providedDecimals: z.number().int().nonnegative().nullish(),
  providedRail: z.enum(PROVIDED_RAILS).nullish(),
  providedRailRef: z.string().nullish(),
  providedAccountRef: z.string().nullish(),
  disbursedAsset: z.string().min(1).nullish(),
  disbursedAmountMinor: minor.nullish(),
  disbursedDecimals: z.number().int().nonnegative().nullish(),
  disbursedRail: z.enum(DISBURSED_RAILS).nullish(),
  fxFrom: z.string().min(1).nullish(),
  fxTo: z.string().min(1).nullish(),
  fxRateNum: decimalString.nullish(),
  fxRateAt: isoDateTime.nullish(),
  fxSource: z.enum(FX_SOURCES).nullish(),
  sourceOfFunds: z.enum(SOURCES_OF_FUNDS).nullish(),
  sourceOfFundsText: z.string().nullish(),
  feeType: z.enum(FEE_TYPES).nullish(),
  feeAsset: z.string().min(1).nullish(),
  feeAmountMinor: minor.nullish(),
  feeDecimals: z.number().int().nonnegative().nullish(),
  feeSide: z.enum(FEE_SIDES).nullish(),
  feeIncludedInProvided: z.boolean().nullish(),
  vatApplicable: z.boolean().nullish(),
  vatRateBps: z.number().int().nonnegative().nullish(),
  vatAmountMinor: minor.nullish(),
  feeQuoteId: z.string().nullish(),
  relatedId: idSchema("tx").nullish(),
  railStatus: z.enum(RAIL_STATUSES).nullish(),
  /** Blockchain network the asset moved on (e.g. tron for USDT-TRC20). */
  network: z.string().min(1).nullish(),
  /** CBA calculation rate (AMD per unit), snapshotted from rates/ at posting. */
  calcRateNum: decimalString.nullish(),
  calcRateDate: isoDate.nullish(),
  calcRateId: idSchema("rate").nullish(),
  /** The rate the deal was actually done at (AMD per unit). */
  txRateNum: decimalString.nullish(),
  /** Optional: when work on the deal began and when it was completed. */
  startedAt: isoDateTime.nullish(),
  endedAt: isoDateTime.nullish(),
  /**
   * One customer deal with several movements (schema/deal.ts). When
   * present, the engine derives the top-level ledger fields from it.
   */
  deal: dealSchema.nullish(),
};

/**
 * One JSONL line in transactions/YYYY/MM.jsonl. Posted, void and adjustment
 * rows are hash-chained and append-only. Drafts live in transactions/drafts/
 * as single JSON files and are not chained.
 */
export const transactionSchema = z.object({
  id: idSchema("tx"),
  schemaVersion: z.literal(SCHEMA_VERSION),
  localNo: z.number().int().min(1),
  status: z.enum(TX_STATUSES),
  bookedAt: isoDateTime,
  valueAt: isoDateTime,
  direction: z.enum(TX_DIRECTIONS),
  kind: z.enum(TX_KINDS),
  asset: z.string().min(1),
  assetOut: z.string().nullable(),
  qty: decimalString,
  qtyOut: nullableDecimalString,
  price: nullableDecimalString,
  quoteCcy: z.string().min(3).max(3),
  notionalQuote: nullableDecimalString,
  fee: nullableDecimalString,
  feeCcy: z.string().nullable(),
  settlement: z.enum(SETTLEMENTS),
  venue: z.enum(VENUES),
  onChain: z.boolean(),
  txRef: z.string(),
  fromWalletId: idSchema("wallet").nullable(),
  toWalletId: idSchema("wallet").nullable(),
  primarySubjectId: idSchema("subject").nullable(),
  counterpartySubjectId: idSchema("subject").nullable(),
  note: z.string(),
  ...economicsFields,
  extras: z.record(z.unknown()).optional(),
  /** For void/adjustment rows: the posted row this one replaces. */
  replacesId: idSchema("tx").nullable(),
  seed: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  updatedBy: z.string(),
  rev: revision,
  prevHash: sha256Ref,
  hash: sha256Ref,
});
export type Transaction = z.infer<typeof transactionSchema>;

/** A draft has every business field but no chain fields and no localNo yet. */
export const transactionDraftSchema = transactionSchema
  .omit({
    prevHash: true,
    hash: true,
    status: true,
    replacesId: true,
    seed: true,
    localNo: true,
  })
  .extend({ status: z.literal("draft"), localNo: z.number().int().min(0) });
export type TransactionDraft = z.infer<typeof transactionDraftSchema>;

export const transactionInputSchema = z.object({
  id: idSchema("tx").optional(),
  bookedAt: isoDateTime,
  valueAt: isoDateTime.optional(),
  direction: z.enum(TX_DIRECTIONS),
  kind: z.enum(TX_KINDS).default("spot"),
  asset: z.string().min(1),
  assetOut: z.string().nullable().default(null),
  qty: decimalString,
  qtyOut: nullableDecimalString.default(null),
  price: nullableDecimalString.default(null),
  quoteCcy: z.string().length(3).default("USD"),
  notionalQuote: nullableDecimalString.default(null),
  fee: nullableDecimalString.default(null),
  feeCcy: z.string().nullable().default(null),
  settlement: z.enum(SETTLEMENTS).default("non_cash"),
  venue: z.enum(VENUES).default("otc_desk"),
  onChain: z.boolean().default(false),
  txRef: z.string().default(""),
  fromWalletId: idSchema("wallet").nullable().default(null),
  toWalletId: idSchema("wallet").nullable().default(null),
  primarySubjectId: idSchema("subject").nullable().default(null),
  counterpartySubjectId: idSchema("subject").nullable().default(null),
  note: z.string().default(""),
  ...economicsFields,
  extras: z.record(z.unknown()).optional(),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;
