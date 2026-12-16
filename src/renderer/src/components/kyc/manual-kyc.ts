import type { AmlStatus, DocType, Subject } from "@apollo/engine/schema";

export const MANUAL_DECISIONS = [
  "pending",
  "need_docs",
  "approved",
  "rejected",
] as const;
export type ManualDecision = (typeof MANUAL_DECISIONS)[number];

export interface ManualKycValue {
  kycStatus: ManualDecision;
  amlStatus: AmlStatus;
  docType: DocType;
  docCountry: string;
  docValidUntil: string;
  nameOnDoc: string;
  dobOnDoc: string;
  reasonText: string;
}

type Identity = Partial<
  Pick<
    Subject,
    | "firstName"
    | "lastName"
    | "legalName"
    | "displayName"
    | "dob"
    | "docType"
    | "docCountry"
    | "docExpires"
    | "kind"
  >
>;

/** Spec §3.3 defaults: name_on_doc = first + last, dob_on_doc = dob. */
export function manualDefaults(s: Identity): ManualKycValue {
  const name =
    s.kind === "legal_entity"
      ? s.legalName || s.displayName || ""
      : [s.firstName, s.lastName].filter(Boolean).join(" ") ||
        s.displayName ||
        "";
  return {
    kycStatus: "pending",
    amlStatus: "unknown",
    docType: s.docType ?? "passport",
    docCountry: s.docCountry && s.docCountry !== "unknown" ? s.docCountry : "",
    docValidUntil: s.docExpires ?? "",
    nameOnDoc: name,
    dobOnDoc: s.dob ?? "",
    reasonText: "",
  };
}

/** Fill blanks from the identity the operator just typed, then build the op payload. */
export function manualPayload(
  subjectId: string,
  v: ManualKycValue,
  identity: Identity,
) {
  const d = manualDefaults(identity);
  const or = (a: string, b: string) => (a.trim() ? a.trim() : b.trim());
  const country = or(v.docCountry, d.docCountry).toUpperCase();
  return {
    subjectId,
    kycStatus: v.kycStatus,
    amlStatus: v.amlStatus,
    docType: v.docType,
    docCountry: /^[A-Z]{2}$/.test(country) ? country : null,
    docValidUntil: or(v.docValidUntil, d.docValidUntil) || null,
    nameOnDoc: or(v.nameOnDoc, d.nameOnDoc) || null,
    dobOnDoc: or(v.dobOnDoc, d.dobOnDoc) || null,
    reasonText: v.reasonText.trim() || null,
  };
}

export function manualNeedsReason(v: ManualKycValue): boolean {
  return v.kycStatus === "rejected" && !v.reasonText.trim();
}
