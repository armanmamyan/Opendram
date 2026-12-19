import {
  txDocumentInputSchema,
  txEventSchema,
  txSettlementInputSchema,
  txSignatureInputSchema,
  type Locale,
  type MovementSettlementStatus,
  type Transaction,
  type TxEvent,
  type TxSettlementOverall,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { sealRow, verifyRows } from "./chain.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

/**
 * transactions/events.jsonl: what changes after posting (customer signed,
 * per-movement settlement, document exports). Posted rows stay immutable;
 * this log is append-only and hash-chained like kyt/events.jsonl.
 */

export interface MovementSettlementState {
  movementId: string;
  side: "gives" | "receives";
  asset: string;
  network: string;
  /** Latest status; "pending" until an event says otherwise. */
  status: MovementSettlementStatus;
  transferRef: string;
  note: string;
  at: string | null;
  by: string | null;
  /** Every settlement event for this movement, oldest first. */
  history: {
    status: MovementSettlementStatus;
    transferRef: string;
    note: string;
    at: string;
    by: string;
    txId: string;
  }[];
}

export interface TxOperationalState {
  signature: { signed: boolean; at: string | null; by: string | null };
  settlement: {
    /** none: nothing settled yet; partial: some settled; settled: all;
     * failed: at least one failed and not every movement settled. */
    overall: TxSettlementOverall;
    movements: MovementSettlementState[];
  };
  documents: { language: Locale; at: string; by: string }[];
}

export function verifyTxEventsChain(vault: Vault) {
  const { ok, breakAt, length } = verifyRows(vault.state.txEvents);
  return { ok, breakAt, length };
}

export function listTxEvents(vault: Vault, txId: string): TxEvent[] {
  return vault.state.txEventsByTx.get(txId) ?? [];
}

/** Rows this one replaces, newest first (adjustment → original → …). */
function ancestors(vault: Vault, tx: Transaction): string[] {
  const out: string[] = [];
  let cur: Transaction | undefined = tx;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out.push(cur.id);
    cur = cur.replacesId ? vault.state.txs.get(cur.replacesId) : undefined;
  }
  return out;
}

/**
 * Derived state for one chained row. The signature belongs to the printed
 * document of this row only. Settlement follows the money, so an adjustment
 * row inherits settlement events recorded on the rows it replaces for
 * movement ids it still has.
 */
export function txOperationalState(
  vault: Vault,
  tx: Transaction,
): TxOperationalState {
  const own = listTxEvents(vault, tx.id);
  let signature: TxOperationalState["signature"] = {
    signed: false,
    at: null,
    by: null,
  };
  const documents: TxOperationalState["documents"] = [];
  for (const e of own) {
    if (e.type === "signature.set")
      signature = { signed: e.signed, at: e.at, by: e.actor };
    else if (e.type === "document.exported")
      documents.push({ language: e.language, at: e.at, by: e.actor });
  }

  const deal = tx.deal;
  const movements: MovementSettlementState[] = [];
  if (deal) {
    const lineage = ancestors(vault, tx).reverse();
    const settlementEvents = lineage
      .flatMap((id) => listTxEvents(vault, id))
      .filter((e) => e.type === "settlement.updated")
      .sort((a, b) => a.seq - b.seq);
    for (const side of ["gives", "receives"] as const) {
      for (const m of deal[side]) {
        const history = settlementEvents
          .filter((e) => e.movementId === m.id)
          .map((e) => ({
            status: e.status,
            transferRef: e.transferRef,
            note: e.note,
            at: e.at,
            by: e.actor,
            txId: e.txId,
          }));
        const last = history.at(-1);
        movements.push({
          movementId: m.id,
          side,
          asset: m.asset,
          network: m.network,
          status: last?.status ?? "pending",
          transferRef: last?.transferRef ?? m.transferRef ?? "",
          note: last?.note ?? "",
          at: last?.at ?? null,
          by: last?.by ?? null,
          history,
        });
      }
    }
  }
  return {
    signature,
    settlement: { overall: overallOf(movements), movements },
    documents,
  };
}

export function overallOf(
  movements: readonly { status: MovementSettlementStatus }[],
): TxSettlementOverall {
  if (movements.length === 0) return "none";
  if (movements.every((m) => m.status === "settled")) return "settled";
  if (movements.some((m) => m.status === "failed")) return "failed";
  if (movements.some((m) => m.status === "settled")) return "partial";
  return "none";
}

type EventDraft = TxEvent extends infer E
  ? E extends TxEvent
    ? Omit<E, "seq" | "id" | "actor" | "at" | "prevHash" | "hash">
    : never
  : never;

async function appendTxEvent(
  vault: Vault,
  draft: EventDraft,
): Promise<TxEvent> {
  const s = vault.state;
  const row = txEventSchema.parse(
    sealRow(
      {
        seq: s.txEvents.length + 1,
        id: newId("txEvent"),
        ...draft,
        actor: vault.actor,
        at: vault.now(),
      } as Record<string, unknown>,
      s.txEventsChainHead,
    ),
  );
  await appendJsonl(vault.paths.txEventsJsonl, row);
  s.txEvents.push(row);
  s.txEventsChainHead = row.hash;
  const list = s.txEventsByTx.get(row.txId) ?? [];
  list.push(row);
  s.txEventsByTx.set(row.txId, list);
  return row;
}

function requireChained(vault: Vault, txId: string): Transaction {
  const tx = vault.state.txs.get(txId);
  if (!tx) {
    if (vault.state.drafts.has(txId))
      throw new EngineError("TX_NOT_POSTED", { field: "txId" });
    throw new EngineError("NOT_FOUND", { field: "txId", detail: txId });
  }
  if (tx.seed)
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "seed rows are read-only",
    });
  return tx;
}

function isReplaced(vault: Vault, txId: string): boolean {
  for (const other of vault.state.txs.values())
    if (other.replacesId === txId) return true;
  return false;
}

/** Customer signed on/off. Allowed after printing; void rows are refused. */
export async function setTxSignature(
  vault: Vault,
  raw: unknown,
): Promise<TxOperationalState> {
  vault.assertWritable();
  const input = validate(txSignatureInputSchema, raw);
  const tx = requireChained(vault, input.txId);
  if (tx.status === "void")
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "a void row has no customer document",
    });
  await appendTxEvent(vault, {
    type: "signature.set",
    txId: tx.id,
    signed: input.signed,
    actorRole: input.actorRole,
  });
  await vault.audit("tx.signature_set", "tx", tx.id, {
    signed: input.signed,
    actorRole: input.actorRole,
  });
  return txOperationalState(vault, tx);
}

/** Settlement of one movement. Independent of posting and of PDF export. */
export async function updateTxSettlement(
  vault: Vault,
  raw: unknown,
): Promise<TxOperationalState> {
  vault.assertWritable();
  const input = validate(txSettlementInputSchema, raw);
  const tx = requireChained(vault, input.txId);
  if (tx.status === "void")
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "a void row cannot be settled",
    });
  if (isReplaced(vault, tx.id))
    throw new EngineError("TX_ALREADY_REPLACED", { field: "txId" });
  const deal = tx.deal;
  if (!deal)
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "only deal transactions have movements to settle",
    });
  if (![...deal.gives, ...deal.receives].some((m) => m.id === input.movementId))
    throw new EngineError("NOT_FOUND", {
      field: "movementId",
      detail: input.movementId,
    });
  await appendTxEvent(vault, {
    type: "settlement.updated",
    txId: tx.id,
    movementId: input.movementId,
    status: input.status,
    transferRef: input.transferRef,
    note: input.note,
    actorRole: input.actorRole,
  });
  await vault.audit("tx.settlement_updated", "tx", tx.id, {
    movementId: input.movementId,
    status: input.status,
    actorRole: input.actorRole,
  });
  return txOperationalState(vault, tx);
}

/** Record that a customer document was exported (any chained row). */
export async function recordTxDocumentExport(
  vault: Vault,
  raw: unknown,
): Promise<TxOperationalState> {
  vault.assertWritable();
  const input = validate(txDocumentInputSchema, raw);
  const tx = requireChained(vault, input.txId);
  await appendTxEvent(vault, {
    type: "document.exported",
    txId: tx.id,
    language: input.language,
    actorRole: input.actorRole,
  });
  await vault.audit("tx.document_exported", "tx", tx.id, {
    language: input.language,
    actorRole: input.actorRole,
  });
  return txOperationalState(vault, tx);
}
