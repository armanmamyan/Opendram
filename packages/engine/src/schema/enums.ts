/**
 * Locked enums for casp-vault/1. These are the product standard for the CASP
 * book (see CASP-Vault-Implementation-Plan §4). Do not add values without
 * bumping `SCHEMA_VERSION` and adding a migration.
 */

export const SCHEMA_VERSION = 2 as const;
/** Every record schema version this engine can still read (v1 is migrated on open). */
export const READABLE_SCHEMA_VERSIONS = [1, 2] as const;
export const VAULT_FORMAT = "casp-vault" as const;
export const PROTOCOL_VERSION = "casp.engine.v1" as const;
export const DEFAULT_TIMEZONE = "Asia/Yerevan" as const;

export const LOCALES = ["hy", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const SUBJECT_KINDS = ["natural_person", "legal_entity"] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

export const SUBJECT_STATUSES = [
  "draft",
  "active",
  "frozen",
  "closed",
  "rejected",
] as const;
export type SubjectStatus = (typeof SUBJECT_STATUSES)[number];

export const RISK_LEVELS = ["low", "medium", "high", "prohibited"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const KYC_LEVELS = [
  "none",
  "simplified",
  "standard",
  "enhanced",
] as const;
export type KycLevel = (typeof KYC_LEVELS)[number];

/** CASP_LEDGER_DIRECTIONAL §5 kyc_status. Moves only through applicant events. */
export const KYC_STATUSES = [
  "not_started",
  "link_issued",
  "pending",
  "need_docs",
  "approved",
  "rejected",
  "expired",
  "overridden",
] as const;
export type KycStatus = (typeof KYC_STATUSES)[number];

/** schema v1 → v2 (see vault/migrate.ts). */
export const LEGACY_KYC_STATUS_MAP: Record<string, KycStatus> = {
  missing: "not_started",
  collected: "pending",
  verified: "approved",
  failed: "rejected",
  expired: "expired",
};

/** How a new user gets KYC. Stored as the vault default in config/kyc.yaml. */
export const KYC_METHODS = ["sumsub", "manual", "skip"] as const;
export type KycMethod = (typeof KYC_METHODS)[number];

export const KYC_PROVIDERS = ["sumsub", "manual"] as const;
export type KycProvider = (typeof KYC_PROVIDERS)[number];

export const KYC_FLOWS = ["link", "manual"] as const;
export type KycFlow = (typeof KYC_FLOWS)[number];

export const AML_STATUSES = ["unknown", "clear", "review", "hit"] as const;
export type AmlStatus = (typeof AML_STATUSES)[number];

export const REVIEW_STATUSES = [
  "init",
  "pending",
  "queued",
  "completed",
  "on_hold",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const LIVENESS_STATUSES = [
  "pass",
  "fail",
  "skipped",
  "unknown",
] as const;
export type LivenessStatus = (typeof LIVENESS_STATUSES)[number];

export const KYC_EVENT_SOURCES = ["webhook", "fetch", "manual"] as const;
export type KycEventSource = (typeof KYC_EVENT_SOURCES)[number];

export const OVERRIDE_REASON_CODES = [
  "staff_review",
  "cba_instruction",
  "data_fix",
  "other",
] as const;
export type OverrideReasonCode = (typeof OVERRIDE_REASON_CODES)[number];

/** Who is at the desk. Operators cannot override the KYC booking gate. */
export const DESK_ROLES = ["owner", "compliance", "operator"] as const;
export type DeskRole = (typeof DESK_ROLES)[number];
export const OVERRIDE_ROLES: readonly DeskRole[] = ["owner", "compliance"];

export const SUMSUB_ENVIRONMENTS = ["sandbox", "production"] as const;
export type SumsubEnvironment = (typeof SUMSUB_ENVIRONMENTS)[number];

/** Types in kyc/events.jsonl. Key names follow the directional spec. */
export const KYC_EVENT_TYPES = [
  "provider.connected",
  "provider.disabled",
  "provider.tested",
  "provider.fetch_requested",
  "applicant.created",
  "applicant.link_issued",
  "applicant.status_changed",
  "applicant.fetched",
  "applicant.manual_override",
] as const;
export type KycEventType = (typeof KYC_EVENT_TYPES)[number];

export const DOC_TYPES = [
  "passport",
  "id_card",
  "residence",
  "registration",
  "other",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const FILE_KINDS = [
  "id_front",
  "id_back",
  "selfie",
  "address",
  "sof",
  "contract",
  "other",
] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const CHAINS = [
  "bitcoin",
  "ethereum",
  "tron",
  "solana",
  "other",
] as const;
export type Chain = (typeof CHAINS)[number];

export const ADDRESS_TYPES = ["custodial", "non_custodial", "unknown"] as const;
export type AddressType = (typeof ADDRESS_TYPES)[number];

export const WALLET_STATUSES = ["active", "frozen", "closed"] as const;
export type WalletStatus = (typeof WALLET_STATUSES)[number];

export const SCREENING_RESULTS = [
  "unscreened",
  "clear",
  "hit",
  "error",
] as const;
export type ScreeningResult = (typeof SCREENING_RESULTS)[number];

export const SCREENING_VENDORS = ["local", "trm", "elliptic", "other"] as const;
export type ScreeningVendor = (typeof SCREENING_VENDORS)[number];

export const SUBJECT_WALLET_ROLES = [
  "owner",
  "controller",
  "beneficiary",
  "assigned",
  "unknown",
] as const;
export type SubjectWalletRole = (typeof SUBJECT_WALLET_ROLES)[number];

export const WALLET_TX_SIDES = ["from", "to", "both", "related"] as const;
export type WalletTxSide = (typeof WALLET_TX_SIDES)[number];

export const SUBJECT_TX_ROLES = [
  "customer",
  "counterparty",
  "beneficial_owner",
  "unknown",
] as const;
export type SubjectTxRole = (typeof SUBJECT_TX_ROLES)[number];

export const TX_STATUSES = ["draft", "posted", "void", "adjustment"] as const;
export type TxStatus = (typeof TX_STATUSES)[number];

export const TX_DIRECTIONS = [
  "buy",
  "sell",
  "transfer_in",
  "transfer_out",
  "exchange",
  "fee",
  "adjustment",
  "other",
] as const;
export type TxDirection = (typeof TX_DIRECTIONS)[number];

export const TX_KINDS = [
  "spot",
  "transfer",
  "otc",
  "internal",
  "other",
] as const;
export type TxKind = (typeof TX_KINDS)[number];

export const SETTLEMENTS = ["cash", "non_cash", "mixed", "none"] as const;
export type Settlement = (typeof SETTLEMENTS)[number];

export const VENUES = ["otc_desk", "platform", "bank", "unknown"] as const;
export type Venue = (typeof VENUES)[number];

/** How the CASP was paid. Closed; new values need a spec edit. */
export const PROVIDED_RAILS = [
  "bank_transfer",
  "cash_desk",
  "card",
  "crypto_in",
  "stablecoin",
  "other",
] as const;
export type ProvidedRail = (typeof PROVIDED_RAILS)[number];

/** How value left the CASP toward the client. */
export const DISBURSED_RAILS = [
  "onchain",
  "internal_ledger",
  "bank_transfer",
  "other",
] as const;
export type DisbursedRail = (typeof DISBURSED_RAILS)[number];

export const FX_SOURCES = ["bank", "casp_desk", "oracle", "other"] as const;
export type FxSource = (typeof FX_SOURCES)[number];

export const SOURCES_OF_FUNDS = [
  "salary",
  "business",
  "savings",
  "crypto_sale",
  "third_party",
  "unknown",
] as const;
export type SourceOfFunds = (typeof SOURCES_OF_FUNDS)[number];

export const FEE_TYPES = [
  "spread",
  "commission",
  "custody",
  "withdrawal",
  "network",
  "fx",
  "other",
] as const;
export type FeeType = (typeof FEE_TYPES)[number];

export const FEE_SIDES = [
  "charged_to_customer",
  "paid_by_casp",
  "included_in_spread",
] as const;
export type FeeSide = (typeof FEE_SIDES)[number];

/** Rail lifecycle when settlement is later than the booking. */
export const RAIL_STATUSES = ["pending", "settled", "failed"] as const;
export type RailStatus = (typeof RAIL_STATUSES)[number];

/** Armenia pack: cash-desk crypto deals, 300,000.00 AMD. */
export const AM_CASH_DESK_CAP_MINOR = 30_000_000;

/** Armenian CASP service VAT, 20.00% in basis points. */
export const AM_VAT_RATE_BPS = 2000;

export const VAT_SERVICE_FEE_TYPES = [
  "commission",
  "custody",
  "withdrawal",
  "fx",
] as const;

/** Stablecoins that get a daily CBA calculation rate when config/assets.yaml does not say. */
export const DEFAULT_STABLECOINS = ["USDT", "USDC", "DAI", "EURC"] as const;

/** Suggested networks for the transaction `network` field (free text is allowed). */
export const NETWORKS = [
  "bitcoin",
  "ethereum",
  "tron",
  "solana",
  "bsc",
  "polygon",
  "arbitrum",
  "base",
  "ton",
  "other",
] as const;

/** Where a daily rate came from. v1 is manual entry of the CBA rate. */
export const RATE_SOURCES = ["cba_manual"] as const;
export type RateSource = (typeof RATE_SOURCES)[number];

/** KYT risk-factor rows on a transaction (kyt/events.jsonl). */
export const KYT_SOURCES = ["sumsub", "manual"] as const;
export type KytSource = (typeof KYT_SOURCES)[number];
export const KYT_SEVERITIES = ["low", "medium", "high", "severe"] as const;
export type KytSeverity = (typeof KYT_SEVERITIES)[number];
export const KYT_DECISIONS = ["allow", "hold", "block"] as const;
export type KytDecision = (typeof KYT_DECISIONS)[number];

/** Custom scored risk forms (config/risk-forms/*.yaml). */
export const RISK_FORM_TARGETS = ["subject", "tx"] as const;
export type RiskFormTarget = (typeof RISK_FORM_TARGETS)[number];
export const RISK_QUESTION_TYPES = [
  "choice",
  "multi",
  "boolean",
  "number",
  "text",
] as const;
export type RiskQuestionType = (typeof RISK_QUESTION_TYPES)[number];

/** Client pre-orders: demand the desk records before it has the liquidity. */
export const ORDER_SIDES = ["buy", "sell"] as const;
export type OrderSide = (typeof ORDER_SIDES)[number];
export const ORDER_STATUSES = [
  "requested",
  "quoted",
  "funded",
  "sourcing",
  "fulfilled",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const CASE_STATUSES = [
  "open",
  "in_review",
  "resolved",
  "dismissed",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const CASE_KINDS = [
  "alert",
  "review",
  "kyc_gap",
  "orphan_wallet",
  "manual",
  "other",
] as const;
export type CaseKind = (typeof CASE_KINDS)[number];

export const ID_PREFIXES = {
  subject: "SUB",
  wallet: "WAL",
  tx: "TX",
  case: "CASE",
  file: "FILE",
  link: "LNK",
  applicant: "APL",
  kycEvent: "KEV",
  connection: "PCN",
  rate: "RATE",
  kyt: "KYT",
  riskAssessment: "RAS",
  order: "ORD",
} as const;
export type IdEntity = keyof typeof ID_PREFIXES;
