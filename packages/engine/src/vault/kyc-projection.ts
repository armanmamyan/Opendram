import type {
  Applicant,
  ApplicantCreatedPayload,
  KycEvent,
  KycStatus,
  LinkIssuedPayload,
  ManualOverridePayload,
  StatusChangedPayload,
} from "../schema/index.ts";

/** Decisions a provider result may replace an override with. */
const FINAL_PROVIDER_STATUSES: readonly KycStatus[] = [
  "approved",
  "need_docs",
  "rejected",
];

/**
 * Pure reducer: one kyc/events.jsonl row → the `applicants` projection
 * (directional §6). Used on open (replay) and after every append, so the
 * in-memory read model and a cold rebuild always agree.
 */
export function applyKycEvent(
  applicants: Map<string, Applicant>,
  ev: KycEvent,
): void {
  switch (ev.type) {
    case "applicant.created": {
      const p = ev.payload as ApplicantCreatedPayload;
      applicants.set(p.applicant_id, {
        id: p.applicant_id,
        customerId: p.customer_id,
        providerConnectionId: p.provider_connection_id,
        provider: p.provider,
        providerRef: p.provider_ref,
        externalUserId: p.external_user_id,
        levelName: p.level_name,
        flow: p.flow,
        kycStatus: "not_started",
        reviewStatus: null,
        reviewAnswer: null,
        reviewRejectType: null,
        amlStatus: "unknown",
        livenessStatus: "unknown",
        docType: null,
        docCountry: null,
        docValidUntil: null,
        nameOnDoc: null,
        dobOnDoc: null,
        inspectionId: null,
        riskSignals: [],
        riskScore: null,
        reviewComment: null,
        lastLinkUrl: null,
        lastLinkExpiresAt: null,
        linkExpired: false,
        overridden: false,
        overrideReason: null,
        lastFetchedAt: null,
        createdAt: ev.at,
        updatedAt: ev.at,
      });
      return;
    }
    case "applicant.link_issued": {
      const p = ev.payload as LinkIssuedPayload;
      const a = applicants.get(p.applicant_id);
      if (!a) return;
      a.lastLinkUrl = p.link_url;
      a.lastLinkExpiresAt = p.link_expires_at;
      // A fresh link restarts the client's journey unless a decision is in.
      if (
        a.kycStatus === "not_started" ||
        a.kycStatus === "need_docs" ||
        a.kycStatus === "link_issued" ||
        a.kycStatus === "expired"
      )
        a.kycStatus = "link_issued";
      a.updatedAt = ev.at;
      return;
    }
    case "applicant.status_changed":
    case "applicant.fetched": {
      const p = ev.payload as StatusChangedPayload;
      const a = applicants.get(p.applicant_id);
      if (!a) return;
      a.reviewStatus = p.review_status;
      a.reviewAnswer = p.review_answer;
      a.reviewRejectType = p.review_reject_type;
      a.amlStatus = p.aml_status;
      a.livenessStatus = p.liveness_status;
      a.inspectionId = p.inspection_id ?? a.inspectionId;
      a.docType = p.doc_type ?? a.docType;
      a.docCountry = p.doc_country ?? a.docCountry;
      a.docValidUntil = p.doc_valid_until ?? a.docValidUntil;
      a.nameOnDoc = p.name_on_doc ?? a.nameOnDoc;
      a.dobOnDoc = p.dob_on_doc ?? a.dobOnDoc;
      if (p.risk_signals) a.riskSignals = p.risk_signals;
      if (p.risk_score !== undefined) a.riskScore = p.risk_score;
      if (p.review_comment !== undefined) a.reviewComment = p.review_comment;
      if (p.source === "fetch" || p.source === "webhook")
        a.lastFetchedAt = ev.at;
      let next = p.kyc_status;
      // Sumsub "init" while a link is out: the client simply has not started.
      if (next === "not_started" && a.lastLinkUrl) next = "link_issued";
      // An override stands until the provider reaches a real decision.
      if (a.overridden && !FINAL_PROVIDER_STATUSES.includes(next)) {
        a.updatedAt = ev.at;
        return;
      }
      if (FINAL_PROVIDER_STATUSES.includes(next)) {
        a.overridden = false;
        a.overrideReason = null;
      }
      a.kycStatus = next;
      a.updatedAt = ev.at;
      return;
    }
    case "applicant.manual_override": {
      const p = ev.payload as ManualOverridePayload;
      const a = applicants.get(p.applicant_id);
      if (!a) return;
      a.kycStatus = p.to_kyc_status;
      a.overridden = true;
      a.overrideReason = p.reason_text;
      a.updatedAt = ev.at;
      return;
    }
    default:
      return;
  }
}

/** Applicant as the UI should see it right now (link expiry is time-based). */
export function withDerived(a: Applicant, nowMs = Date.now()): Applicant {
  const expired =
    a.lastLinkExpiresAt !== null &&
    Date.parse(a.lastLinkExpiresAt) < nowMs &&
    a.kycStatus === "link_issued";
  return { ...a, linkExpired: expired };
}
