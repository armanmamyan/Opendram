import { z } from "zod";
import {
  AML_STATUSES,
  DESK_ROLES,
  DOC_TYPES,
  KYC_EVENT_SOURCES,
  KYC_EVENT_TYPES,
  KYC_FLOWS,
  KYC_METHODS,
  KYC_PROVIDERS,
  KYC_STATUSES,
  LIVENESS_STATUSES,
  OVERRIDE_REASON_CODES,
  REVIEW_STATUSES,
  SUMSUB_ENVIRONMENTS,
  type KycStatus,
} from "./enums.ts";
import {
  countryCode,
  idSchema,
  isoDate,
  isoDateTime,
  sha256Ref,
} from "./primitives.ts";

/**
 * config/kyc.yaml — the org default method and the one Sumsub connection.
 * Never holds keys: those live in the OS keychain of the machine that
 * connected (see src/main/secrets.ts in the desktop app), addressed by secretRef.
 */
export const sumsubConnectionSchema = z.object({
  connectionId: idSchema("connection"),
  displayName: z.string().min(1),
  environment: z.enum(SUMSUB_ENVIRONMENTS),
  /** Exact Sumsub level name, case-sensitive. One level for the whole desk. */
  levelName: z.string().min(1),
  /** e.g. "sbx:uY…****". Enough to recognise the key, not to use it. */
  tokenMasked: z.string(),
  secretRef: z.string().min(1),
  status: z.enum(["active", "disabled"]),
  connectedAt: isoDateTime,
  lastTest: z
    .object({
      ok: z.boolean(),
      at: isoDateTime,
      code: z.string().nullable(),
    })
    .nullable(),
});
export type SumsubConnection = z.infer<typeof sumsubConnectionSchema>;

export const kycConfigSchema = z.object({
  defaultMethod: z.enum(KYC_METHODS).default("manual"),
  sumsub: sumsubConnectionSchema.nullable().default(null),
});
export type KycConfig = z.infer<typeof kycConfigSchema>;

export const DEFAULT_KYC_CONFIG: KycConfig = {
  defaultMethod: "manual",
  sumsub: null,
};

// ---- event payloads (CASP_LEDGER_DIRECTIONAL §4.2–4.7, same key names) ----

const nullableStr = z.string().nullable();

export const providerConnectedPayload = z.object({
  provider_connection_id: idSchema("connection"),
  provider: z.literal("sumsub"),
  mode: z.literal("byok"),
  display_name: z.string(),
  scopes: z.array(z.string()),
  secret_ref: z.string(),
  webhook_url: nullableStr,
  environment: z.enum(SUMSUB_ENVIRONMENTS),
  level_name: z.string(),
});

export const providerDisabledPayload = z.object({
  provider_connection_id: idSchema("connection"),
  provider: z.literal("sumsub"),
});

export const providerTestedPayload = z.object({
  provider_connection_id: idSchema("connection"),
  provider: z.literal("sumsub"),
  ok: z.boolean(),
  code: nullableStr,
});

export const fetchRequestedPayload = z.object({
  provider: z.literal("sumsub"),
  provider_ref: z.string(),
  applicant_id: idSchema("applicant"),
});

export const applicantCreatedPayload = z.object({
  applicant_id: idSchema("applicant"),
  customer_id: idSchema("subject"),
  provider_connection_id: idSchema("connection").nullable(),
  provider: z.enum(KYC_PROVIDERS),
  provider_ref: z.string(),
  external_user_id: z.string(),
  level_name: z.string(),
  flow: z.enum(KYC_FLOWS),
});

export const linkIssuedPayload = z.object({
  applicant_id: idSchema("applicant"),
  customer_id: idSchema("subject"),
  link_url: z.string().url(),
  link_expires_at: isoDateTime,
  token_ttl_sec: z.number().int().positive(),
});

/** A label Sumsub attached to the applicant (reject label, risk label, tag). */
export const riskSignalSchema = z.object({
  source: z.enum(["reject_label", "risk_label", "tag", "assessment"]),
  category: z.string(),
  code: z.string(),
});
export type RiskSignal = z.infer<typeof riskSignalSchema>;

export const statusChangedPayload = z.object({
  applicant_id: idSchema("applicant"),
  customer_id: idSchema("subject"),
  provider: z.enum(KYC_PROVIDERS),
  provider_ref: z.string(),
  source: z.enum(KYC_EVENT_SOURCES),
  review_status: z.enum(REVIEW_STATUSES).nullable(),
  review_answer: z.enum(["green", "red"]).nullable(),
  review_reject_type: z.enum(["FINAL", "RETRY"]).nullable(),
  kyc_status: z.enum(KYC_STATUSES),
  aml_status: z.enum(AML_STATUSES),
  liveness_status: z.enum(LIVENESS_STATUSES),
  doc_type: z.enum(DOC_TYPES).nullable(),
  doc_country: countryCode.nullable(),
  doc_valid_until: isoDate.nullable(),
  name_on_doc: nullableStr,
  dob_on_doc: isoDate.nullable(),
  inspection_id: nullableStr,
  note: nullableStr,
  /** Optional: absent on events written before risk signals were read. */
  risk_signals: z.array(riskSignalSchema).optional(),
  risk_score: z.number().nullable().optional(),
  review_comment: nullableStr.optional(),
});

export const manualOverridePayload = z.object({
  applicant_id: idSchema("applicant"),
  customer_id: idSchema("subject"),
  from_kyc_status: z.enum(KYC_STATUSES),
  to_kyc_status: z.enum(KYC_STATUSES),
  reason_code: z.enum(OVERRIDE_REASON_CODES),
  reason_text: z.string().min(1),
});

export type ApplicantCreatedPayload = z.infer<typeof applicantCreatedPayload>;
export type LinkIssuedPayload = z.infer<typeof linkIssuedPayload>;
export type StatusChangedPayload = z.infer<typeof statusChangedPayload>;
export type ManualOverridePayload = z.infer<typeof manualOverridePayload>;

export const KYC_PAYLOAD_SCHEMAS = {
  "provider.connected": providerConnectedPayload,
  "provider.disabled": providerDisabledPayload,
  "provider.tested": providerTestedPayload,
  "provider.fetch_requested": fetchRequestedPayload,
  "applicant.created": applicantCreatedPayload,
  "applicant.link_issued": linkIssuedPayload,
  "applicant.status_changed": statusChangedPayload,
  "applicant.fetched": statusChangedPayload,
  "applicant.manual_override": manualOverridePayload,
} as const satisfies Record<(typeof KYC_EVENT_TYPES)[number], z.ZodTypeAny>;

/** One line of kyc/events.jsonl. Hash-chained like the transaction ledger. */
export const kycEventSchema = z.object({
  seq: z.number().int().min(1),
  id: idSchema("kycEvent"),
  type: z.enum(KYC_EVENT_TYPES),
  at: isoDateTime,
  actor: z.string(),
  actorRole: z.enum(DESK_ROLES),
  subjectId: idSchema("subject").nullable(),
  applicantId: idSchema("applicant").nullable(),
  payload: z.record(z.unknown()),
  prevHash: sha256Ref,
  hash: sha256Ref,
});
export type KycEvent = z.infer<typeof kycEventSchema>;

/** Directional §6 `applicants`, rebuilt from kyc/events.jsonl on open. */
export interface Applicant {
  id: string;
  customerId: string;
  providerConnectionId: string | null;
  provider: (typeof KYC_PROVIDERS)[number];
  providerRef: string;
  externalUserId: string;
  levelName: string;
  flow: (typeof KYC_FLOWS)[number];
  kycStatus: KycStatus;
  reviewStatus: string | null;
  reviewAnswer: string | null;
  reviewRejectType: string | null;
  amlStatus: string;
  livenessStatus: string;
  docType: string | null;
  docCountry: string | null;
  docValidUntil: string | null;
  nameOnDoc: string | null;
  dobOnDoc: string | null;
  inspectionId: string | null;
  /** Labels from the last Sumsub fetch; empty for manual applicants. */
  riskSignals: RiskSignal[];
  /** Sumsub assessment total score, when the level runs a risk assessment. */
  riskScore: number | null;
  reviewComment: string | null;
  lastLinkUrl: string | null;
  lastLinkExpiresAt: string | null;
  /** Derived on read: the last link's expiry is in the past. */
  linkExpired: boolean;
  /** Current decision came from applicant.manual_override, not the provider. */
  overridden: boolean;
  overrideReason: string | null;
  lastFetchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
