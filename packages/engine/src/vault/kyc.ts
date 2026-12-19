import { z } from "zod";
import {
  AML_STATUSES,
  DESK_ROLES,
  DOC_TYPES,
  KYC_METHODS,
  KYC_PAYLOAD_SCHEMAS,
  KYC_STATUSES,
  OVERRIDE_REASON_CODES,
  OVERRIDE_ROLES,
  SUMSUB_ENVIRONMENTS,
  countryCode,
  isoDate,
  isoDateTime,
  kycConfigSchema,
  riskSignalSchema,
  kycEventSchema,
  subjectSchema,
  type Applicant,
  type DeskRole,
  type KycConfig,
  type KycEvent,
  type KycEventType,
  type KycStatus,
  type StatusChangedPayload,
  type Subject,
  type SumsubConnection,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { GENESIS_HASH, hashRecord } from "./canonical.ts";
import { openKycRejectedCase } from "./cases.ts";
import { writeAtomic } from "./fs.ts";
import { stringifyYaml } from "./frontmatter.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { applyKycEvent, withDerived } from "./kyc-projection.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

/**
 * KYC on the desk (CASP_KYC_CREATE_AND_BYOK). The engine never talks to
 * Sumsub: the desktop main process does the signed HTTP calls and records the
 * outcome here through the internal ops. Everything that changes a decision
 * lands in kyc/events.jsonl first, then the subject frontmatter is updated.
 */

const roleSchema = z.enum(DESK_ROLES).default("owner");

// ---- chain --------------------------------------------------------------------

async function appendKycEvent(
  vault: Vault,
  input: {
    type: KycEventType;
    actorRole: DeskRole;
    subjectId: string | null;
    applicantId: string | null;
    payload: Record<string, unknown>;
  },
): Promise<KycEvent> {
  const s = vault.state;
  const payload = KYC_PAYLOAD_SCHEMAS[input.type].parse(input.payload);
  const unhashed = {
    seq: s.kycEvents.length + 1,
    id: newId("kycEvent"),
    type: input.type,
    at: vault.now(),
    actor: vault.actor,
    actorRole: input.actorRole,
    subjectId: input.subjectId,
    applicantId: input.applicantId,
    payload,
    prevHash: s.kycChainHead,
  };
  const ev = kycEventSchema.parse({
    ...unhashed,
    hash: hashRecord(unhashed as Record<string, unknown>),
  });
  await appendJsonl(vault.paths.kycEventsJsonl, ev);
  s.kycEvents.push(ev);
  s.kycChainHead = ev.hash;
  applyKycEvent(s.applicants, ev);
  // Audit stays PII-free: type, ids, and the resulting status only.
  await vault.audit(
    ev.type,
    input.subjectId ? "subject" : "vault",
    input.subjectId ?? vault.config.vaultId,
    {
      kycEventId: ev.id,
      applicantId: input.applicantId,
      actorRole: input.actorRole,
      ...(input.applicantId
        ? { kycStatus: s.applicants.get(input.applicantId)?.kycStatus ?? null }
        : {}),
    },
  );
  return ev;
}

export function verifyKycChain(vault: Vault): {
  ok: boolean;
  breakAt: string | null;
  length: number;
} {
  let prev = GENESIS_HASH;
  for (const ev of vault.state.kycEvents) {
    if (
      ev.prevHash !== prev ||
      hashRecord(ev as unknown as Record<string, unknown>) !== ev.hash
    )
      return {
        ok: false,
        breakAt: ev.id,
        length: vault.state.kycEvents.length,
      };
    prev = ev.hash;
  }
  return { ok: true, breakAt: null, length: vault.state.kycEvents.length };
}

// ---- subject denormalization ---------------------------------------------------

function requireSubject(vault: Vault, subjectId: string) {
  const rec = vault.state.subjects.get(subjectId);
  if (!rec || rec.meta.deletedAt)
    throw new EngineError("NOT_FOUND", {
      field: "subjectId",
      detail: subjectId,
    });
  if (rec.meta.seed)
    throw new EngineError("VALIDATION", {
      field: "subjectId",
      detail: "seed rows are read-only",
    });
  return rec;
}

/** customers.current_kyc_status / current_applicant_id, spec §2.2–2.3. */
async function syncSubject(
  vault: Vault,
  subjectId: string,
  currentApplicantId?: string,
): Promise<void> {
  const rec = vault.state.subjects.get(subjectId);
  if (!rec) return;
  const applicantId = currentApplicantId ?? rec.meta.currentApplicantId;
  const a = applicantId ? vault.state.applicants.get(applicantId) : undefined;
  const kycStatus: KycStatus = a?.kycStatus ?? "not_started";
  const kycOverridden = a?.overridden ?? false;
  const now = vault.now();
  const verifiedAt =
    kycStatus === "approved"
      ? rec.meta.kycStatus === "approved" && rec.meta.verifiedAt
        ? rec.meta.verifiedAt
        : now
      : null;
  if (
    rec.meta.kycStatus === kycStatus &&
    rec.meta.kycOverridden === kycOverridden &&
    rec.meta.currentApplicantId === (applicantId ?? null) &&
    rec.meta.verifiedAt === verifiedAt
  )
    return;
  const meta: Subject = subjectSchema.parse({
    ...rec.meta,
    kycStatus,
    kycOverridden,
    currentApplicantId: applicantId ?? null,
    verifiedAt,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: rec.meta.rev + 1,
  });
  await vault.writeMarkdownRecord(
    vault.paths.subjectMd(subjectId),
    meta,
    rec.body,
  );
  vault.state.subjects.set(subjectId, { meta, body: rec.body });
  if (kycStatus === "rejected" && rec.meta.kycStatus !== "rejected")
    await openKycRejectedCase(vault, subjectId);
}

function requireApplicant(vault: Vault, applicantId: string): Applicant {
  const a = vault.state.applicants.get(applicantId);
  if (!a)
    throw new EngineError("NOT_FOUND", {
      field: "applicantId",
      detail: applicantId,
    });
  return a;
}

// ---- config ----------------------------------------------------------------------

async function saveKycConfig(
  vault: Vault,
  next: KycConfig,
): Promise<KycConfig> {
  const parsed = kycConfigSchema.parse(next);
  await writeAtomic(vault.paths.kycYaml, stringifyYaml(parsed));
  vault.state.kyc = parsed;
  return parsed;
}

export function getKycConfig(vault: Vault): KycConfig {
  return vault.state.kyc;
}

export async function setDefaultMethod(
  vault: Vault,
  raw: unknown,
): Promise<KycConfig> {
  vault.assertWritable();
  const { method } = validate(z.object({ method: z.enum(KYC_METHODS) }), raw);
  const c = vault.state.kyc;
  if (method === "sumsub" && c.sumsub?.status !== "active")
    throw new EngineError("KYC_PROVIDER_NOT_CONNECTED", { field: "method" });
  const next = await saveKycConfig(vault, { ...c, defaultMethod: method });
  await vault.audit("kyc.default_method_set", "vault", vault.config.vaultId, {
    method,
  });
  return next;
}

const connectionSaveSchema = z.object({
  displayName: z.string().min(1).default("Sumsub"),
  environment: z.enum(SUMSUB_ENVIRONMENTS),
  levelName: z.string().min(1),
  tokenMasked: z.string(),
  secretRef: z.string().min(1),
  defaultForNewUsers: z.boolean().default(false),
  test: z.object({ ok: z.boolean(), code: z.string().nullable() }),
  actorRole: roleSchema,
});

/** Internal (main process): keys already tested and stored in the keychain. */
export async function saveConnection(
  vault: Vault,
  raw: unknown,
): Promise<KycConfig> {
  vault.assertWritable();
  const input = validate(connectionSaveSchema, raw);
  const prev = vault.state.kyc.sumsub;
  const now = vault.now();
  const connection: SumsubConnection = {
    connectionId:
      prev && prev.environment === input.environment
        ? prev.connectionId
        : newId("connection"),
    displayName: input.displayName.trim() || "Sumsub",
    environment: input.environment,
    levelName: input.levelName.trim(),
    tokenMasked: input.tokenMasked,
    secretRef: input.secretRef,
    status: "active",
    connectedAt: now,
    lastTest: { ok: input.test.ok, at: now, code: input.test.code },
  };
  await appendKycEvent(vault, {
    type: "provider.connected",
    actorRole: input.actorRole,
    subjectId: null,
    applicantId: null,
    payload: {
      provider_connection_id: connection.connectionId,
      provider: "sumsub",
      mode: "byok",
      display_name: connection.displayName,
      scopes: ["applicant_create", "applicant_read"],
      secret_ref: connection.secretRef,
      webhook_url: null,
      environment: connection.environment,
      level_name: connection.levelName,
    },
  });
  return saveKycConfig(vault, {
    defaultMethod: input.defaultForNewUsers
      ? "sumsub"
      : vault.state.kyc.defaultMethod,
    sumsub: connection,
  });
}

export async function recordConnectionTest(
  vault: Vault,
  raw: unknown,
): Promise<KycConfig> {
  vault.assertWritable();
  const input = validate(
    z.object({
      ok: z.boolean(),
      code: z.string().nullable(),
      actorRole: roleSchema,
    }),
    raw,
  );
  const c = vault.state.kyc.sumsub;
  if (!c) throw new EngineError("KYC_PROVIDER_NOT_CONNECTED");
  await appendKycEvent(vault, {
    type: "provider.tested",
    actorRole: input.actorRole,
    subjectId: null,
    applicantId: null,
    payload: {
      provider_connection_id: c.connectionId,
      provider: "sumsub",
      ok: input.ok,
      code: input.code,
    },
  });
  return saveKycConfig(vault, {
    ...vault.state.kyc,
    sumsub: {
      ...c,
      lastTest: { ok: input.ok, at: vault.now(), code: input.code },
    },
  });
}

export async function disableConnection(
  vault: Vault,
  raw: unknown,
): Promise<KycConfig> {
  vault.assertWritable();
  const { actorRole } = validate(
    z.object({ actorRole: roleSchema }),
    raw ?? {},
  );
  const c = vault.state.kyc.sumsub;
  if (!c) throw new EngineError("KYC_PROVIDER_NOT_CONNECTED");
  await appendKycEvent(vault, {
    type: "provider.disabled",
    actorRole,
    subjectId: null,
    applicantId: null,
    payload: { provider_connection_id: c.connectionId, provider: "sumsub" },
  });
  return saveKycConfig(vault, {
    defaultMethod:
      vault.state.kyc.defaultMethod === "sumsub"
        ? "manual"
        : vault.state.kyc.defaultMethod,
    sumsub: { ...c, status: "disabled" },
  });
}

// ---- applicants ------------------------------------------------------------------

export function listApplicants(vault: Vault, raw: unknown): Applicant[] {
  const { subjectId } = validate(
    z.object({ subjectId: z.string().min(1) }),
    raw,
  );
  const now = Date.now();
  return [...vault.state.applicants.values()]
    .filter((a) => a.customerId === subjectId)
    .map((a) => withDerived(a, now))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getApplicant(vault: Vault, raw: unknown): Applicant {
  const { id } = validate(z.object({ id: z.string().min(1) }), raw);
  return withDerived(requireApplicant(vault, id));
}

/** Events for one subject, newest first — the KYC history on the user page. */
export function kycHistory(vault: Vault, raw: unknown): KycEvent[] {
  const { subjectId } = validate(
    z.object({ subjectId: z.string().min(1) }),
    raw,
  );
  return vault.state.kycEvents
    .filter((e) => e.subjectId === subjectId)
    .slice()
    .reverse();
}

async function createManualApplicant(
  vault: Vault,
  subjectId: string,
  actorRole: DeskRole,
): Promise<string> {
  const applicantId = newId("applicant");
  await appendKycEvent(vault, {
    type: "applicant.created",
    actorRole,
    subjectId,
    applicantId,
    payload: {
      applicant_id: applicantId,
      customer_id: subjectId,
      provider_connection_id: null,
      provider: "manual",
      provider_ref: `manual:${applicantId}`,
      external_user_id: subjectId,
      level_name: "manual",
      flow: "manual",
    },
  });
  return applicantId;
}

const MANUAL_STATUSES = [
  "pending",
  "need_docs",
  "approved",
  "rejected",
] as const;

const manualSchema = z
  .object({
    subjectId: z.string().min(1),
    kycStatus: z.enum(MANUAL_STATUSES).default("pending"),
    amlStatus: z.enum(AML_STATUSES).default("unknown"),
    docType: z.enum(DOC_TYPES).nullable().default(null),
    docCountry: countryCode.nullable().default(null),
    docValidUntil: isoDate.nullable().default(null),
    nameOnDoc: z.string().nullable().default(null),
    dobOnDoc: isoDate.nullable().default(null),
    reasonText: z.string().nullable().default(null),
    actorRole: roleSchema,
  })
  .superRefine((v, ctx) => {
    if (v.kycStatus === "rejected" && !v.reasonText?.trim())
      ctx.addIssue({
        code: "custom",
        path: ["reasonText"],
        message: "required",
      });
  });

/** Spec §2.2: applicant.created (manual) + applicant.status_changed (manual). */
export async function recordManualKyc(
  vault: Vault,
  raw: unknown,
): Promise<Applicant> {
  vault.assertWritable();
  const parsed = manualSchema.safeParse(raw);
  if (!parsed.success && parsed.error.issues[0]?.path[0] === "reasonText")
    throw new EngineError("KYC_REASON_REQUIRED", { field: "reasonText" });
  const input = validate(manualSchema, raw);
  requireSubject(vault, input.subjectId);
  const applicantId = await createManualApplicant(
    vault,
    input.subjectId,
    input.actorRole,
  );
  const payload: StatusChangedPayload = {
    applicant_id: applicantId,
    customer_id: input.subjectId,
    provider: "manual",
    provider_ref: `manual:${applicantId}`,
    source: "manual",
    review_status: "completed",
    review_answer: null,
    review_reject_type: null,
    kyc_status: input.kycStatus,
    aml_status: input.amlStatus,
    liveness_status: "unknown",
    doc_type: input.docType,
    doc_country: input.docCountry,
    doc_valid_until: input.docValidUntil,
    name_on_doc: input.nameOnDoc?.trim() || null,
    dob_on_doc: input.dobOnDoc,
    inspection_id: null,
    note: input.reasonText?.trim() || null,
  };
  await appendKycEvent(vault, {
    type: "applicant.status_changed",
    actorRole: input.actorRole,
    subjectId: input.subjectId,
    applicantId,
    payload,
  });
  await syncSubject(vault, input.subjectId, applicantId);
  return withDerived(requireApplicant(vault, applicantId));
}

const overrideSchema = z.object({
  subjectId: z.string().min(1),
  reasonText: z.string().default(""),
  reasonCode: z.enum(OVERRIDE_REASON_CODES).default("staff_review"),
  toKycStatus: z.enum(KYC_STATUSES).default("approved"),
  actorRole: roleSchema,
});

/**
 * Compliance/owner override (spec §5, locked decision 6). Not a one-trade
 * exception: it writes applicant.manual_override and the person is approved
 * from then on, visibly "overridden" rather than a provider GREEN.
 */
export async function overrideKyc(
  vault: Vault,
  raw: unknown,
): Promise<Applicant> {
  vault.assertWritable();
  const input = validate(overrideSchema, raw);
  if (!OVERRIDE_ROLES.includes(input.actorRole))
    throw new EngineError("KYC_OVERRIDE_FORBIDDEN", { field: "actorRole" });
  if (!input.reasonText.trim())
    throw new EngineError("KYC_REASON_REQUIRED", { field: "reasonText" });
  const rec = requireSubject(vault, input.subjectId);
  let applicantId = rec.meta.currentApplicantId;
  if (!applicantId || !vault.state.applicants.has(applicantId)) {
    applicantId = await createManualApplicant(
      vault,
      input.subjectId,
      input.actorRole,
    );
    await syncSubject(vault, input.subjectId, applicantId);
  }
  const from = vault.state.applicants.get(applicantId)!.kycStatus;
  await appendKycEvent(vault, {
    type: "applicant.manual_override",
    actorRole: input.actorRole,
    subjectId: input.subjectId,
    applicantId,
    payload: {
      applicant_id: applicantId,
      customer_id: input.subjectId,
      from_kyc_status: from,
      to_kyc_status: input.toKycStatus,
      reason_code: input.reasonCode,
      reason_text: input.reasonText.trim(),
    },
  });
  await syncSubject(vault, input.subjectId, applicantId);
  return withDerived(requireApplicant(vault, applicantId));
}

// ---- Sumsub outcomes (internal, main process only) ------------------------------------

export async function recordSumsubApplicant(
  vault: Vault,
  raw: unknown,
): Promise<Applicant> {
  vault.assertWritable();
  const input = validate(
    z.object({
      subjectId: z.string().min(1),
      providerRef: z.string().min(1),
      externalUserId: z.string().min(1),
      actorRole: roleSchema,
    }),
    raw,
  );
  requireSubject(vault, input.subjectId);
  const c = vault.state.kyc.sumsub;
  if (!c || c.status !== "active")
    throw new EngineError("KYC_PROVIDER_NOT_CONNECTED");
  const existing = [...vault.state.applicants.values()].find(
    (a) => a.provider === "sumsub" && a.providerRef === input.providerRef,
  );
  if (existing) {
    if (existing.customerId !== input.subjectId)
      throw new EngineError("VALIDATION", {
        field: "providerRef",
        detail: "Sumsub applicant already belongs to another user",
      });
    await syncSubject(vault, input.subjectId, existing.id);
    return withDerived(existing);
  }
  const applicantId = newId("applicant");
  await appendKycEvent(vault, {
    type: "applicant.created",
    actorRole: input.actorRole,
    subjectId: input.subjectId,
    applicantId,
    payload: {
      applicant_id: applicantId,
      customer_id: input.subjectId,
      provider_connection_id: c.connectionId,
      provider: "sumsub",
      provider_ref: input.providerRef,
      external_user_id: input.externalUserId,
      level_name: c.levelName,
      flow: "link",
    },
  });
  await syncSubject(vault, input.subjectId, applicantId);
  return withDerived(requireApplicant(vault, applicantId));
}

export async function recordLink(
  vault: Vault,
  raw: unknown,
): Promise<Applicant> {
  vault.assertWritable();
  const input = validate(
    z.object({
      applicantId: z.string().min(1),
      linkUrl: z.string().url(),
      expiresAt: isoDateTime,
      ttlSec: z.number().int().positive(),
      actorRole: roleSchema,
    }),
    raw,
  );
  const a = requireApplicant(vault, input.applicantId);
  await appendKycEvent(vault, {
    type: "applicant.link_issued",
    actorRole: input.actorRole,
    subjectId: a.customerId,
    applicantId: a.id,
    payload: {
      applicant_id: a.id,
      customer_id: a.customerId,
      link_url: input.linkUrl,
      link_expires_at: input.expiresAt,
      token_ttl_sec: input.ttlSec,
    },
  });
  await syncSubject(vault, a.customerId);
  return withDerived(requireApplicant(vault, a.id));
}

const fetchRecordSchema = z.object({
  applicantId: z.string().min(1),
  actorRole: roleSchema,
  result: z.object({
    review_status: z.string().nullable(),
    review_answer: z.enum(["green", "red"]).nullable(),
    review_reject_type: z.enum(["FINAL", "RETRY"]).nullable(),
    kyc_status: z.enum(KYC_STATUSES),
    aml_status: z.enum(AML_STATUSES).default("unknown"),
    liveness_status: z
      .enum(["pass", "fail", "skipped", "unknown"])
      .default("unknown"),
    doc_type: z.enum(DOC_TYPES).nullable().default(null),
    doc_country: countryCode.nullable().default(null),
    doc_valid_until: isoDate.nullable().default(null),
    name_on_doc: z.string().nullable().default(null),
    dob_on_doc: isoDate.nullable().default(null),
    inspection_id: z.string().nullable().default(null),
    risk_signals: z.array(riskSignalSchema).default([]),
    risk_score: z.number().nullable().default(null),
    review_comment: z.string().nullable().default(null),
  }),
});

/** Fetch = provider.fetch_requested + applicant.fetched (+ status_changed on change). */
export async function recordFetch(
  vault: Vault,
  raw: unknown,
): Promise<Applicant> {
  vault.assertWritable();
  const input = validate(fetchRecordSchema, raw);
  const a = requireApplicant(vault, input.applicantId);
  if (a.provider !== "sumsub")
    throw new EngineError("VALIDATION", {
      field: "applicantId",
      detail: "only Sumsub applicants can be fetched",
    });
  const before = a.kycStatus;
  await appendKycEvent(vault, {
    type: "provider.fetch_requested",
    actorRole: input.actorRole,
    subjectId: a.customerId,
    applicantId: a.id,
    payload: {
      provider: "sumsub",
      provider_ref: a.providerRef,
      applicant_id: a.id,
    },
  });
  const r = input.result;
  const reviewStatus = normalizeReviewStatus(r.review_status);
  const payload: StatusChangedPayload = {
    applicant_id: a.id,
    customer_id: a.customerId,
    provider: a.provider,
    provider_ref: a.providerRef,
    source: "fetch",
    review_status: reviewStatus,
    review_answer: r.review_answer,
    review_reject_type: r.review_reject_type,
    kyc_status: r.kyc_status,
    aml_status: r.aml_status,
    liveness_status: r.liveness_status,
    doc_type: r.doc_type,
    doc_country: r.doc_country,
    doc_valid_until: r.doc_valid_until,
    name_on_doc: r.name_on_doc,
    dob_on_doc: r.dob_on_doc,
    inspection_id: r.inspection_id,
    note: null,
    risk_signals: r.risk_signals,
    risk_score: r.risk_score,
    review_comment: r.review_comment,
  };
  await appendKycEvent(vault, {
    type: "applicant.fetched",
    actorRole: input.actorRole,
    subjectId: a.customerId,
    applicantId: a.id,
    payload,
  });
  if (vault.state.applicants.get(a.id)!.kycStatus !== before)
    await appendKycEvent(vault, {
      type: "applicant.status_changed",
      actorRole: input.actorRole,
      subjectId: a.customerId,
      applicantId: a.id,
      payload,
    });
  await syncSubject(vault, a.customerId);
  return withDerived(requireApplicant(vault, a.id));
}

function normalizeReviewStatus(
  v: string | null,
): StatusChangedPayload["review_status"] {
  switch (v) {
    case "init":
    case "pending":
    case "queued":
    case "completed":
      return v;
    case "onHold":
    case "on_hold":
      return "on_hold";
    default:
      return null;
  }
}

/** Booking gate (spec §5). Operators and owners alike: approve first, then book. */
export function assertKycApproved(vault: Vault, subjectId: string): void {
  const rec = vault.state.subjects.get(subjectId);
  if (!rec) return;
  if (rec.meta.kycStatus !== "approved")
    throw new EngineError("KYC_NOT_APPROVED", {
      field: "primarySubjectId",
      detail: rec.meta.kycStatus,
    });
}
