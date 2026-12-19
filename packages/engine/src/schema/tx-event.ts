import { z } from "zod";
import { DESK_ROLES, LOCALES, MOVEMENT_SETTLEMENT_STATUSES } from "./enums.ts";
import { dealRowId } from "./deal.ts";
import { idSchema, isoDateTime, sha256Ref } from "./primitives.ts";

/**
 * One line of transactions/events.jsonl: operational state that
 * changes after a transaction is posted, without touching the posted row.
 * Append-only and hash-chained like kyt/events.jsonl. The latest event of a
 * kind wins; history is kept.
 */
const base = {
  seq: z.number().int().min(1),
  id: idSchema("txEvent"),
  txId: idSchema("tx"),
  actor: z.string(),
  actorRole: z.enum(DESK_ROLES),
  at: isoDateTime,
  prevHash: sha256Ref,
  hash: sha256Ref,
};

/** "Customer signed" checkbox. Never blocks saving, posting, export or settlement. */
export const txSignatureEventSchema = z.object({
  ...base,
  type: z.literal("signature.set"),
  signed: z.boolean(),
});

/** Settlement of one deal movement; supports split and partial delivery. */
export const txSettlementEventSchema = z.object({
  ...base,
  type: z.literal("settlement.updated"),
  movementId: dealRowId,
  status: z.enum(MOVEMENT_SETTLEMENT_STATUSES),
  transferRef: z.string(),
  note: z.string(),
});

/** A customer document was exported (for reprint history). */
export const txDocumentEventSchema = z.object({
  ...base,
  type: z.literal("document.exported"),
  language: z.enum(LOCALES),
});

export const txEventSchema = z.discriminatedUnion("type", [
  txSignatureEventSchema,
  txSettlementEventSchema,
  txDocumentEventSchema,
]);
export type TxEvent = z.infer<typeof txEventSchema>;
export type TxSignatureEvent = z.infer<typeof txSignatureEventSchema>;
export type TxSettlementEvent = z.infer<typeof txSettlementEventSchema>;
export type TxDocumentEvent = z.infer<typeof txDocumentEventSchema>;

export const txSignatureInputSchema = z.object({
  txId: idSchema("tx"),
  signed: z.boolean(),
  actorRole: z.enum(DESK_ROLES).default("owner"),
});
export type TxSignatureInput = z.input<typeof txSignatureInputSchema>;

export const txSettlementInputSchema = z.object({
  txId: idSchema("tx"),
  movementId: dealRowId,
  status: z.enum(MOVEMENT_SETTLEMENT_STATUSES),
  transferRef: z.string().trim().default(""),
  note: z.string().default(""),
  actorRole: z.enum(DESK_ROLES).default("owner"),
});
export type TxSettlementInput = z.input<typeof txSettlementInputSchema>;

export const txDocumentInputSchema = z.object({
  txId: idSchema("tx"),
  language: z.enum(LOCALES),
  actorRole: z.enum(DESK_ROLES).default("owner"),
});
export type TxDocumentInput = z.input<typeof txDocumentInputSchema>;
