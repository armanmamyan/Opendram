import { z } from "zod";
import {
  DESK_ROLES,
  KYT_DECISIONS,
  KYT_SEVERITIES,
  KYT_SOURCES,
} from "./enums.ts";
import { idSchema, isoDateTime, sha256Ref } from "./primitives.ts";

/**
 * One line of kyt/events.jsonl: a risk factor on a transaction. Posted
 * transactions are immutable, so their risk assessment lives beside them,
 * append-only and hash-chained. A row hides an earlier one through
 * `supersedesId`; `removed: true` withdraws it. A new Sumsub batch replaces
 * the previous Sumsub batch for the same transaction.
 */
export const kytEntrySchema = z.object({
  seq: z.number().int().min(1),
  id: idSchema("kyt"),
  txId: idSchema("tx"),
  source: z.enum(KYT_SOURCES),
  /** Rows written by one Sumsub check share a batch id. */
  batchId: z.string().nullable(),
  factor: z.string().min(1),
  category: z.string(),
  severity: z.enum(KYT_SEVERITIES),
  score: z.number().nullable(),
  decision: z.enum(KYT_DECISIONS).nullable(),
  ruleId: z.string().nullable(),
  /** Sumsub's transaction id, for looking the check up in their dashboard. */
  providerRef: z.string().nullable(),
  note: z.string(),
  supersedesId: idSchema("kyt").nullable(),
  removed: z.boolean(),
  actor: z.string(),
  actorRole: z.enum(DESK_ROLES),
  at: isoDateTime,
  prevHash: sha256Ref,
  hash: sha256Ref,
});
export type KytEntry = z.infer<typeof kytEntrySchema>;

export const kytManualInputSchema = z.object({
  txId: idSchema("tx"),
  factor: z.string().trim().min(1),
  category: z.string().trim().default("manual"),
  severity: z.enum(KYT_SEVERITIES),
  score: z.number().nullable().default(null),
  decision: z.enum(KYT_DECISIONS).nullable().default(null),
  note: z.string().default(""),
  supersedesId: idSchema("kyt").nullable().default(null),
  removed: z.boolean().default(false),
  actorRole: z.enum(DESK_ROLES).default("owner"),
});
export type KytManualInput = z.infer<typeof kytManualInputSchema>;
