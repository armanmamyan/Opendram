import { z } from "zod";
import {
  DESK_ROLES,
  RISK_FORM_TARGETS,
  RISK_LEVELS,
  RISK_QUESTION_TYPES,
} from "./enums.ts";
import { idSchema, isoDateTime, sha256Ref } from "./primitives.ts";

/** Text in up to three languages; the UI falls back hy → ru → en → id. */
export const localizedSchema = z
  .object({
    hy: z.string().optional(),
    ru: z.string().optional(),
    en: z.string().optional(),
  })
  .refine((v) => Boolean(v.hy?.trim() || v.ru?.trim() || v.en?.trim()), {
    message: "needs a label in at least one language",
  });
export type Localized = z.infer<typeof localizedSchema>;

const slug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-_]{0,62}$/, { message: "use a-z, 0-9, - or _" });

export const riskOptionSchema = z.object({
  value: slug,
  label: localizedSchema,
  weight: z.number(),
});
export type RiskOption = z.infer<typeof riskOptionSchema>;

/** Number answers fall into the first band whose [min, max) contains them. */
export const riskBandSchema = z.object({
  min: z.number().nullable(),
  max: z.number().nullable(),
  weight: z.number(),
});
export type RiskBand = z.infer<typeof riskBandSchema>;

/** Known data the app can pre-fill an answer from. */
export const RISK_PREFILLS = ["sumsub.aml_hit", "kyt.highest"] as const;

export const riskQuestionSchema = z.object({
  id: slug,
  label: localizedSchema,
  help: localizedSchema.optional(),
  type: z.enum(RISK_QUESTION_TYPES),
  required: z.boolean().default(false),
  /** choice / multi; boolean uses values "yes" and "no". */
  options: z.array(riskOptionSchema).default([]),
  bands: z.array(riskBandSchema).default([]),
  prefill: z.enum(RISK_PREFILLS).optional(),
});
export type RiskQuestion = z.infer<typeof riskQuestionSchema>;

/** Score ≥ threshold moves the result up a level; low is everything below medium. */
export const riskThresholdsSchema = z
  .object({
    medium: z.number(),
    high: z.number(),
    prohibited: z.number().nullable(),
  })
  .refine(
    (t) =>
      t.medium <= t.high && (t.prohibited === null || t.high <= t.prohibited),
    { message: "thresholds must rise: medium ≤ high ≤ prohibited" },
  );
export type RiskThresholds = z.infer<typeof riskThresholdsSchema>;

/** config/risk-forms/<id>.yaml */
export const riskFormSchema = z.object({
  id: slug,
  version: z.number().int().min(1),
  name: localizedSchema,
  description: localizedSchema.optional(),
  appliesTo: z.enum(RISK_FORM_TARGETS),
  active: z.boolean().default(true),
  questions: z.array(riskQuestionSchema).min(1),
  thresholds: riskThresholdsSchema,
  updatedAt: isoDateTime.optional(),
  updatedBy: z.string().optional(),
});
export type RiskForm = z.infer<typeof riskFormSchema>;

export const riskAnswerSchema = z.union([
  z.string(),
  z.array(z.string()),
  z.number(),
  z.null(),
]);
export type RiskAnswer = z.infer<typeof riskAnswerSchema>;

/**
 * One line of risk/assessments.jsonl, hash-chained. `kind: assessment` is a
 * filled form with its score frozen (the breakdown keeps it readable after
 * the form changes); `kind: applied` records that staff set the subject's
 * risk level from an assessment.
 */
export const riskAssessmentSchema = z.object({
  seq: z.number().int().min(1),
  id: idSchema("riskAssessment"),
  kind: z.enum(["assessment", "applied"]),
  formId: z.string(),
  formVersion: z.number().int().min(1),
  formName: z.string(),
  targetKind: z.enum(RISK_FORM_TARGETS),
  targetId: z.string(),
  answers: z.record(riskAnswerSchema),
  breakdown: z.array(
    z.object({ questionId: z.string(), label: z.string(), weight: z.number() }),
  ),
  score: z.number(),
  level: z.enum(RISK_LEVELS),
  /** For kind = applied: the assessment whose level was applied. */
  assessmentId: idSchema("riskAssessment").nullable(),
  previousLevel: z.enum(RISK_LEVELS).nullable(),
  note: z.string(),
  actor: z.string(),
  actorRole: z.enum(DESK_ROLES),
  at: isoDateTime,
  prevHash: sha256Ref,
  hash: sha256Ref,
});
export type RiskAssessment = z.infer<typeof riskAssessmentSchema>;
