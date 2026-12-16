import type { KycMethod } from "@apollo/engine/schema";
import type { SumsubOutcome } from "../../../../shared/host-ops";

/** What happened to the KYC half of "New user", shown as a banner on the user page. */
export interface NewUserKycResult {
  method: KycMethod;
  outcome?: SumsubOutcome;
  manualStatus?: string;
  error?: string;
}

/** Encoded into the user page URL (?kyc=…) so a reload keeps the banner. */
export function kycResultQuery(r: NewUserKycResult | undefined): string {
  if (!r || r.method === "skip") return "";
  if (r.method === "manual")
    return r.error
      ? `?kyc=failed&code=${encodeURIComponent(r.error)}`
      : `?kyc=manual&status=${encodeURIComponent(r.manualStatus ?? "")}`;
  if (r.outcome?.ok) return "?kyc=linked";
  return `?kyc=failed&code=${encodeURIComponent(r.outcome?.code ?? "INTERNAL")}`;
}
