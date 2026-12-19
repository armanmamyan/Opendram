import {
  SCHEMA_VERSION,
  caseInputSchema,
  caseSchema,
  type CaseInput,
  type CaseKind,
  type CaseRecord,
  type CaseRecordMeta,
  type CaseStatus,
  type Locale,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { stripUndefined } from "./subjects.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface CaseListItem extends CaseRecordMeta {
  subjectName: string | null;
  walletLabel: string | null;
  /** Local number of the linked transaction, for a "#12" link. */
  txLocalNo: number | null;
}

export function listCases(
  vault: Vault,
  q: { status?: CaseStatus | "all"; subjectId?: string; txId?: string } = {},
): CaseListItem[] {
  const out: CaseListItem[] = [];
  for (const rec of vault.state.cases.values()) {
    const m = rec.meta;
    if (q.status && q.status !== "all" && m.status !== q.status) continue;
    if (q.subjectId && m.subjectId !== q.subjectId) continue;
    if (q.txId && m.txId !== q.txId) continue;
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
    txLocalNo: m.txId ? (vault.state.txs.get(m.txId)?.localNo ?? null) : null,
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

const AUTO_COPY: Record<
  "kycRejected" | "txFailed" | "note",
  Record<Locale, string>
> = {
  kycRejected: {
    hy: "KYC-ն մերժվել է",
    ru: "KYC отклонён",
    en: "KYC rejected",
  },
  txFailed: {
    hy: "Գործարքը չի անցել ստուգումը",
    ru: "Сделка не прошла проверку",
    en: "Transaction failed screening",
  },
  note: {
    hy: "Դեպքը բացվել է ինքնաբերաբար։",
    ru: "Кейс открыт автоматически.",
    en: "Opened automatically.",
  },
};

/**
 * A failed check must not depend on someone remembering to open a case.
 * Opens one unless an unresolved case of the same kind already covers the
 * same transaction (or, without a transaction, the same customer).
 */
async function openAutoCase(
  vault: Vault,
  input: {
    kind: CaseKind;
    title: string;
    subjectId: string | null;
    txId: string | null;
    detail?: string;
  },
): Promise<CaseRecord | null> {
  for (const rec of vault.state.cases.values()) {
    const m = rec.meta;
    if (m.kind !== input.kind) continue;
    if (m.status !== "open" && m.status !== "in_review") continue;
    if (
      input.txId
        ? m.txId === input.txId
        : !m.txId && m.subjectId === input.subjectId
    )
      return null;
  }
  const note = AUTO_COPY.note[vault.state.config.locale];
  return upsertCase(vault, {
    title: input.title,
    kind: input.kind,
    subjectId: input.subjectId,
    txId: input.txId,
    body: input.detail ? `${note}\n\n${input.detail}\n` : `${note}\n`,
  });
}

/** KYC ended in a rejection: the customer goes to Cases for follow-up. */
export async function openKycRejectedCase(
  vault: Vault,
  subjectId: string,
): Promise<CaseRecord | null> {
  const subject = vault.state.subjects.get(subjectId)?.meta;
  if (!subject || subject.deletedAt) return null;
  return openAutoCase(vault, {
    kind: "kyc_gap",
    title: `${AUTO_COPY.kycRejected[vault.state.config.locale]} · ${subject.displayName}`,
    subjectId,
    txId: null,
  });
}

/** Screening blocked the transaction: it goes to Cases for a decision. */
export async function openTxFailedCase(
  vault: Vault,
  txId: string,
  factors: readonly string[],
): Promise<CaseRecord | null> {
  const tx = vault.state.txs.get(txId);
  if (!tx) return null;
  return openAutoCase(vault, {
    kind: "alert",
    title: `${AUTO_COPY.txFailed[vault.state.config.locale]} · #${tx.localNo}`,
    subjectId: tx.primarySubjectId,
    txId,
    detail: factors.map((f) => `- ${f}`).join("\n"),
  });
}
