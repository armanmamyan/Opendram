import { z } from "zod";

/**
 * Files under `proposals/*.json`. Agents write these; the operator applies
 * them in the app. Kinds are a subset of mutating ops that do not touch the
 * posted hash chain.
 */
export const PROPOSAL_KINDS = [
  "subject.upsert",
  "wallet.upsert",
  "case.upsert",
  "link.subjectWallet.set",
  "link.subjectTx.set",
  "link.walletTx.set",
  "tx.draft.save",
] as const;

export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export const proposalSchema = z.object({
  kind: z.enum(PROPOSAL_KINDS),
  payload: z.unknown(),
  note: z.string().optional(),
});

export type Proposal = z.infer<typeof proposalSchema>;

export interface ProposalListItem {
  file: string;
  kind: ProposalKind | null;
  note: string | null;
  valid: boolean;
  error: string | null;
}
