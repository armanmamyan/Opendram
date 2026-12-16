import {
  SCHEMA_VERSION,
  caseInputSchema,
  caseSchema,
  type CaseInput,
  type CaseRecord,
  type CaseRecordMeta,
  type CaseStatus,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { stripUndefined } from "./subjects.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface CaseListItem extends CaseRecordMeta {
  subjectName: string | null;
  walletLabel: string | null;
}

export function listCases(
  vault: Vault,
  q: { status?: CaseStatus | "all"; subjectId?: string } = {},
): CaseListItem[] {
  const out: CaseListItem[] = [];
  for (const rec of vault.state.cases.values()) {
    const m = rec.meta;
    if (q.status && q.status !== "all" && m.status !== q.status) continue;
    if (q.subjectId && m.subjectId !== q.subjectId) continue;
    out.push(decorateCase(vault, m));
  }
  out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return out;
}

function decorateCase(vault: Vault, m: CaseRecordMeta): CaseListItem {
  const wallet = m.walletId ? vault.state.wallets.get(m.walletId)?.meta : null;
  return {
    ...m,
    subjectName: m.subjectId
      ? (vault.state.subjects.get(m.subjectId)?.meta.displayName ?? null)
      : null,
    walletLabel: wallet ? wallet.label || wallet.address : null,
  };
}

export function getCase(
  vault: Vault,
  id: string,
): CaseRecord & { summary: CaseListItem } {
  const rec = vault.state.cases.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  return { ...rec, summary: decorateCase(vault, rec.meta) };
}

export async function upsertCase(
  vault: Vault,
  raw: unknown,
): Promise<CaseRecord> {
  vault.assertWritable();
  const input: CaseInput = validate(caseInputSchema, raw);
  const now = vault.now();
  const existing = input.id ? vault.state.cases.get(input.id) : undefined;
  if (input.id && !existing)
    throw new EngineError("NOT_FOUND", { field: "id", detail: input.id });
  if (existing?.meta.seed)
    throw new EngineError("VALIDATION", {
      field: "id",
      detail: "seed rows are read-only",
    });
  const { body, id: _id, ...fields } = input;
  const base: CaseRecordMeta = existing
    ? { ...existing.meta }
    : {
        id: newId("case"),
        schemaVersion: SCHEMA_VERSION,
        localNo: await vault.nextLocalNo("case"),
        title: input.title,
        kind: "manual",
        status: "open",
        subjectId: null,
        walletId: null,
        txId: null,
        seed: false,
        openedAt: now,
        resolvedAt: null,
        createdAt: now,
        updatedAt: now,
        updatedBy: vault.actor,
        rev: 1,
      };
  const merged = { ...base, ...stripUndefined(fields) };
  const resolved =
    merged.status === "resolved" || merged.status === "dismissed";
  const meta = caseSchema.parse({
    ...merged,
    resolvedAt: resolved ? (base.resolvedAt ?? now) : null,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: existing ? existing.meta.rev + 1 : 1,
  });
  const nextBody = body ?? existing?.body ?? "";
  await vault.writeMarkdownRecord(vault.paths.caseMd(meta.id), meta, nextBody);
  const rec: CaseRecord = { meta, body: nextBody };
  vault.state.cases.set(meta.id, rec);
  await vault.audit(
    existing ? "case.updated" : "case.created",
    "case",
    meta.id,
    { status: meta.status, kind: meta.kind },
  );
  return rec;
}
