import { z } from "zod";
import {
  COMMISSION_MODES,
  DEAL_DESTINATION_KINDS,
  DEAL_FIAT_DESTINATIONS,
  DEAL_FIAT_METHODS,
  DEAL_TYPES,
  DEAL_VALUATION_CCYS,
  DOC_TYPES,
  KYC_LEVELS,
  KYC_STATUSES,
  SOURCES_OF_FUNDS,
  SUBJECT_KINDS,
} from "./enums.ts";
import {
  countryCode,
  decimalString,
  idSchema,
  isoDate,
  isoDateTime,
} from "./primitives.ts";
import { companyAccountSchema } from "./vault-config.ts";

/**
 * The `deal` block of a transaction (deal version 1): one customer
 * transaction with several asset movements, named services, charges, the fiat
 * leg, computed totals and, once posted, a snapshot for reprints.
 *
 * Money is integer minor units of `valuationCcy` (2 decimals for AMD and USD).
 * Quantities and rates are decimal strings. Fields marked "computed" are
 * written by the engine (calculateDeal) on every draft save and again on
 * posting; whatever a client sends for them is overwritten.
 *
 * Drafts may hold an incomplete deal, so most inputs are nullish here and the
 * posting rules (dealIssues + the vault checks) decide what is required.
 * The block lives inside the hashed row: never add a key with a default to
 * an existing version; add a new `version` instead.
 */
export const DEAL_VERSION = 1 as const;

/** Minor-unit decimals of every valuation currency. */
export const DEAL_MINOR_DECIMALS = 2 as const;

const MAX = Number.MAX_SAFE_INTEGER;
/** A non-negative amount in minor units. */
export const minorAmount = z.number().int().min(0).max(MAX);
/** A computed amount in minor units; drafts may hold negative values. */
export const signedMinorAmount = z.number().int().min(-MAX).max(MAX);

/** Client-generated, stable across draft saves; settlement events point at it. */
export const dealRowId = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, { message: "expected letters, digits, _ or -" });

/** A reference rate kept apart from the agreed rate (e.g. the CBA calc rate). */
export const dealReferenceRateSchema = z.object({
  rate: decimalString,
  /** Currency the rate is quoted in (the CBA calc rate is AMD per unit). */
  quote: z.string().length(3),
  date: isoDate,
  /** rates/rates.jsonl row; null for a rate typed in by hand. */
  rateId: idSchema("rate").nullish(),
});
export type DealReferenceRate = z.infer<typeof dealReferenceRateSchema>;

export const dealDestinationSchema = z.object({
  kind: z.enum(DEAL_DESTINATION_KINDS),
  /** For *_wallet: a wallet record. The address is filled from it on posting. */
  walletId: idSchema("wallet").nullish(),
  address: z.string().nullish(),
  /** For *_account: a reference, never a full IBAN or card number. For
   * company_account this is the id of an org company account. */
  accountRef: z.string().nullish(),
});
export type DealDestination = z.infer<typeof dealDestinationSchema>;

/** One crypto movement. Same asset on two networks = two rows. */
export const dealMovementSchema = z.object({
  id: dealRowId,
  /** May be empty in a draft. */
  asset: z.string(),
  network: z.string(),
  qty: decimalString.nullish(),
  /** Agreed unit rate in the valuation currency. */
  rate: decimalString.nullish(),
  referenceRate: dealReferenceRateSchema.nullish(),
  /** Computed: qty × rate, rounded half-up to minor units. */
  valueMinor: signedMinorAmount.nullish(),
  destination: dealDestinationSchema.nullish(),
  /** Optional: the wallet the crypto leaves from (the customer's, on Sell). */
  sourceWalletId: idSchema("wallet").nullish(),
  transferRef: z.string().nullish(),
});
export type DealMovement = z.infer<typeof dealMovementSchema>;

export const dealServiceSchema = z.object({
  id: dealRowId,
  name: z.string(),
  priceMinor: minorAmount.nullish(),
});
export type DealService = z.infer<typeof dealServiceSchema>;

export const companyCommissionSchema = z.object({
  mode: z.enum(COMMISSION_MODES),
  /**
   * fixed: the amount in minor units, as an integer string ("11200000").
   * percent: percent of the base ("1" = 1 %, "0.25" = 0.25 %).
   */
  input: decimalString.nullish(),
  /** Computed: the base the percent applies to (stored for fixed too). */
  baseMinor: signedMinorAmount.nullish(),
  /** Computed. */
  amountMinor: signedMinorAmount.nullish(),
});
export type CompanyCommission = z.infer<typeof companyCommissionSchema>;

export const dealChargesSchema = z.object({
  exchangeCommissionMinor: minorAmount.nullish(),
  networkCommissionMinor: minorAmount.nullish(),
  otherExpensesMinor: minorAmount.nullish(),
  /** Required on posting when otherExpensesMinor > 0. */
  otherExpensesDescription: z.string().nullish(),
  companyCommission: companyCommissionSchema.nullish(),
  /** Overrides the pack default (2000 on AM-2026, else 0). */
  vatRateBps: z.number().int().min(0).max(10_000).nullish(),
});
export type DealCharges = z.infer<typeof dealChargesSchema>;

/** The fiat side. Buy/Consultancy/Exchange charges: the customer pays; Sell: payout. */
export const dealFiatSchema = z.object({
  method: z.enum(DEAL_FIAT_METHODS).nullish(),
  destination: z.enum(DEAL_FIAT_DESTINATIONS).nullish(),
  /** Reference of the account (company account id for company_account). */
  accountRef: z.string().nullish(),
  /** Bank or payment reference. */
  railRef: z.string().nullish(),
  sourceOfFunds: z.enum(SOURCES_OF_FUNDS).nullish(),
  sourceOfFundsText: z.string().nullish(),
});
export type DealFiat = z.infer<typeof dealFiatSchema>;

/** Computed by calculateDeal; the engine overwrites what a client sends. */
export const dealTotalsSchema = z.object({
  /** Effective VAT rate (deal override or pack default). */
  vatRateBps: z.number().int().min(0).max(10_000),
  /** Sum of the rounded `gives` line values (crypto the customer gives). */
  givesMinor: signedMinorAmount,
  /** Sum of the rounded `receives` line values. */
  receivesMinor: signedMinorAmount,
  servicesMinor: signedMinorAmount,
  /**
   * Buy: receives; Sell: gives; Exchange: gives (value the customer gives);
   * Consultancy: service subtotal.
   */
  grossMinor: signedMinorAmount,
  reimbursementMinor: signedMinorAmount,
  commissionBaseMinor: signedMinorAmount,
  commissionMinor: signedMinorAmount,
  /** reimbursement + company commission */
  compensationMinor: signedMinorAmount,
  vatBaseMinor: signedMinorAmount,
  vatMinor: signedMinorAmount,
  /** compensation + VAT */
  chargesMinor: signedMinorAmount,
  /** Buy/Consultancy: gross + charges. Exchange: charges. Sell: null. */
  payableMinor: signedMinorAmount.nullable(),
  /** Sell: gross − charges (may be negative in a draft). Others: null. */
  payoutMinor: signedMinorAmount.nullable(),
  /** Exchange: gives − receives, before charges. Others: null. */
  differenceMinor: signedMinorAmount.nullable(),
  /** Exchange: which side is worth more. Others: null. */
  higherSide: z.enum(["gives", "receives", "equal"]).nullable(),
  /** The fiat that moves with the customer (payable or payout). */
  fiatMinor: signedMinorAmount,
});
export type DealTotals = z.infer<typeof dealTotalsSchema>;

export const dealOperatorSchema = z.object({
  /** Desk user id; null for a guest operator with only a local name. */
  id: z.string().nullable(),
  name: z.string(),
});
export type DealOperator = z.infer<typeof dealOperatorSchema>;

/** Frozen on posting so reprints never change. */
export const dealSnapshotSchema = z.object({
  postedAt: isoDateTime,
  customer: z
    .object({
      id: idSchema("subject"),
      localNo: z.number().int().min(1),
      kind: z.enum(SUBJECT_KINDS),
      displayName: z.string(),
      legalName: z.string(),
      docType: z.enum(DOC_TYPES),
      docNumber: z.string(),
      docCountry: countryCode,
      kycStatus: z.enum(KYC_STATUSES),
      kycLevel: z.enum(KYC_LEVELS),
      kycOverridden: z.boolean(),
      kycVerifiedAt: isoDateTime.nullable(),
    })
    .nullable(),
  operator: dealOperatorSchema,
  org: z.object({
    displayName: z.string(),
    legalName: z.string(),
    address: z.string(),
    taxId: z.string(),
    registrationNumber: z.string(),
    phone: z.string(),
    email: z.string(),
    /** Only the company accounts this deal settles to. */
    accounts: z.array(companyAccountSchema),
  }),
  /** Every reference rate the deal used, one per movement that had one. */
  referenceRates: z.array(
    dealReferenceRateSchema.extend({
      movementId: dealRowId,
      asset: z.string(),
    }),
  ),
});
export type DealSnapshot = z.infer<typeof dealSnapshotSchema>;

export const dealSchema = z.object({
  version: z.literal(DEAL_VERSION),
  type: z.enum(DEAL_TYPES),
  valuationCcy: z.enum(DEAL_VALUATION_CCYS),
  operator: dealOperatorSchema.default({ id: null, name: "" }),
  /** Execution deadline; completion stays in startedAt/endedAt. */
  dueAt: isoDateTime.nullish(),
  /** Crypto the customer gives (Sell, Exchange). */
  gives: z.array(dealMovementSchema).max(100).default([]),
  /** Crypto the customer receives (Buy, Exchange). */
  receives: z.array(dealMovementSchema).max(100).default([]),
  /** Consultancy only. */
  services: z.array(dealServiceSchema).max(100).default([]),
  charges: dealChargesSchema.default({}),
  fiat: dealFiatSchema.nullish(),
  /** Printed on the customer document. The row's `note` stays internal. */
  customerComment: z.string().max(4000).default(""),
  /** Computed. */
  totals: dealTotalsSchema.nullish(),
  /** Written on posting only. */
  snapshot: dealSnapshotSchema.nullish(),
});
/** A deal as stored (parsed output). */
export type Deal = z.infer<typeof dealSchema>;
/** What a client may send (defaults and computed fields optional). */
export type DealInput = z.input<typeof dealSchema>;
