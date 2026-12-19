/**
 * Stable, clearly-fake ids for the sample desk. Pure constants so the UI
 * (tour targets) can import them without pulling the Node engine in.
 * Crockford base32 excludes I, L, O, U, so the kind codes avoid those letters.
 * 5 + 3 + 18 = 26 chars.
 */
export function seedUlid(
  kind: "SBJ" | "WTS" | "TXN" | "CSE" | "NKS" | "FES",
  n: number,
): string {
  return `0SEED${kind}${String(n).padStart(18, "0")}`;
}

export const SEED_IDS = {
  personA: `SUB-${seedUlid("SBJ", 1)}`,
  entity: `SUB-${seedUlid("SBJ", 2)}`,
  draftPerson: `SUB-${seedUlid("SBJ", 3)}`,
  walletA1: `WAL-${seedUlid("WTS", 1)}`,
  walletA2: `WAL-${seedUlid("WTS", 2)}`,
  walletEntity: `WAL-${seedUlid("WTS", 3)}`,
  walletOrphan: `WAL-${seedUlid("WTS", 4)}`,
  caseOrphan: `CASE-${seedUlid("CSE", 1)}`,
  /** Sample deal drafts; they live with the user's drafts, not under seed/. */
  draftDealBuy: `TX-${seedUlid("TXN", 101)}`,
  draftDealWalkIn: `TX-${seedUlid("TXN", 102)}`,
  fileA: `FILE-${seedUlid("FES", 1)}`,
} as const;
