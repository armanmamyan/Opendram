import { z } from "zod";
import { CASE_KINDS, CASE_STATUSES, SCHEMA_VERSION } from "./enums.ts";
import { idSchema, isoDateTime, revision } from "./primitives.ts";

/** Frontmatter of cases/CASE-….md; body = the officer's notes. */
export const caseSchema = z.object({
  id: idSchema("case"),
  schemaVersion: z.literal(SCHEMA_VERSION),
  localNo: z.number().int().min(1),
  title: z.string().min(1),
  kind: z.enum(CASE_KINDS),
  status: z.enum(CASE_STATUSES),
  subjectId: idSchema("subject").nullable(),
  walletId: idSchema("wallet").nullable(),
  txId: idSchema("tx").nullable(),
  seed: z.boolean(),
  openedAt: isoDateTime,
  resolvedAt: isoDateTime.nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  updatedBy: z.string(),
  rev: revision,
});
export type CaseRecordMeta = z.infer<typeof caseSchema>;

export interface CaseRecord {
  meta: CaseRecordMeta;
  body: string;
}

export const caseInputSchema = caseSchema
  .omit({
    id: true,
    schemaVersion: true,
    localNo: true,
    seed: true,
    openedAt: true,
    resolvedAt: true,
    createdAt: true,
    updatedAt: true,
    updatedBy: true,
    rev: true,
  })
  .partial()
  .extend({
    id: idSchema("case").optional(),
    title: z.string().min(1),
    body: z.string().optional(),
  });
export type CaseInput = z.infer<typeof caseInputSchema>;
