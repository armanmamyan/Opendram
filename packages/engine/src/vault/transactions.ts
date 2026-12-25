import { z } from "zod";
import {
  SCHEMA_VERSION,
  transactionDraftSchema,
  transactionInputSchema,
  transactionSchema,
  type Transaction,
  type TransactionDraft,
  type TransactionInput,
  type TxStatus,
} from "../schema/index.ts";
import type { PackWriteWarning } from "../schema/pack.ts";
import { EngineError } from "../protocol/errors.ts";
import { hashRecord } from "./canonical.ts";
import { removeIfExists, writeAtomic } from "./fs.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { setSubjectTx, setWalletTx } from "./links.ts";
import { validateOrderLeg, recordOrderLeg } from "./orders.ts";
import { mul } from "./money.ts";
import {
  checkRequired,
  collectPackWarnings,
  validateExtras,
} from "./pack-apply.ts";
import { applyEconomicsRules } from "./tx-economics.ts";
import { applyRateRules } from "./rates.ts";
import { monthKey } from "./time.ts";
import { validate } from "./validate.ts";
import { assertKycApproved } from "./kyc.ts";
import {
  applyDealToInput,
  dealWalletSides,
  finalizeDealForPosting,
} from "./deal.ts";
import { txOperationalState, type TxOperationalState } from "./tx-events.ts";
import { DEAL_LEDGER_KEYS } from "../deal/ledger-fields.ts";
import type { Vault } from "./vault.ts";

export interface TxListItem extends Transaction {
  primarySubjectName: string | null;
  counterpartySubjectName: string | null;
  fromWalletLabel: string | null;
  toWalletLabel: string | null;
  /** Set when a void/adjustment row points at this one. */
  replacedById: string | null;
  /** Signature, per-movement settlement and exports (transactions/events.jsonl). */
  operational: TxOperationalState;
}

export interface TxListQuery {
  from?: string;
  to?: string;
  subjectId?: string;
  walletId?: string;
  status?: TxStatus | "all";
  direction?: Transaction["direction"];
  query?: string;
  limit?: number;
}

export function decorateTx(vault: Vault, tx: Transaction): TxListItem {
  const s = vault.state;
  const name = (id: string | null) =>
    id ? (s.subjects.get(id)?.meta.displayName ?? null) : null;
  const label = (id: string | null) => {
    if (!id) return null;
    const w = s.wallets.get(id)?.meta;
    return w ? w.label || shortAddress(w.address) : null;
  };
  let replacedById: string | null = null;
  for (const other of s.txs.values())
    if (other.replacesId === tx.id) replacedById = other.id;
  return {
    ...tx,
    primarySubjectName: name(tx.primarySubjectId),
    counterpartySubjectName: name(tx.counterpartySubjectId),
    fromWalletLabel: label(tx.fromWalletId),
    toWalletLabel: label(tx.toWalletId),
    replacedById,
    operational: txOperationalState(vault, tx),
  };
}

export function shortAddress(address: string): string {
  return address.length > 14
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
}

export function listTransactions(
  vault: Vault,
  q: TxListQuery = {},
): TxListItem[] {
  const s = vault.state;
  const bySubject = q.subjectId
    ? new Set(
        [...s.subjectTxs.values()]
          .filter((l) => l.subjectId === q.subjectId)
          .map((l) => l.txId),
      )
    : null;
  const byWallet = q.walletId
    ? new Set(
        [...s.walletTxs.values()]
          .filter((l) => l.walletId === q.walletId)
          .map((l) => l.txId),
      )
    : null;
  const needle = q.query?.trim().toLowerCase();
  const out: TxListItem[] = [];
  for (const tx of s.txs.values()) {
    if (q.status && q.status !== "all" && tx.status !== q.status) continue;
    if (
      !q.status &&
      tx.status !== "posted" &&
      tx.status !== "void" &&
      tx.status !== "adjustment"
    )
      continue;
    if (q.direction && tx.direction !== q.direction) continue;
    if (q.from && tx.bookedAt < q.from) continue;
    if (q.to && tx.bookedAt.slice(0, 10) > q.to.slice(0, 10)) continue;
    if (
      bySubject &&
      !bySubject.has(tx.id) &&
      tx.primarySubjectId !== q.subjectId &&
      tx.counterpartySubjectId !== q.subjectId
    )
      continue;
    if (
      byWallet &&
      !byWallet.has(tx.id) &&
      tx.fromWalletId !== q.walletId &&
      tx.toWalletId !== q.walletId
    )
      continue;
    const item = decorateTx(vault, tx);
    if (needle) {
      const hay = [
        tx.id,
        tx.txRef,
        tx.note,
        tx.asset,
        item.primarySubjectName ?? "",
        `#${tx.localNo}`,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) continue;
    }
    out.push(item);
  }
  out.sort(
    (a, b) => b.bookedAt.localeCompare(a.bookedAt) || b.localNo - a.localNo,
  );
  return q.limit ? out.slice(0, q.limit) : out;
}

export function getTransaction(
  vault: Vault,
  id: string,
): TxListItem | (TransactionDraft & { isDraft: true }) {
  const tx = vault.state.txs.get(id);
  if (tx) return decorateTx(vault, tx);
  const draft = vault.state.drafts.get(id);
  if (draft) return { ...draft, isDraft: true };
  throw new EngineError("NOT_FOUND", { field: "id", detail: id });
}

export function listDrafts(vault: Vault): TransactionDraft[] {
  return [...vault.state.drafts.values()].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

// ---- drafts -------------------------------------------------------------

/** Pure: input + optional existing draft → a validated draft object (not persisted). */
function buildDraft(
  vault: Vault,
  raw: unknown,
): { draft: TransactionDraft; existing: TransactionDraft | undefined } {
  const input = validate(transactionInputSchema, applyDealToInput(vault, raw));
  const now = vault.now();
  // A client may choose the id of a new record, so a retried post or save
  // can never create a second row; an id already on the chain is refused.
  if (input.id && vault.state.txs.has(input.id))
    throw new EngineError("TX_ALREADY_POSTED", { field: "id" });
  const existing = input.id ? vault.state.drafts.get(input.id) : undefined;
  validateExtras(vault, "tx", input.extras, existing?.extras);
  // Removing the deal from a draft also drops the fields it had mirrored, so
  // nothing derived from the old deal survives into a plain row.
  const base =
    existing?.deal && input.deal === null
      ? omitKeys(existing, DEAL_LEDGER_KEYS)
      : existing;
  const draft: TransactionDraft = transactionDraftSchema.parse({
    ...(base ?? {
      id: input.id ?? newId("tx"),
      schemaVersion: SCHEMA_VERSION,
      localNo: 0,
      createdAt: now,
      updatedBy: vault.actor,
      rev: 0,
    }),
    ...businessFields(input, existing),
    status: "draft",
    updatedAt: now,
    updatedBy: vault.actor,
    rev: (existing?.rev ?? 0) + 1,
  });
  return { draft, existing };
}

/** Saving a draft does not hash-chain and does not consume a local number. */
export async function saveDraft(
  vault: Vault,
  raw: unknown,
): Promise<TransactionDraft> {
  vault.assertWritable();
  const { draft, existing } = buildDraft(vault, raw);
  await writeAtomic(
    vault.paths.txDraft(draft.id),
    JSON.stringify(draft, null, 2) + "\n",
  );
  vault.state.drafts.set(draft.id, draft);
  await vault.audit(
    existing ? "tx.draft_updated" : "tx.draft_created",
    "tx",
    draft.id,
    {},
  );
  return draft;
}

export async function deleteDraft(vault: Vault, id: string): Promise<void> {
  vault.assertWritable();
  if (!vault.state.drafts.has(id))
    throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  await removeIfExists(vault.paths.txDraft(id));
  vault.state.drafts.delete(id);
  await vault.audit("tx.draft_deleted", "tx", id, {});
}

function businessFields(input: TransactionInput, existing?: TransactionDraft) {
  if (
    input.startedAt &&
    input.endedAt &&
    Date.parse(input.endedAt) < Date.parse(input.startedAt)
  )
    throw new EngineError("VALIDATION", {
      field: "endedAt",
      detail: "end date is before the start date",
    });
  const valueAt = input.valueAt ?? input.bookedAt;
  const notional =
    input.notionalQuote ??
    (input.price !== null && input.price !== undefined
      ? mul(input.qty, input.price)
      : (existing?.notionalQuote ?? null));
  const { id: _id, ...rest } = input;
  return {
    ...rest,
    valueAt,
    notionalQuote: notional,
    localNo: existing?.localNo ?? 0,
  };
}

// ---- posting ----------------------------------------------------------------

export const postInputSchema = z.union([
  z.object({ id: z.string().min(1) }),
  z.object({ tx: z.unknown() }),
]);

/** A written row plus the pack's soft warnings. They are never stored or hashed. */
export type TxWriteResult = TxListItem & { packWarnings?: PackWriteWarning[] };

/**
 * Post = validate + assign local number + hash-chain + append to the month
 * file + upsert links + audit. The draft file (if any) is removed afterwards.
 */
export async function postTransaction(
  vault: Vault,
  raw: unknown,
): Promise<TxWriteResult> {
  vault.assertWritable();
  const input = validate(postInputSchema, raw);
  let draft: TransactionDraft;
  if ("id" in input) {
    const found = vault.state.drafts.get(input.id);
    if (!found) {
      if (vault.state.txs.has(input.id))
        throw new EngineError("TX_ALREADY_POSTED", { field: "id" });
      throw new EngineError("NOT_FOUND", { field: "id", detail: input.id });
    }
    draft = found;
  } else {
    // Direct post: build in memory only, so a validation failure leaves no stray draft file.
    draft = buildDraft(vault, input.tx).draft;
  }
  const candidate = finalizeDealForPosting(vault, {
    ...draft,
    schemaVersion: SCHEMA_VERSION,
    status: "posted" as const,
    replacesId: null,
  });
  validateOrderLeg(vault, candidate);
  validateForPosting(vault, candidate, draft.extras);
  const packWarnings = collectPackWarnings(
    vault,
    "tx",
    candidate as unknown as Record<string, unknown>,
  );
  if (candidate.primarySubjectId && candidate.kind !== "internal")
    assertKycApproved(vault, candidate.primarySubjectId);
  const row = await appendChained(vault, candidate);
  await removeIfExists(vault.paths.txDraft(draft.id));
  vault.state.drafts.delete(draft.id);
  await upsertLinks(vault, row);
  await recordOrderLeg(vault, row);
  await vault.audit("tx.posted", "tx", row.id, {
    localNo: row.localNo,
    direction: row.direction,
    asset: row.asset,
    actorRole: actorRoleOf(raw),
    ...(packWarnings.length ? { packWarnings } : {}),
  });
  return {
    ...decorateTx(vault, row),
    ...(packWarnings.length ? { packWarnings } : {}),
  };
}

export const voidInputSchema = z.object({
  id: z.string().min(1),
  reason: z.string().min(1),
});

/** Void = a reversing row with status void + replacesId. Original stays. */
export async function voidTransaction(
  vault: Vault,
  raw: unknown,
): Promise<TxListItem> {
  vault.assertWritable();
  const input = validate(voidInputSchema, raw);
  const original = requirePosted(vault, input.id);
  const now = vault.now();
  const row = await appendChained(vault, {
    ...original,
    schemaVersion: SCHEMA_VERSION,
    id: newId("tx"),
    status: "void",
    replacesId: original.id,
    note: input.reason,
    createdAt: now,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: 1,
  });
  await upsertLinks(vault, row);
  await vault.audit("tx.voided", "tx", original.id, {
    voidId: row.id,
    reason: input.reason,
  });
  return decorateTx(vault, row);
}

export const adjustInputSchema = z.object({
  id: z.string().min(1),
  changes: z.unknown(),
  reason: z.string().min(1),
});

/** "Edit posted tx" in the UI = adjustment row carrying the corrected values. */
export async function adjustTransaction(
  vault: Vault,
  raw: unknown,
): Promise<TxWriteResult> {
  vault.assertWritable();
  const input = validate(adjustInputSchema, raw);
  const original = requirePosted(vault, input.id);
  const changes = validate(
    transactionInputSchema.partial(),
    input.changes ?? {},
  );
  const now = vault.now();
  const { id: _cid, ...rest } = changes;
  const patch = stripUndef(rest);
  // Unless the caller pins notionalQuote, recompute it from the corrected qty × price.
  const base = {
    ...stripChain(original),
    ...("notionalQuote" in patch ? {} : { notionalQuote: null }),
  };
  // A deal row is recalculated from the corrected deal (or the original one)
  // and re-snapshotted below; its ledger fields are derived again.
  const merged = transactionInputSchema.parse(
    applyDealToInput(vault, { ...base, ...patch }),
  );
  const fields = businessFields(merged);
  const candidate = finalizeDealForPosting(vault, {
    ...original,
    ...fields,
    schemaVersion: SCHEMA_VERSION,
    id: newId("tx"),
    status: "adjustment" as const,
    replacesId: original.id,
    note: input.reason
      ? `${merged.note}${merged.note ? "\n" : ""}[adjustment] ${input.reason}`
      : merged.note,
    createdAt: now,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: 1,
    localNo: original.localNo,
  });
  validateForPosting(vault, candidate, original.extras);
  const packWarnings = collectPackWarnings(
    vault,
    "tx",
    candidate as unknown as Record<string, unknown>,
  );
  const row = await appendChained(vault, candidate);
  await upsertLinks(vault, row);
  await vault.audit("tx.adjusted", "tx", original.id, {
    adjustmentId: row.id,
    reason: input.reason,
    ...(packWarnings.length ? { packWarnings } : {}),
  });
  return {
    ...decorateTx(vault, row),
    ...(packWarnings.length ? { packWarnings } : {}),
  };
}

function actorRoleOf(raw: unknown): string {
  const role = (raw as { actorRole?: unknown } | null)?.actorRole;
  return typeof role === "string" ? role : "owner";
}

function requirePosted(vault: Vault, id: string): Transaction {
  const original = vault.state.txs.get(id);
  if (!original)
    throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  if (original.seed)
    throw new EngineError("VALIDATION", {
      field: "id",
      detail: "seed rows are read-only",
    });
  if (original.status !== "posted" && original.status !== "adjustment")
    throw new EngineError("TX_NOT_POSTED", { field: "id" });
  for (const other of vault.state.txs.values()) {
    if (other.replacesId === id)
      throw new EngineError("TX_ALREADY_REPLACED", { field: "id" });
  }
  return original;
}

function validateForPosting(
  vault: Vault,
  tx: Omit<Transaction, "prevHash" | "hash" | "localNo" | "seed"> & {
    localNo?: number;
  },
  previousExtras?: unknown,
) {
  if (!tx.primarySubjectId && tx.kind !== "internal")
    throw new EngineError("TX_NEEDS_SUBJECT", { field: "primarySubjectId" });
  for (const [field, id] of [
    ["primarySubjectId", tx.primarySubjectId],
    ["counterpartySubjectId", tx.counterpartySubjectId],
  ] as const) {
    if (id && !vault.state.subjects.has(id))
      throw new EngineError("NOT_FOUND", { field, detail: id });
  }
  for (const [field, id] of [
    ["fromWalletId", tx.fromWalletId],
    ["toWalletId", tx.toWalletId],
  ] as const) {
    if (id && !vault.state.wallets.has(id))
      throw new EngineError("NOT_FOUND", { field, detail: id });
  }
  if (tx.direction === "exchange" && (!tx.assetOut || !tx.qtyOut))
    throw new EngineError("REQUIRED", { field: "assetOut" });
  applyEconomicsRules(tx, vault.state.pack);
  applyRateRules(vault, tx);
  if (tx.relatedId && !vault.state.txs.has(tx.relatedId))
    throw new EngineError("NOT_FOUND", {
      field: "relatedId",
      detail: tx.relatedId,
    });
  validateExtras(
    vault,
    "tx",
    (tx as { extras?: unknown }).extras,
    previousExtras,
  );
  checkRequired(vault, "tx", tx as unknown as Record<string, unknown>);
}

/** Append one chained row to the month file and update the in-memory chain. */
async function appendChained(
  vault: Vault,
  partial: Omit<Transaction, "prevHash" | "hash" | "seed" | "localNo"> & {
    localNo?: number;
    seed?: boolean;
  },
): Promise<Transaction> {
  if (!vault.state.chainOk) {
    // Keep working but make the break visible in audit each time.
    await vault.audit(
      "tx.posted_on_broken_chain",
      "vault",
      vault.config.vaultId,
      { breakAt: vault.state.chainBreakAt },
    );
  }
  const localNo =
    partial.localNo && partial.localNo > 0
      ? partial.localNo
      : await vault.nextLocalNo("tx");
  const unhashed = transactionSchema.omit({ hash: true }).parse({
    ...partial,
    localNo,
    seed: false,
    prevHash: vault.state.chainHead,
  });
  const row: Transaction = {
    ...unhashed,
    hash: hashRecord(unhashed as Record<string, unknown>),
  };
  transactionSchema.parse(row);
  const { year, month } = monthKey(row.bookedAt);
  await appendJsonl(vault.paths.txMonthFile(year, month), row);
  vault.state.txs.set(row.id, row);
  vault.state.chainOrder.push(row.id);
  vault.state.chainHead = row.hash;
  return row;
}

async function upsertLinks(vault: Vault, row: Transaction): Promise<void> {
  await upsertPrimaryLinks(vault, row);
  // Every wallet a deal settles to or from, beyond the primary movement.
  for (const [walletId, side] of dealWalletSides(row.deal)) {
    if (walletId === row.fromWalletId || walletId === row.toWalletId) continue;
    await setWalletTx(
      vault,
      { walletId, txId: row.id, side },
      { silent: true },
    );
  }
}

async function upsertPrimaryLinks(
  vault: Vault,
  row: Transaction,
): Promise<void> {
  if (row.primarySubjectId)
    await setSubjectTx(
      vault,
      { subjectId: row.primarySubjectId, txId: row.id, role: "customer" },
      { silent: true },
    );
  if (row.counterpartySubjectId)
    await setSubjectTx(
      vault,
      {
        subjectId: row.counterpartySubjectId,
        txId: row.id,
        role: "counterparty",
      },
      { silent: true },
    );
  if (
    row.fromWalletId &&
    row.toWalletId &&
    row.fromWalletId === row.toWalletId
  ) {
    await setWalletTx(
      vault,
      { walletId: row.fromWalletId, txId: row.id, side: "both" },
      { silent: true },
    );
    return;
  }
  if (row.fromWalletId)
    await setWalletTx(
      vault,
      { walletId: row.fromWalletId, txId: row.id, side: "from" },
      { silent: true },
    );
  if (row.toWalletId)
    await setWalletTx(
      vault,
      { walletId: row.toWalletId, txId: row.id, side: "to" },
      { silent: true },
    );
}

function stripChain(tx: Transaction) {
  const {
    id: _a,
    schemaVersion: _b,
    localNo: _c,
    status: _d,
    replacesId: _e,
    seed: _f,
    createdAt: _g,
    updatedAt: _h,
    updatedBy: _i,
    rev: _j,
    prevHash: _k,
    hash: _l,
    ...rest
  } = tx;
  return rest;
}

function omitKeys<T extends object>(o: T, keys: readonly string[]): T {
  const out = { ...o } as Record<string, unknown>;
  for (const k of keys) delete out[k];
  return out as T;
}

function stripUndef<T extends Record<string, unknown>>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(o))
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  return out;
}

/** Re-verify the whole main chain from memory (used by stat and tests). */
export function verifyChain(vault: Vault): {
  ok: boolean;
  breakAt: string | null;
  length: number;
} {
  const { GENESIS_HASH } = { GENESIS_HASH: `sha256:${"0".repeat(64)}` };
  let prev = GENESIS_HASH;
  for (const id of vault.state.chainOrder) {
    const tx = vault.state.txs.get(id)!;
    if (
      tx.prevHash !== prev ||
      hashRecord(tx as Record<string, unknown>) !== tx.hash
    ) {
      return { ok: false, breakAt: id, length: vault.state.chainOrder.length };
    }
    prev = tx.hash;
  }
  return { ok: true, breakAt: null, length: vault.state.chainOrder.length };
}
