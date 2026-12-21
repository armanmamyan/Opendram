import { z } from "zod";
import {
  DESK_ROLES,
  riskAnswerSchema,
  riskAssessmentSchema,
  riskFormSchema,
  type Localized,
  type RiskAnswer,
  type RiskAssessment,
  type RiskForm,
  type RiskFormTarget,
  type RiskLevel,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { sealRow, verifyRows } from "./chain.ts";
import { stringifyYaml } from "./frontmatter.ts";
import { ensureDir, writeAtomic } from "./fs.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { listKyt } from "./kyt.ts";
import { DEFAULT_RISK_FORMS } from "./risk-default.ts";
import { upsertSubject } from "./subjects.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface RiskFormListItem extends RiskForm {
  /** True while the shipped copy has never been saved into the vault. */
  builtIn: boolean;
}

export interface RiskScore {
  score: number;
  level: RiskLevel;
  breakdown: { questionId: string; label: string; weight: number }[];
  missing: string[];
}

export function labelOf(l: Localized | undefined, fallback: string): string {
  return l?.en?.trim() || l?.hy?.trim() || l?.ru?.trim() || fallback;
}

// ---- scoring (pure) -----------------------------------------------------------

function answered(a: RiskAnswer | undefined): boolean {
  if (a === undefined || a === null) return false;
  if (typeof a === "string") return a.trim() !== "";
  if (Array.isArray(a)) return a.length > 0;
  return Number.isFinite(a);
}

export function levelFor(form: RiskForm, score: number): RiskLevel {
  const t = form.thresholds;
  if (t.prohibited !== null && score >= t.prohibited) return "prohibited";
  if (score >= t.high) return "high";
  if (score >= t.medium) return "medium";
  return "low";
}

/** Sum of answer weights → level. Unknown option values score 0. */
export function scoreRiskForm(
  form: RiskForm,
  answers: Record<string, RiskAnswer>,
): RiskScore {
  const breakdown: RiskScore["breakdown"] = [];
  const missing: string[] = [];
  let score = 0;
  for (const q of form.questions) {
    const a = answers[q.id];
    if (!answered(a)) {
      if (q.required) missing.push(q.id);
      continue;
    }
    let weight = 0;
    if (q.type === "choice" || q.type === "boolean") {
      weight = q.options.find((o) => o.value === a)?.weight ?? 0;
    } else if (q.type === "multi" && Array.isArray(a)) {
      for (const v of a)
        weight += q.options.find((o) => o.value === v)?.weight ?? 0;
    } else if (q.type === "number" && typeof a === "number") {
      const band = q.bands.find(
        (b) => (b.min === null || a >= b.min) && (b.max === null || a < b.max),
      );
      weight = band?.weight ?? 0;
    }
    if (q.type !== "text")
      breakdown.push({
        questionId: q.id,
        label: labelOf(q.label, q.id),
        weight,
      });
    score += weight;
  }
  return { score, level: levelFor(form, score), breakdown, missing };
}

// ---- forms --------------------------------------------------------------------

/** Built-in forms the active pack opts into via `rules.riskFormIds`. */
function shippedRiskFormsForPack(vault: Vault): RiskForm[] {
  const ids = vault.state.pack.rules?.riskFormIds;
  // Packs that omit riskFormIds keep the historical Armenia built-in list so
  // older snapshots without a rules block still score customers.
  const allow =
    ids === undefined
      ? new Set(DEFAULT_RISK_FORMS.map((f) => f.id))
      : new Set(ids);
  return DEFAULT_RISK_FORMS.filter((f) => allow.has(f.id));
}

export function listRiskForms(
  vault: Vault,
  q: { appliesTo?: RiskFormTarget; includeArchived?: boolean } = {},
): RiskFormListItem[] {
  const out = new Map<string, RiskFormListItem>();
  for (const f of shippedRiskFormsForPack(vault))
    out.set(f.id, { ...f, builtIn: true });
  for (const f of vault.state.riskForms.values())
    out.set(f.id, { ...f, builtIn: false });
  return [...out.values()]
    .filter(
      (f) =>
        (!q.appliesTo || f.appliesTo === q.appliesTo) &&
        (q.includeArchived || f.active),
    )
    .sort((a, b) => labelOf(a.name, a.id).localeCompare(labelOf(b.name, b.id)));
}

export function getRiskForm(vault: Vault, id: string): RiskFormListItem {
  const stored = vault.state.riskForms.get(id);
  if (stored) return { ...stored, builtIn: false };
  const shipped = shippedRiskFormsForPack(vault).find((f) => f.id === id);
  if (shipped) return { ...shipped, builtIn: true };
  // Still allow fetching a known built-in by id when editing / importing,
  // even if the active pack does not list it.
  const anyShipped = DEFAULT_RISK_FORMS.find((f) => f.id === id);
  if (anyShipped) return { ...anyShipped, builtIn: true };
  throw new EngineError("NOT_FOUND", { field: "formId", detail: id });
}

function assertFormSound(form: RiskForm): void {
  const ids = new Set<string>();
  for (const q of form.questions) {
    if (ids.has(q.id))
      throw new EngineError("RISK_FORM_INVALID", {
        field: `questions.${q.id}`,
        detail: "question ids must be unique",
      });
    ids.add(q.id);
    if ((q.type === "choice" || q.type === "multi") && q.options.length < 2)
      throw new EngineError("RISK_FORM_INVALID", {
        field: `questions.${q.id}`,
        detail: "a choice question needs at least two options",
      });
    if (q.type === "boolean") {
      const values = q.options
        .map((o) => o.value)
        .sort()
        .join(",");
      if (values !== "no,yes")
        throw new EngineError("RISK_FORM_INVALID", {
          field: `questions.${q.id}`,
          detail: "a yes/no question has exactly the options yes and no",
        });
    }
    const values = new Set(q.options.map((o) => o.value));
    if (values.size !== q.options.length)
      throw new EngineError("RISK_FORM_INVALID", {
        field: `questions.${q.id}`,
        detail: "option values must be unique",
      });
  }
}

/** Save = new version. The previous version is kept under .versions/. */
export async function saveRiskForm(
  vault: Vault,
  raw: unknown,
): Promise<RiskForm> {
  vault.assertWritable();
  const draft = validate(
    riskFormSchema.omit({ version: true, updatedAt: true, updatedBy: true }),
    raw,
  );
  const previous =
    vault.state.riskForms.get(draft.id) ??
    DEFAULT_RISK_FORMS.find((f) => f.id === draft.id) ??
    null;
  const form: RiskForm = riskFormSchema.parse({
    ...draft,
    version: (previous?.version ?? 0) + 1,
    updatedAt: vault.now(),
    updatedBy: vault.actor,
  });
  assertFormSound(form);
  if (previous && vault.state.riskForms.has(draft.id))
    await writeAtomic(
      vault.paths.riskFormVersion(previous.id, previous.version),
      stringifyYaml(previous),
    );
  await ensureDir(vault.paths.riskFormsDir);
  await writeAtomic(vault.paths.riskFormYaml(form.id), stringifyYaml(form));
  vault.state.riskForms.set(form.id, form);
  await vault.audit(
    previous ? "risk_form.updated" : "risk_form.created",
    "risk_form",
    form.id,
    {
      version: form.version,
    },
  );
  return form;
}

export async function setRiskFormActive(
  vault: Vault,
  id: string,
  active: boolean,
): Promise<RiskForm> {
  const current = getRiskForm(vault, id);
  const { builtIn: _b, ...form } = current;
  return saveRiskForm(vault, { ...form, active });
}

// ---- assessments --------------------------------------------------------------

export interface RiskAssessmentItem extends RiskAssessment {
  /** Set on assessments whose level staff applied to the subject. */
  appliedAt: string | null;
}

export function listRiskAssessments(
  vault: Vault,
  q: { targetKind: RiskFormTarget; targetId: string },
): RiskAssessmentItem[] {
  const rows = vault.state.riskAssessments.filter(
    (r) => r.targetKind === q.targetKind && r.targetId === q.targetId,
  );
  const applied = new Map<string, string>();
  for (const r of rows)
    if (r.kind === "applied" && r.assessmentId)
      applied.set(r.assessmentId, r.at);
  return rows
    .filter((r) => r.kind === "assessment")
    .map((r) => ({ ...r, appliedAt: applied.get(r.id) ?? null }))
    .reverse();
}

function assertTarget(vault: Vault, kind: RiskFormTarget, id: string): void {
  const exists =
    kind === "subject" ? vault.state.subjects.has(id) : vault.state.txs.has(id);
  if (!exists)
    throw new EngineError("NOT_FOUND", { field: "targetId", detail: id });
}

/** Answers the app already knows (Sumsub AML hit, KYT severity). */
export function prefillRiskForm(
  vault: Vault,
  q: { formId: string; targetKind: RiskFormTarget; targetId: string },
): Record<string, RiskAnswer> {
  const form = getRiskForm(vault, q.formId);
  const out: Record<string, RiskAnswer> = {};
  for (const question of form.questions) {
    if (question.prefill === "sumsub.aml_hit" && q.targetKind === "subject") {
      const subject = vault.state.subjects.get(q.targetId)?.meta;
      const applicant = subject?.currentApplicantId
        ? vault.state.applicants.get(subject.currentApplicantId)
        : undefined;
      if (applicant?.amlStatus === "hit") out[question.id] = "yes";
      else if (applicant?.amlStatus === "clear") out[question.id] = "no";
    }
    if (question.prefill === "kyt.highest" && q.targetKind === "tx") {
      const highest = listKyt(vault, q.targetId).highest;
      if (highest && question.options.some((o) => o.value === highest))
        out[question.id] = highest;
    }
  }
  return out;
}

const assessInputSchema = z.object({
  formId: z.string().min(1),
  targetKind: z.enum(["subject", "tx"]),
  targetId: z.string().min(1),
  answers: z.record(riskAnswerSchema),
  note: z.string().default(""),
  actorRole: z.enum(DESK_ROLES).default("owner"),
});

async function appendAssessment(
  vault: Vault,
  row: Omit<
    RiskAssessment,
    "seq" | "id" | "actor" | "at" | "prevHash" | "hash"
  >,
): Promise<RiskAssessment> {
  const s = vault.state;
  const sealed = riskAssessmentSchema.parse(
    sealRow(
      {
        seq: s.riskAssessments.length + 1,
        id: newId("riskAssessment"),
        ...row,
        actor: vault.actor,
        at: vault.now(),
      },
      s.riskChainHead,
    ),
  );
  await appendJsonl(vault.paths.riskAssessmentsJsonl, sealed);
  s.riskAssessments.push(sealed);
  s.riskChainHead = sealed.hash;
  return sealed;
}

export async function assessRisk(
  vault: Vault,
  raw: unknown,
): Promise<RiskAssessment> {
  vault.assertWritable();
  const input = validate(assessInputSchema, raw);
  const form = getRiskForm(vault, input.formId);
  if (form.appliesTo !== input.targetKind)
    throw new EngineError("VALIDATION", {
      field: "formId",
      detail: `this form applies to ${form.appliesTo}`,
    });
  assertTarget(vault, input.targetKind, input.targetId);
  const result = scoreRiskForm(form, input.answers);
  if (result.missing.length > 0)
    throw new EngineError("REQUIRED", {
      field: `answers.${result.missing[0]}`,
      detail: result.missing.join(", "),
    });
  const row = await appendAssessment(vault, {
    kind: "assessment",
    formId: form.id,
    formVersion: form.version,
    formName: labelOf(form.name, form.id),
    targetKind: input.targetKind,
    targetId: input.targetId,
    answers: input.answers,
    breakdown: result.breakdown,
    score: result.score,
    level: result.level,
    assessmentId: null,
    previousLevel: null,
    note: input.note,
    actorRole: input.actorRole,
  });
  await vault.audit("risk.assessed", input.targetKind, input.targetId, {
    assessmentId: row.id,
    formId: form.id,
    formVersion: form.version,
    level: row.level,
    score: row.score,
  });
  return row;
}

/** Staff accepts the suggested level: the subject's risk changes, with a trail. */
export async function applyRiskAssessment(
  vault: Vault,
  q: { assessmentId: string; actorRole?: string },
): Promise<RiskAssessment> {
  vault.assertWritable();
  const a = vault.state.riskAssessments.find(
    (r) => r.id === q.assessmentId && r.kind === "assessment",
  );
  if (!a)
    throw new EngineError("NOT_FOUND", {
      field: "assessmentId",
      detail: q.assessmentId,
    });
  if (a.targetKind !== "subject")
    throw new EngineError("VALIDATION", {
      field: "assessmentId",
      detail: "only a user's risk level can be set from an assessment",
    });
  const subject = vault.state.subjects.get(a.targetId);
  if (!subject)
    throw new EngineError("NOT_FOUND", {
      field: "targetId",
      detail: a.targetId,
    });
  const previousLevel = subject.meta.risk;
  await upsertSubject(vault, {
    id: subject.meta.id,
    kind: subject.meta.kind,
    displayName: subject.meta.displayName,
    risk: a.level,
  });
  const role = DESK_ROLES.find((r) => r === q.actorRole) ?? "owner";
  return appendAssessment(vault, {
    ...a,
    kind: "applied",
    assessmentId: a.id,
    previousLevel,
    note: "",
    actorRole: role,
  });
}

export function verifyRiskChain(vault: Vault) {
  const { ok, breakAt, length } = verifyRows(vault.state.riskAssessments);
  return { ok, breakAt, length };
}
