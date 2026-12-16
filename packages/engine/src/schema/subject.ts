import { z } from "zod";
import {
  DOC_TYPES,
  FILE_KINDS,
  KYC_LEVELS,
  KYC_STATUSES,
  RISK_LEVELS,
  SCHEMA_VERSION,
  SUBJECT_KINDS,
  SUBJECT_STATUSES,
} from "./enums.ts";
import {
  countryCode,
  idSchema,
  isoDate,
  isoDateTime,
  revision,
} from "./primitives.ts";

/** Frontmatter of subjects/SUB-….md */
export const subjectSchema = z.object({
  id: idSchema("subject"),
  schemaVersion: z.literal(SCHEMA_VERSION),
  localNo: z.number().int().min(1),
  kind: z.enum(SUBJECT_KINDS),
  status: z.enum(SUBJECT_STATUSES),
  risk: z.enum(RISK_LEVELS),
  residency: countryCode,
  kycLevel: z.enum(KYC_LEVELS),
  /** Engine-owned: denormalized from the current applicant (kyc/events.jsonl). */
  kycStatus: z.enum(KYC_STATUSES),
  /** Latest applicant the desk treats as current (spec: current_applicant_id). */
  currentApplicantId: idSchema("applicant").nullable().default(null),
  /** True when the current approval came from applicant.manual_override. */
  kycOverridden: z.boolean().default(false),
  verifiedAt: isoDateTime.nullable(),
  expiresAt: isoDate.nullable(),
  displayName: z.string().min(1),
  legalName: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  patronymic: z.string(),
  dob: isoDate.nullable(),
  nationality: countryCode,
  docType: z.enum(DOC_TYPES),
  docNumber: z.string(),
  docCountry: countryCode,
  docExpires: isoDate.nullable(),
  email: z.string(),
  phone: z.string(),
  address: z.string(),
  taxId: z.string(),
  registrationNumber: z.string(),
  notesTitle: z.string(),
  extras: z.record(z.unknown()).optional(),
  seed: z.boolean(),
  deletedAt: isoDateTime.nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  updatedBy: z.string(),
  rev: revision,
});
export type Subject = z.infer<typeof subjectSchema>;

/** Subject record as stored: frontmatter + Markdown body (narrative). */
export interface SubjectRecord {
  meta: Subject;
  body: string;
}

/**
 * Fields the UI/CLI may send on upsert. Everything else is engine-owned —
 * including KYC status, which only moves through applicant events.
 */
export const subjectInputSchema = subjectSchema
  .omit({
    kycStatus: true,
    currentApplicantId: true,
    kycOverridden: true,
    verifiedAt: true,
    id: true,
    schemaVersion: true,
    localNo: true,
    seed: true,
    deletedAt: true,
    createdAt: true,
    updatedAt: true,
    updatedBy: true,
    rev: true,
  })
  .partial()
  .extend({
    id: idSchema("subject").optional(),
    displayName: z.string().min(1),
    kind: z.enum(SUBJECT_KINDS),
    body: z.string().optional(),
  });
export type SubjectInput = z.infer<typeof subjectInputSchema>;

/** One entry in subjects/SUB-…/files.json */
export const fileEntrySchema = z.object({
  id: idSchema("file"),
  name: z.string().min(1),
  kind: z.enum(FILE_KINDS),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.number().int().min(0),
  addedAt: isoDateTime,
});
export type FileEntry = z.infer<typeof fileEntrySchema>;
export const fileListSchema = z.array(fileEntrySchema);
