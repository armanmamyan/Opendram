import { createHmac } from "node:crypto";
import { iso2ToIso3, iso3ToIso2 } from "../exports/iso3166.ts";
import type {
  AmlStatus,
  DocType,
  KycStatus,
  SumsubEnvironment,
} from "../schema/enums.ts";

/**
 * Sumsub adapter, pure half (CASP_KYC_CREATE_AND_BYOK §4). No I/O here: the
 * desktop main process owns fetch + keys and calls these to sign requests
 * and to normalize responses. Raw GREEN/RED never leaves this file.
 *
 * Calls allowed in v1:
 *   POST /resources/applicants?levelName=
 *   POST /resources/sdkIntegrations/levels/-/websdkLink   (hosted link)
 *   GET  /resources/applicants/{id}/one
 *   GET  /resources/applicants/-;externalUserId={id}/one
 *   POST /resources/applicants/{id}/kyt/txns/-/data       (KYT, Transaction Monitoring)
 */

export const SUMSUB_BASE_URL = "https://api.sumsub.com";
export const SUMSUB_LINK_TTL_SEC = 1800;

export interface SumsubRequest {
  method: "GET" | "POST";
  /** Path with query string — exactly what is signed. */
  path: string;
  body: string;
}

/** HMAC-SHA256 over ts + METHOD + path(+query) + body, lowercase hex. */
export function sign(
  ts: number,
  method: string,
  pathWithQuery: string,
  body: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`${ts}${method.toUpperCase()}${pathWithQuery}${body}`)
    .digest("hex");
}

export function signedHeaders(
  req: SumsubRequest,
  appToken: string,
  appSecret: string,
  nowSec = Math.floor(Date.now() / 1000),
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-App-Token": appToken,
    "X-App-Access-Ts": String(nowSec),
    "X-App-Access-Sig": sign(nowSec, req.method, req.path, req.body, appSecret),
  };
  if (req.body) headers["Content-Type"] = "application/json";
  return headers;
}

/** Sandbox app tokens start with "sbx:"; production tokens with "prd:". */
export function environmentOfToken(token: string): SumsubEnvironment | null {
  if (token.startsWith("sbx:")) return "sandbox";
  if (token.startsWith("prd:")) return "production";
  return null;
}

export function maskToken(token: string): string {
  const t = token.trim();
  if (t.length <= 8) return "****";
  return `${t.slice(0, 7)}…****`;
}

// ---- request builders -----------------------------------------------------------

export interface SumsubIdentity {
  externalUserId: string;
  type: "individual" | "company";
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  /** Company legal name when type = company. */
  legalName?: string;
  registrationNumber?: string;
  dob?: string | null;
  /** alpha-2 or "unknown"; sent as alpha-3. */
  country?: string;
}

function clean<T extends Record<string, unknown>>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(o))
    if (v !== undefined && v !== null && v !== "")
      (out as Record<string, unknown>)[k] = v;
  return out;
}

function country3(code?: string): string | undefined {
  if (!code || code === "unknown") return undefined;
  return iso2ToIso3(code);
}

export function createApplicantRequest(
  levelName: string,
  who: SumsubIdentity,
): SumsubRequest {
  const fixedInfo =
    who.type === "company"
      ? {
          companyInfo: clean({
            companyName: who.legalName,
            country: country3(who.country),
            registrationNumber: who.registrationNumber,
            email: who.email,
            phone: who.phone,
          }),
        }
      : clean({
          firstName: who.firstName,
          lastName: who.lastName,
          dob: who.dob ?? undefined,
          country: country3(who.country),
        });
  const body = JSON.stringify(
    clean({
      externalUserId: who.externalUserId,
      type: who.type === "company" ? "company" : undefined,
      email: who.email,
      phone: who.phone,
      fixedInfo: Object.keys(fixedInfo).length ? fixedInfo : undefined,
    }),
  );
  return {
    method: "POST",
    path: `/resources/applicants?levelName=${encodeURIComponent(levelName)}`,
    body,
  };
}

export function websdkLinkRequest(
  levelName: string,
  who: Pick<SumsubIdentity, "externalUserId" | "email" | "phone">,
  ttlInSecs = SUMSUB_LINK_TTL_SEC,
): SumsubRequest {
  const identifiers = clean({ email: who.email, phone: who.phone });
  return {
    method: "POST",
    path: "/resources/sdkIntegrations/levels/-/websdkLink",
    body: JSON.stringify(
      clean({
        levelName,
        userId: who.externalUserId,
        ttlInSecs,
        applicantIdentifiers: Object.keys(identifiers).length
          ? identifiers
          : undefined,
      }),
    ),
  };
}

export function getApplicantRequest(applicantId: string): SumsubRequest {
  return {
    method: "GET",
    path: `/resources/applicants/${encodeURIComponent(applicantId)}/one`,
    body: "",
  };
}

export function getByExternalIdRequest(externalUserId: string): SumsubRequest {
  return {
    method: "GET",
    path: `/resources/applicants/-;externalUserId=${encodeURIComponent(externalUserId)}/one`,
    body: "",
  };
}

/** Submit one ledger transaction to Sumsub Transaction Monitoring for scoring. */
export function kytSubmitRequest(
  applicantRef: string,
  body: SumsubKytTxn,
): SumsubRequest {
  return {
    method: "POST",
    path: `/resources/applicants/${encodeURIComponent(applicantRef)}/kyt/txns/-/data`,
    body: JSON.stringify(body),
  };
}

/** The subset of Sumsub's `finance` transaction the ledger can fill. */
export interface SumsubKytTxn {
  txnId: string;
  txnDate: string;
  type: "finance";
  info: {
    direction: "in" | "out";
    amount: number;
    currencyCode: string;
    currencyType: "crypto" | "fiat";
    paymentTxnId?: string;
    cryptoParams?: { cryptoChain?: string };
  };
  applicant: {
    type: "individual" | "company";
    externalUserId: string;
    fullName?: string;
    paymentMethod?: { type: string; accountId: string };
  };
  counterparty?: {
    type: "individual" | "company";
    externalUserId: string;
    fullName?: string;
    paymentMethod?: { type: string; accountId: string };
  };
  props?: Record<string, string>;
}

// ---- normalization --------------------------------------------------------------

export interface SumsubReview {
  reviewStatus?: string | null;
  reviewResult?: {
    reviewAnswer?: string | null;
    reviewRejectType?: string | null;
  } | null;
}

/** Spec §4 mapper. The only place that knows what GREEN / RED mean. */
export function mapReview(review: SumsubReview | null | undefined): {
  kyc_status: KycStatus;
  review_status: string | null;
  review_answer: "green" | "red" | null;
  review_reject_type: "FINAL" | "RETRY" | null;
} {
  const status = review?.reviewStatus ?? null;
  const answerRaw = review?.reviewResult?.reviewAnswer?.toUpperCase() ?? null;
  const rejectRaw =
    review?.reviewResult?.reviewRejectType?.toUpperCase() ?? null;
  const answer =
    answerRaw === "GREEN" ? "green" : answerRaw === "RED" ? "red" : null;
  const rejectType =
    rejectRaw === "FINAL" ? "FINAL" : rejectRaw === "RETRY" ? "RETRY" : null;
  let kyc: KycStatus = "not_started";
  switch (status) {
    case "init":
      kyc = "not_started";
      break;
    case "pending":
    case "queued":
    case "onHold":
    case "on_hold":
    case "prechecked":
      kyc = "pending";
      break;
    case "completed":
      if (answer === "green") kyc = "approved";
      else if (answer === "red")
        kyc = rejectType === "FINAL" ? "rejected" : "need_docs";
      else kyc = "pending";
      break;
    default:
      kyc = status ? "pending" : "not_started";
  }
  return {
    kyc_status: kyc,
    review_status: status,
    review_answer: answer,
    review_reject_type: rejectType,
  };
}

const DOC_TYPE_MAP: Record<string, DocType> = {
  PASSPORT: "passport",
  ID_CARD: "id_card",
  RESIDENCE_PERMIT: "residence",
  DRIVERS: "other",
  COMPANY_DOC: "registration",
};

interface SumsubApplicantJson {
  id?: string;
  inspectionId?: string;
  review?: SumsubReview & {
    reviewResult?: {
      rejectLabels?: string[] | null;
      clientComment?: string | null;
      moderationComment?: string | null;
    } | null;
  };
  riskLabels?: Record<string, unknown> | null;
  tags?: string[] | null;
  assessment?: { totalScore?: number | null } | null;
  info?: {
    firstName?: string;
    lastName?: string;
    dob?: string;
    idDocs?: {
      idDocType?: string;
      country?: string;
      validUntil?: string;
      firstName?: string;
      lastName?: string;
      dob?: string;
    }[];
  };
}

/** Reject/risk labels that mean a screening hit rather than a document problem. */
const AML_LABEL_RE =
  /PEP|SANCTION|ADVERSE|CRIMINAL|COMPROMISED|BLACKLIST|BLOCKLIST|WATCHLIST|AML/i;

export interface SumsubRiskSignal {
  source: "reject_label" | "risk_label" | "tag" | "assessment";
  category: string;
  code: string;
}

/** Every risk-relevant label Sumsub returned, flattened for the vault. */
export function riskSignalsOf(json: unknown): SumsubRiskSignal[] {
  const a = (json ?? {}) as SumsubApplicantJson;
  const out: SumsubRiskSignal[] = [];
  for (const code of a.review?.reviewResult?.rejectLabels ?? [])
    if (typeof code === "string")
      out.push({
        source: "reject_label",
        category: AML_LABEL_RE.test(code) ? "aml" : "review",
        code,
      });
  for (const [category, value] of Object.entries(a.riskLabels ?? {})) {
    if (!Array.isArray(value)) continue;
    for (const code of value)
      if (typeof code === "string")
        out.push({ source: "risk_label", category, code });
  }
  for (const code of a.tags ?? [])
    if (typeof code === "string")
      out.push({ source: "tag", category: "tag", code });
  return out;
}

/** AML outcome from the review: a screening label is a hit; GREEN is clear. */
export function amlStatusOf(json: unknown): AmlStatus {
  const a = (json ?? {}) as SumsubApplicantJson;
  const signals = riskSignalsOf(json);
  if (signals.some((s) => s.source === "reject_label" && s.category === "aml"))
    return "hit";
  if (signals.some((s) => s.category === "aml" || /aml/i.test(s.category)))
    return "review";
  const answer = a.review?.reviewResult?.reviewAnswer;
  if (a.review?.reviewStatus === "completed" && answer === "GREEN")
    return "clear";
  return "unknown";
}

/** GET /applicants/{id}/one → the payload `applicant.fetch.record` expects. */
export function normalizeApplicant(json: unknown): {
  review_status: string | null;
  review_answer: "green" | "red" | null;
  review_reject_type: "FINAL" | "RETRY" | null;
  kyc_status: KycStatus;
  aml_status: AmlStatus;
  liveness_status: "unknown";
  doc_type: DocType | null;
  doc_country: string | null;
  doc_valid_until: string | null;
  name_on_doc: string | null;
  dob_on_doc: string | null;
  inspection_id: string | null;
  risk_signals: SumsubRiskSignal[];
  risk_score: number | null;
  review_comment: string | null;
} {
  const a = (json ?? {}) as SumsubApplicantJson;
  const mapped = mapReview(a.review);
  const doc = a.info?.idDocs?.find((d) => d.idDocType !== "SELFIE") ?? null;
  const first = doc?.firstName ?? a.info?.firstName;
  const last = doc?.lastName ?? a.info?.lastName;
  const name = [first, last].filter(Boolean).join(" ").trim();
  const date = (v?: string) =>
    v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
  return {
    ...mapped,
    aml_status: amlStatusOf(json),
    liveness_status: "unknown",
    doc_type: doc?.idDocType ? (DOC_TYPE_MAP[doc.idDocType] ?? "other") : null,
    doc_country: doc?.country ? iso3ToIso2(doc.country) : null,
    doc_valid_until: date(doc?.validUntil),
    name_on_doc: name || null,
    dob_on_doc: date(doc?.dob ?? a.info?.dob),
    inspection_id: a.inspectionId ?? null,
    risk_signals: riskSignalsOf(json),
    risk_score:
      typeof a.assessment?.totalScore === "number"
        ? a.assessment.totalScore
        : null,
    review_comment:
      a.review?.reviewResult?.clientComment ??
      a.review?.reviewResult?.moderationComment ??
      null,
  };
}

interface SumsubKytJson {
  id?: string;
  txnId?: string;
  score?: number | null;
  review?: SumsubReview | null;
  scoringResult?: {
    score?: number | null;
    action?: string | null;
    matchedRules?: SumsubKytRuleJson[] | null;
  } | null;
  matchedRules?: SumsubKytRuleJson[] | null;
}

interface SumsubKytRuleJson {
  id?: string;
  name?: string;
  title?: string;
  score?: number | null;
  action?: string | null;
}

export interface SumsubKytResult {
  provider_ref: string | null;
  score: number | null;
  review_answer: "green" | "red" | null;
  action: string | null;
  rules: {
    id: string | null;
    name: string;
    score: number | null;
    action: string | null;
  }[];
}

/** POST …/kyt/txns/-/data → what `kyt.sumsub.record` expects. */
export function normalizeKyt(json: unknown): SumsubKytResult {
  const t = (json ?? {}) as SumsubKytJson;
  const answer = t.review?.reviewResult?.reviewAnswer;
  const rules = t.scoringResult?.matchedRules ?? t.matchedRules ?? [];
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  return {
    provider_ref: t.id ?? null,
    score: num(t.score) ?? num(t.scoringResult?.score),
    review_answer:
      answer === "GREEN" ? "green" : answer === "RED" ? "red" : null,
    action: t.scoringResult?.action ?? null,
    rules: rules.map((r) => ({
      id: r.id ?? null,
      name: r.title ?? r.name ?? r.id ?? "rule",
      score: num(r.score),
      action: r.action ?? null,
    })),
  };
}

export type SumsubErrorCode =
  | "SUMSUB_AUTH"
  | "SUMSUB_LEVEL"
  | "SUMSUB_DUPLICATE"
  | "SUMSUB_NOT_FOUND"
  | "SUMSUB_RATE_LIMIT"
  | "SUMSUB_TIMEOUT"
  | "SUMSUB_NETWORK"
  | "SUMSUB_REJECTED";

/** Spec §3.6 failure table → one code the UI can explain. */
export function classifyError(
  status: number | null,
  body: unknown,
): SumsubErrorCode {
  if (status === null) return "SUMSUB_NETWORK";
  const text =
    typeof body === "string" ? body : JSON.stringify(body ?? {}).toLowerCase();
  const lower = text.toLowerCase();
  if (status === 401 || status === 403) return "SUMSUB_AUTH";
  if (status === 409 || lower.includes("already exist"))
    return "SUMSUB_DUPLICATE";
  if (status === 404) return "SUMSUB_NOT_FOUND";
  if (status === 429) return "SUMSUB_RATE_LIMIT";
  if (status === 400 && lower.includes("level")) return "SUMSUB_LEVEL";
  if (status === 408 || status === 504) return "SUMSUB_TIMEOUT";
  return "SUMSUB_REJECTED";
}

/** Existing applicant id from a 409 body, when Sumsub includes it. */
export function duplicateApplicantId(body: unknown): string | null {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  const m = /already exists[^0-9a-f]*([0-9a-f]{24})/i.exec(text);
  return m?.[1] ?? null;
}
