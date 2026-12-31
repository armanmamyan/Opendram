import { z } from "zod";
import {
  SCHEMA_VERSION,
  subjectInputSchema,
  subjectSchema,
  type Subject,
  type SubjectInput,
  type SubjectRecord,
  type SubjectStatus,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import type { PackWriteWarning } from "../schema/pack.ts";
import {
  checkRequired,
  collectPackWarnings,
  packDefaults,
  validateExtras,
} from "./pack-apply.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface SubjectListItem extends Subject {
  walletCount: number;
  txCount: number;
  fileCount: number;
  openCaseCount: number;
}

export interface SubjectListQuery {
  query?: string;
  status?: SubjectStatus | "all";
  kycStatus?: Subject["kycStatus"];
  includeDeleted?: boolean;
  limit?: number;
}

export function listSubjects(
  vault: Vault,
  q: SubjectListQuery = {},
): SubjectListItem[] {
  const s = vault.state;
  const needle = q.query?.trim().toLowerCase();
  // Wallet address and label find the customer the wallet belongs to.
  const walletText = new Map<string, string>();
  if (needle)
    for (const l of s.subjectWallets.values()) {
      const w = s.wallets.get(l.walletId)?.meta;
      if (!w) continue;
      walletText.set(
        l.subjectId,
        [
          walletText.get(l.subjectId) ?? "",
          w.address,
          w.addressNormalized ?? "",
          w.label,
        ].join(" "),
      );
    }
  const items: SubjectListItem[] = [];
  for (const rec of s.subjects.values()) {
    const m = rec.meta;
    if (m.deletedAt && !q.includeDeleted) continue;
    if (q.status && q.status !== "all" && m.status !== q.status) continue;
    if (q.kycStatus && m.kycStatus !== q.kycStatus) continue;
    if (needle) {
      const hay = [
        m.displayName,
        m.legalName,
        m.firstName,
        m.lastName,
        m.email,
        m.phone,
        m.docNumber,
        `#${m.localNo}`,
        walletText.get(m.id) ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) continue;
    }
    items.push(decorate(vault, rec));
  }
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return q.limit ? items.slice(0, q.limit) : items;
}

export function decorate(vault: Vault, rec: SubjectRecord): SubjectListItem {
  const s = vault.state;
  const id = rec.meta.id;
  let walletCount = 0;
  for (const l of s.subjectWallets.values())
    if (l.subjectId === id) walletCount++;
  let txCount = 0;
  for (const l of s.subjectTxs.values())
    if (l.subjectId === id && s.txs.get(l.txId)?.status === "posted") txCount++;
  let openCaseCount = 0;
  for (const c of s.cases.values())
    if (
      c.meta.subjectId === id &&
      c.meta.status !== "resolved" &&
      c.meta.status !== "dismissed"
    )
      openCaseCount++;
  return {
    ...rec.meta,
    walletCount,
    txCount,
    fileCount: s.files.get(id)?.length ?? 0,
    openCaseCount,
  };
}

export function getSubject(
  vault: Vault,
  id: string,
): SubjectRecord & { summary: SubjectListItem } {
  const rec = vault.state.subjects.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  return { ...rec, summary: decorate(vault, rec) };
}

export async function upsertSubject(
  vault: Vault,
  raw: unknown,
): Promise<SubjectRecord & { packWarnings?: PackWriteWarning[] }> {
  vault.assertWritable();
  const input: SubjectInput = validate(subjectInputSchema, raw);
  const now = vault.now();
  const existing = input.id ? vault.state.subjects.get(input.id) : undefined;
  if (input.id && !existing)
    throw new EngineError("NOT_FOUND", { field: "id", detail: input.id });
  if (existing?.meta.seed)
    throw new EngineError("VALIDATION", {
      field: "id",
      detail: "seed rows are read-only",
    });

  const { body, id: _id, ...fields } = input;
  const defaults = packDefaults(vault, "subject");
  const defaultCountry =
    typeof defaults.residency === "string" && defaults.residency
      ? defaults.residency
      : "unknown";
  const defaultNationality =
    typeof defaults.nationality === "string" && defaults.nationality
      ? defaults.nationality
      : defaultCountry;
  const defaultDocCountry =
    typeof defaults.docCountry === "string" && defaults.docCountry
      ? defaults.docCountry
      : defaultCountry;
  validateExtras(
    vault,
    "subject",
    (fields as { extras?: unknown }).extras,
    existing?.meta.extras,
  );
  const base: Subject = existing
    ? { ...existing.meta }
    : {
        id: newId("subject"),
        schemaVersion: SCHEMA_VERSION,
        localNo: await vault.nextLocalNo("subject"),
        kind: input.kind,
        status: "active",
        risk: "medium",
        residency: defaultCountry,
        kycLevel: "standard",
        kycStatus: "not_started",
        currentApplicantId: null,
        kycOverridden: false,
        verifiedAt: null,
        expiresAt: null,
        displayName: input.displayName,
        legalName: "",
        firstName: "",
        lastName: "",
        patronymic: "",
        dob: null,
        nationality: defaultNationality,
        docType: "passport",
        docNumber: "",
        docCountry: defaultDocCountry,
        docExpires: null,
        email: "",
        phone: "",
        address: "",
        taxId: "",
        registrationNumber: "",
        notesTitle: "",
        seed: false,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
        updatedBy: vault.actor,
        rev: 1,
      };
  checkRequired(vault, "subject", { ...base, ...stripUndefined(fields) });

  const meta: Subject = subjectSchema.parse({
    ...base,
    ...stripUndefined(fields),
    updatedAt: now,
    updatedBy: vault.actor,
    rev: existing ? existing.meta.rev + 1 : 1,
  });
  const nextBody = body ?? existing?.body ?? defaultBody(meta);
  await vault.writeMarkdownRecord(
    vault.paths.subjectMd(meta.id),
    meta,
    nextBody,
  );
  const rec: SubjectRecord = { meta, body: nextBody };
  vault.state.subjects.set(meta.id, rec);
  await vault.audit(
    existing ? "subject.updated" : "subject.created",
    "subject",
    meta.id,
    {
      rev: meta.rev,
      status: meta.status,
      kycStatus: meta.kycStatus,
    },
  );
  const packWarnings = collectPackWarnings(
    vault,
    "subject",
    meta as unknown as Record<string, unknown>,
  );
  return packWarnings.length ? { ...rec, packWarnings } : rec;
}

/** Soft delete: status closed + deletedAt. Hard delete only with zero transactions. */
export async function deleteSubject(
  vault: Vault,
  id: string,
  hard = false,
): Promise<{ deleted: "soft" | "hard" }> {
  vault.assertWritable();
  const rec = vault.state.subjects.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  if (rec.meta.seed)
    throw new EngineError("VALIDATION", {
      field: "id",
      detail: "seed rows are read-only",
    });
  const hasTx = [...vault.state.subjectTxs.values()].some(
    (l) => l.subjectId === id,
  );
  if (hard) {
    if (hasTx)
      throw new EngineError("SUBJECT_HAS_TRANSACTIONS", { field: "id" });
    const { removeIfExists } = await import("./fs.ts");
    await removeIfExists(vault.paths.subjectMd(id));
    await removeIfExists(vault.paths.subjectDir(id));
    vault.state.subjects.delete(id);
    vault.state.files.delete(id);
    await vault.audit("subject.hard_deleted", "subject", id, {});
    return { deleted: "hard" };
  }
  const now = vault.now();
  const meta: Subject = {
    ...rec.meta,
    status: "closed",
    deletedAt: now,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: rec.meta.rev + 1,
  };
  await vault.writeMarkdownRecord(vault.paths.subjectMd(id), meta, rec.body);
  vault.state.subjects.set(id, { meta, body: rec.body });
  await vault.audit("subject.closed", "subject", id, { rev: meta.rev });
  return { deleted: "soft" };
}

function defaultBody(meta: Subject): string {
  return `# ${meta.displayName}\n\n## Source of funds\n\n_(not recorded yet)_\n\n## Notes\n`;
}

export function stripUndefined<T extends Record<string, unknown>>(
  obj: T,
): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj))
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  return out;
}

export const subjectIdSchema = z.object({ id: z.string().min(1) });
