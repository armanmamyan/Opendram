import { z } from "zod";
import {
  ORDER_STATUSES,
  SCHEMA_VERSION,
  orderCreateSchema,
  orderSchema,
  orderUpdateSchema,
  type OrderMeta,
  type OrderRecord,
  type OrderStatus,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { assertKycApproved } from "./kyc.ts";
import { isStablecoin, lookupRate } from "./rates.ts";
import { stripUndefined } from "./subjects.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface OrderListItem extends OrderMeta {
  subjectName: string | null;
  /** Quantity bought so far on sourcing transactions (asset units). */
  sourcedQty: string;
}

const TERMINAL: readonly OrderStatus[] = ["fulfilled", "cancelled"];
const RANK = Object.fromEntries(ORDER_STATUSES.map((s, i) => [s, i])) as Record<
  OrderStatus,
  number
>;

export function isOpenOrder(status: OrderStatus): boolean {
  return !TERMINAL.includes(status);
}

/** Forward only (steps may be skipped); cancel from any open status. */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (TERMINAL.includes(from)) return false;
  if (to === "cancelled") return true;
  return RANK[to] > RANK[from];
}

function decorate(vault: Vault, m: OrderMeta): OrderListItem {
  let sourced = 0;
  for (const id of m.sourcingTxIds) {
    const tx = vault.state.txs.get(id);
    if (tx && tx.status !== "void" && tx.asset === m.asset)
      sourced += Number(tx.qty);
  }
  return {
    ...m,
    subjectName:
      vault.state.subjects.get(m.subjectId)?.meta.displayName ?? null,
    sourcedQty: String(sourced),
  };
}

export function listOrders(
  vault: Vault,
  q: { status?: OrderStatus | "open" | "all"; subjectId?: string } = {},
): OrderListItem[] {
  const out: OrderListItem[] = [];
  for (const rec of vault.state.orders.values()) {
    const m = rec.meta;
    if (q.status === "open" && !isOpenOrder(m.status)) continue;
    if (
      q.status &&
      q.status !== "open" &&
      q.status !== "all" &&
      m.status !== q.status
    )
      continue;
    if (q.subjectId && m.subjectId !== q.subjectId) continue;
    out.push(decorate(vault, m));
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getOrder(
  vault: Vault,
  id: string,
): OrderRecord & { summary: OrderListItem } {
  const rec = vault.state.orders.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  return { ...rec, summary: decorate(vault, rec.meta) };
}

async function persist(
  vault: Vault,
  meta: OrderMeta,
  body: string,
  action: string,
  detail: Record<string, unknown>,
): Promise<OrderRecord> {
  const parsed = orderSchema.parse(meta);
  await vault.writeMarkdownRecord(vault.paths.orderMd(parsed.id), parsed, body);
  const rec = { meta: parsed, body };
  vault.state.orders.set(parsed.id, rec);
  await vault.audit(action, "order", parsed.id, detail);
  return rec;
}

/** Take the order. The user must have approved KYC, as for a booking. */
export async function createOrder(
  vault: Vault,
  raw: unknown,
): Promise<OrderRecord> {
  vault.assertWritable();
  const input = validate(orderCreateSchema, raw);
  const subject = vault.state.subjects.get(input.subjectId);
  if (!subject)
    throw new EngineError("NOT_FOUND", {
      field: "subjectId",
      detail: input.subjectId,
    });
  assertKycApproved(vault, input.subjectId);
  const now = vault.now();
  const asset = input.asset.toUpperCase();
  const rate = isStablecoin(vault, asset)
    ? lookupRate(vault, now.slice(0, 10), asset).entry
    : null;
  const meta: OrderMeta = {
    id: newId("order"),
    schemaVersion: SCHEMA_VERSION,
    localNo: await vault.nextLocalNo("order"),
    subjectId: input.subjectId,
    side: input.side,
    asset,
    network: input.network?.toLowerCase() ?? null,
    qty: input.qty,
    quoteCcy: input.quoteCcy.toUpperCase(),
    quotedRate: input.quotedRate,
    calcRateNum: rate?.rate ?? null,
    calcRateDate: rate?.date ?? null,
    status: "requested",
    sourcingTxIds: [],
    fulfilmentTxId: null,
    dueAt: input.dueAt,
    events: [
      {
        at: now,
        status: "requested",
        by: vault.actor,
        note: input.note,
        txId: null,
      },
    ],
    seed: false,
    openedAt: now,
    closedAt: null,
    createdAt: now,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: 1,
  };
  return persist(
    vault,
    meta,
    input.note ? `${input.note}\n` : "",
    "order.created",
    {
      side: meta.side,
      asset: meta.asset,
      qty: meta.qty,
    },
  );
}

function requireOpen(vault: Vault, id: string): OrderRecord {
  const rec = vault.state.orders.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  if (!isOpenOrder(rec.meta.status))
    throw new EngineError("ORDER_TRANSITION_INVALID", {
      field: "status",
      detail: `order is ${rec.meta.status}`,
    });
  return rec;
}

export async function updateOrder(
  vault: Vault,
  raw: unknown,
): Promise<OrderRecord> {
  vault.assertWritable();
  const input = validate(orderUpdateSchema, raw);
  const rec = vault.state.orders.get(input.id);
  if (!rec)
    throw new EngineError("NOT_FOUND", { field: "id", detail: input.id });
  const { id: _id, body, ...fields } = input;
  // Terms are frozen once the order is closed; notes stay editable.
  if (
    !isOpenOrder(rec.meta.status) &&
    Object.keys(stripUndefined(fields)).length > 0
  )
    requireOpen(vault, input.id);
  const meta: OrderMeta = {
    ...rec.meta,
    ...stripUndefined(fields),
    updatedAt: vault.now(),
    updatedBy: vault.actor,
    rev: rec.meta.rev + 1,
  };
  return persist(vault, meta, body ?? rec.body, "order.updated", {});
}

const transitionSchema = z.object({
  id: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  note: z.string().default(""),
  fulfilmentTxId: z.string().nullable().default(null),
});

/** Move along the lifecycle. Fulfilled needs the delivery transaction. */
export async function transitionOrder(
  vault: Vault,
  raw: unknown,
): Promise<OrderRecord> {
  vault.assertWritable();
  const input = validate(transitionSchema, raw);
  const rec = requireOpen(vault, input.id);
  const m = rec.meta;
  if (!canTransition(m.status, input.status))
    throw new EngineError("ORDER_TRANSITION_INVALID", {
      field: "status",
      detail: `${m.status} → ${input.status}`,
    });
  let fulfilmentTxId: string | null = m.fulfilmentTxId;
  if (input.status === "fulfilled") {
    if (!input.fulfilmentTxId)
      throw new EngineError("REQUIRED", { field: "fulfilmentTxId" });
    const tx = vault.state.txs.get(input.fulfilmentTxId);
    if (!tx || tx.status === "void")
      throw new EngineError("NOT_FOUND", {
        field: "fulfilmentTxId",
        detail: input.fulfilmentTxId,
      });
    if (tx.primarySubjectId !== m.subjectId || tx.asset !== m.asset)
      throw new EngineError("VALIDATION", {
        field: "fulfilmentTxId",
        detail:
          "the delivery must be to this order's user, in this order's asset",
      });
    fulfilmentTxId = tx.id;
  }
  const now = vault.now();
  const meta: OrderMeta = {
    ...m,
    status: input.status,
    fulfilmentTxId,
    closedAt: isOpenOrder(input.status) ? null : now,
    events: [
      ...m.events,
      {
        at: now,
        status: input.status,
        by: vault.actor,
        note: input.note,
        txId: input.status === "fulfilled" ? fulfilmentTxId : null,
      },
    ],
    updatedAt: now,
    updatedBy: vault.actor,
    rev: m.rev + 1,
  };
  return persist(vault, meta, rec.body, "order.status_changed", {
    from: m.status,
    to: input.status,
    txId: fulfilmentTxId,
  });
}

/** Record the desk's own liquidity purchase against the order. */
export async function linkSourcingTx(
  vault: Vault,
  q: { id: string; txId: string; note?: string },
): Promise<OrderRecord> {
  vault.assertWritable();
  const rec = requireOpen(vault, q.id);
  const m = rec.meta;
  const tx = vault.state.txs.get(q.txId);
  if (!tx || tx.status === "void")
    throw new EngineError("NOT_FOUND", { field: "txId", detail: q.txId });
  if (m.sourcingTxIds.includes(tx.id)) return rec;
  const now = vault.now();
  const moves = RANK[m.status] < RANK.sourcing;
  const meta: OrderMeta = {
    ...m,
    status: moves ? "sourcing" : m.status,
    sourcingTxIds: [...m.sourcingTxIds, tx.id],
    events: [
      ...m.events,
      {
        at: now,
        status: moves ? "sourcing" : m.status,
        by: vault.actor,
        note: q.note ?? "",
        txId: tx.id,
      },
    ],
    updatedAt: now,
    updatedBy: vault.actor,
    rev: m.rev + 1,
  };
  return persist(vault, meta, rec.body, "order.sourcing_linked", {
    txId: tx.id,
  });
}
