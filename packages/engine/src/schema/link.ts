import { z } from "zod";
import {
  SUBJECT_TX_ROLES,
  SUBJECT_WALLET_ROLES,
  WALLET_TX_SIDES,
} from "./enums.ts";
import { idSchema, isoDate, revision } from "./primitives.ts";

/**
 * Link tables are JSONL, append-only per line. The newest `rev` for an `id`
 * wins; `removed: true` is a tombstone. This keeps them sync-friendly without
 * hash-chaining them.
 */
const linkBase = {
  id: idSchema("link"),
  rev: revision,
  removed: z.boolean().default(false),
  seed: z.boolean().default(false),
};

export const subjectWalletLinkSchema = z.object({
  ...linkBase,
  subjectId: idSchema("subject"),
  walletId: idSchema("wallet"),
  role: z.enum(SUBJECT_WALLET_ROLES),
  shared: z.boolean(),
  from: isoDate.nullable(),
  to: isoDate.nullable(),
});
export type SubjectWalletLink = z.infer<typeof subjectWalletLinkSchema>;

export const walletTxLinkSchema = z.object({
  ...linkBase,
  walletId: idSchema("wallet"),
  txId: idSchema("tx"),
  side: z.enum(WALLET_TX_SIDES),
});
export type WalletTxLink = z.infer<typeof walletTxLinkSchema>;

export const subjectTxLinkSchema = z.object({
  ...linkBase,
  subjectId: idSchema("subject"),
  txId: idSchema("tx"),
  role: z.enum(SUBJECT_TX_ROLES),
});
export type SubjectTxLink = z.infer<typeof subjectTxLinkSchema>;
