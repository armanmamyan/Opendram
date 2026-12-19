import { ulid } from "ulid";
import { z } from "zod";
import {
  DESK_ROLES,
  KYT_SEVERITIES,
  kytEntrySchema,
  kytManualInputSchema,
  type DeskRole,
  type KytDecision,
  type KytEntry,
  type KytSeverity,
  type Transaction,
} from "../schema/index.ts";
import type { SumsubKytResult, SumsubKytTxn } from "../kyc/sumsub.ts";
import { EngineError } from "../protocol/errors.ts";
import { openTxFailedCase } from "./cases.ts";
import { sealRow, verifyRows } from "./chain.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface KytView {
  /** Factors in force, most severe first. */
  rows: KytEntry[];
  highest: KytSeverity | null;
  /** Every line for the transaction, oldest first (superseded rows included). */
  history: KytEntry[];
  lastSumsubAt: string | null;
}

const RANK: Record<KytSeverity, number> = Object.fromEntries(
  KYT_SEVERITIES.map((s, i) => [s, i]),
) as Record<KytSeverity, number>;

export function maxSeverity(rows: readonly { severity: KytSeverity }[]) {
  let best: KytSeverity | null = null;
  for (const r of rows)
    if (!best || RANK[r.severity] > RANK[best]) best = r.severity;
  return best;
}

/** Rows in force: the latest Sumsub batch plus manual rows, minus superseded ones. */
export function activeRows(entries: readonly KytEntry[]): KytEntry[] {
  let latestBatch: string | null = null;
  for (const e of entries) if (e.source === "sumsub") latestBatch = e.batchId;
  const hidden = new Set<string>();
  for (const e of entries) if (e.supersedesId) hidden.add(e.supersedesId);
  return entries.filter(
    (e) =>
      !hidden.has(e.id) &&
      !e.removed &&
      (e.source !== "sumsub" ||
        e.supersedesId !== null ||
        e.batchId === latestBatch),
  );
}

export function listKyt(vault: Vault, txId: string): KytView {
  const history = vault.state.kyt.filter((e) => e.txId === txId);
  const rows = activeRows(history).sort(
    (a, b) => RANK[b.severity] - RANK[a.severity] || a.seq - b.seq,
  );
  const lastSumsub = [...history].reverse().find((e) => e.source === "sumsub");
  return {
    rows,
    highest: maxSeverity(rows),
    history,
    lastSumsubAt: lastSumsub?.at ?? null,
  };
}

/** Highest severity in force per transaction, for list columns. */
export function kytSummary(vault: Vault): Record<string, KytSeverity> {
  const byTx = new Map<string, KytEntry[]>();
  for (const e of vault.state.kyt) {
    const list = byTx.get(e.txId) ?? [];
    list.push(e);
    byTx.set(e.txId, list);
  }
  const out: Record<string, KytSeverity> = {};
  for (const [txId, entries] of byTx) {
    const top = maxSeverity(activeRows(entries));
    if (top) out[txId] = top;
  }
  return out;
}

export function verifyKytChain(vault: Vault) {
  const { ok, breakAt, length } = verifyRows(vault.state.kyt);
  return { ok, breakAt, length };
}

type KytDraft = Omit<
  KytEntry,
  "seq" | "id" | "actor" | "at" | "prevHash" | "hash"
>;

async function appendKyt(vault: Vault, draft: KytDraft): Promise<KytEntry> {
  const s = vault.state;
  const row = kytEntrySchema.parse(
    sealRow(
      {
        seq: s.kyt.length + 1,
        id: newId("kyt"),
        ...draft,
        actor: vault.actor,
        at: vault.now(),
      },
      s.kytChainHead,
    ),
  );
  await appendJsonl(vault.paths.kytEventsJsonl, row);
  s.kyt.push(row);
  s.kytChainHead = row.hash;
  return row;
}

function requireTx(vault: Vault, txId: string): Transaction {
  const tx = vault.state.txs.get(txId);
  if (!tx) throw new EngineError("NOT_FOUND", { field: "txId", detail: txId });
  if (tx.status === "void")
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "void rows carry no risk assessment",
    });
  return tx;
}

/** A blocked or severe result fails the transaction and opens a case. */
function failed(row: {
  severity: KytSeverity;
  decision: KytDecision | null;
}): boolean {
  return row.decision === "block" || row.severity === "severe";
}

/** Manual factor, or an override/withdrawal of an earlier one. */
export async function recordKyt(vault: Vault, raw: unknown): Promise<KytView> {
  vault.assertWritable();
  const input = validate(kytManualInputSchema, raw);
  requireTx(vault, input.txId);
  if (input.supersedesId) {
    const target = vault.state.kyt.find((e) => e.id === input.supersedesId);
    if (!target || target.txId !== input.txId)
      throw new EngineError("NOT_FOUND", {
        field: "supersedesId",
        detail: input.supersedesId,
      });
  } else if (input.removed)
    throw new EngineError("REQUIRED", { field: "supersedesId" });
  const row = await appendKyt(vault, {
    txId: input.txId,
    source: "manual",
    batchId: null,
    factor: input.factor,
    category: input.category,
    severity: input.severity,
    score: input.score,
    decision: input.decision,
    ruleId: null,
    providerRef: null,
    note: input.note,
    supersedesId: input.supersedesId,
    removed: input.removed,
    actorRole: input.actorRole,
  });
  await vault.audit(
    input.removed
      ? "kyt.removed"
      : input.supersedesId
        ? "kyt.overridden"
        : "kyt.added",
    "tx",
    input.txId,
    { kytId: row.id, severity: row.severity, actorRole: row.actorRole },
  );
  if (!row.removed && failed(row))
    await openTxFailedCase(vault, input.txId, [row.factor]);
  return listKyt(vault, input.txId);
}

/** Sumsub rule action / review answer → the desk's severity and decision. */
export function severityOf(
  score: number | null,
  action: string | null,
  answer?: "green" | "red" | null,
): { severity: KytSeverity; decision: KytDecision | null } {
  const a = action?.toLowerCase() ?? "";
  if (answer === "red" || a === "reject")
    return { severity: "severe", decision: "block" };
  if (a === "onhold" || a === "on_hold" || a === "hold")
    return { severity: "high", decision: "hold" };
  const decision = answer === "green" ? "allow" : null;
  if (score === null) return { severity: "low", decision };
  if (score >= 75) return { severity: "high", decision };
  if (score >= 40) return { severity: "medium", decision };
  return { severity: "low", decision };
}

const sumsubRecordSchema = z.object({
  txId: z.string().min(1),
  actorRole: z.enum(DESK_ROLES).default("owner"),
  result: z.object({
    provider_ref: z.string().nullable(),
    score: z.number().nullable(),
    review_answer: z.enum(["green", "red"]).nullable(),
    action: z.string().nullable(),
    rules: z.array(
      z.object({
        id: z.string().nullable(),
        name: z.string(),
        score: z.number().nullable(),
        action: z.string().nullable(),
      }),
    ),
  }),
});

/** Internal: main calls this after the signed KYT round-trip. */
export async function recordSumsubKyt(
  vault: Vault,
  raw: unknown,
): Promise<KytView> {
  vault.assertWritable();
  const input = validate(sumsubRecordSchema, raw);
  requireTx(vault, input.txId);
  const r: SumsubKytResult = input.result;
  const batchId = ulid();
  // The strictest matched-rule action wins when Sumsub sends no overall one.
  const ruleActions = r.rules.map((x) => x.action?.toLowerCase());
  const action =
    r.action ??
    (ruleActions.includes("reject")
      ? "reject"
      : ruleActions.includes("onhold")
        ? "onHold"
        : null);
  const overall = severityOf(r.score, action, r.review_answer);
  const base = {
    txId: input.txId,
    source: "sumsub" as const,
    batchId,
    providerRef: r.provider_ref,
    note: "",
    supersedesId: null,
    removed: false,
    actorRole: input.actorRole as DeskRole,
  };
  const failedFactors: string[] = [];
  await appendKyt(vault, {
    ...base,
    factor: "Sumsub KYT score",
    category: "score",
    severity: overall.severity,
    score: r.score,
    decision: overall.decision,
    ruleId: null,
  });
  if (failed(overall)) failedFactors.push("Sumsub KYT score");
  for (const rule of r.rules) {
    const s = severityOf(rule.score, rule.action);
    if (failed(s)) failedFactors.push(rule.name);
    await appendKyt(vault, {
      ...base,
      factor: rule.name,
      category: "rule",
      severity: s.severity,
      score: rule.score,
      decision: s.decision,
      ruleId: rule.id,
    });
  }
  await vault.audit("kyt.sumsub_scored", "tx", input.txId, {
    batchId,
    score: r.score,
    rules: r.rules.length,
    actorRole: input.actorRole,
  });
  if (failedFactors.length)
    await openTxFailedCase(vault, input.txId, failedFactors);
  return listKyt(vault, input.txId);
}

/** Directions where the client sends crypto to the desk. */
const INBOUND = new Set(["sell", "transfer_in"]);

const CHAIN_CODES: Record<string, string> = {
  bitcoin: "BTC",
  ethereum: "ETH",
  tron: "TRX",
  solana: "SOL",
  bsc: "BSC",
  polygon: "MATIC",
  arbitrum: "ARB",
  base: "BASE",
  ton: "TON",
};

/** "2026-09-02T13:50:00+04:00" → "2026-09-02 13:50:00+0400" (Sumsub format). */
export function sumsubDate(iso: string): string {
  const m =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(
      iso,
    );
  if (!m) return iso;
  const zone = m[4] === "Z" ? "+0000" : m[4]!.replace(":", "");
  return `${m[1]} ${m[2]}:${m[3] ?? "00"}${zone}`;
}

/**
 * What main sends to Sumsub for one posted transaction. Direction is from the
 * client's side of the desk: crypto the client sends in is `in`, crypto the
 * desk delivers out to a wallet is `out`.
 */
export function kytSubmitPayload(
  vault: Vault,
  txId: string,
): { applicantRef: string; body: SumsubKytTxn } {
  const tx = requireTx(vault, txId);
  if (!tx.primarySubjectId)
    throw new EngineError("TX_NEEDS_SUBJECT", { field: "primarySubjectId" });
  const subject = vault.state.subjects.get(tx.primarySubjectId)?.meta;
  const applicant = [...vault.state.applicants.values()]
    .filter(
      (a) => a.customerId === tx.primarySubjectId && a.provider === "sumsub",
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!applicant)
    throw new EngineError("KYT_NO_APPLICANT", { field: "primarySubjectId" });
  const inbound = INBOUND.has(tx.direction);
  const otherWalletId = inbound ? tx.fromWalletId : tx.toWalletId;
  const wallet = otherWalletId
    ? vault.state.wallets.get(otherWalletId)?.meta
    : null;
  const counterpartyName = tx.counterpartySubjectId
    ? vault.state.subjects.get(tx.counterpartySubjectId)?.meta.displayName
    : undefined;
  const chain = tx.network ?? wallet?.chain ?? null;
  const company = subject?.kind === "legal_entity";
  return {
    applicantRef: applicant.providerRef,
    body: {
      txnId: tx.id,
      txnDate: sumsubDate(tx.bookedAt),
      type: "finance",
      info: {
        direction: inbound ? "in" : "out",
        amount: Number(tx.qty),
        currencyCode: tx.asset,
        currencyType: "crypto",
        ...(tx.txRef ? { paymentTxnId: tx.txRef } : {}),
        ...(chain
          ? {
              cryptoParams: {
                cryptoChain: CHAIN_CODES[chain] ?? chain.toUpperCase(),
              },
            }
          : {}),
      },
      applicant: {
        type: company ? "company" : "individual",
        externalUserId: applicant.externalUserId,
        ...(subject?.displayName ? { fullName: subject.displayName } : {}),
      },
      counterparty: {
        type: "individual",
        externalUserId: wallet ? wallet.id : `unknown-${tx.id}`,
        ...(counterpartyName || wallet?.label
          ? { fullName: counterpartyName ?? wallet?.label }
          : {}),
        ...(wallet
          ? { paymentMethod: { type: "crypto", accountId: wallet.address } }
          : {}),
      },
      props: {
        ledgerNo: String(tx.localNo),
        quoteCcy: tx.quoteCcy,
        ...(tx.notionalQuote ? { notionalQuote: tx.notionalQuote } : {}),
      },
    },
  };
}
