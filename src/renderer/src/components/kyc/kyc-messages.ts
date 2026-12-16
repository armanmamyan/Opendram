import type { Translate } from "@apollo/kit";
import type { SumsubOutcome } from "../../../../shared/host-ops";

const KNOWN = new Set([
  "SUMSUB_AUTH",
  "SUMSUB_LEVEL",
  "SUMSUB_DUPLICATE",
  "SUMSUB_NOT_FOUND",
  "SUMSUB_RATE_LIMIT",
  "SUMSUB_TIMEOUT",
  "SUMSUB_NETWORK",
  "SUMSUB_REJECTED",
  "SUMSUB_ENV_MISMATCH",
  "SUMSUB_KEYS_MISSING",
  "SECRETS_UNAVAILABLE",
  "NOT_CONNECTED",
  "VALIDATION",
  "KYT_NO_APPLICANT",
]);

/** One sentence for a failed Sumsub round-trip (spec §3.6 failure table). */
export function sumsubErrorText(
  t: Translate,
  outcome: Pick<SumsubOutcome, "code" | "detail"> | null,
  levelName?: string | null,
): string | null {
  if (!outcome?.code) return null;
  const base = KNOWN.has(outcome.code)
    ? t(`kyc.err.${outcome.code}`, { level: levelName ?? "" })
    : t("kyc.err.generic");
  return outcome.detail && outcome.code !== "SUMSUB_LEVEL"
    ? `${base} (${outcome.detail})`
    : base;
}
