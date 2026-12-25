import { z } from "zod";
import {
  ORDER_SIDE_ROWS,
  ORDER_STATUSES,
  SCHEMA_VERSION,
  hasOrderRows,
  orderCreateSchema,
  orderPrimaryFields,
  orderRowsIssue,
  orderSchema,
  orderTerms,
  orderUpdateSchema,
  type OrderMeta,
  type OrderRow,
  type OrderService,
  type OrderSide,
  type OrderRecord,
  type OrderStatus,
  type Transaction,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { assertKycApproved } from "./kyc.ts";
import { isStablecoin, lookupRate } from "./rates.ts";
import { stripUndefined } from "./subjects.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

import { matchesOrder, orderIndex, type OrderListItem } from "./order-queue.ts";
export type { OrderListItem } from "./order-queue.ts";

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

export function listOrders(
  vault: Vault,
  q: { status?: OrderStatus | "open" | "all"; subjectId?: string } = {},
  includeTrades = false,
): OrderListItem[] {
  const { decorate, standalone } = orderIndex(vault);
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
    out.push(decorate(m));
  }
  if (includeTrades)
    for (const tx of vault.state.txs.values()) {
      if (q.subjectId && q.subjectId !== tx.primarySubjectId) continue;
      const m = standalone(tx);
      if (m) out.push(decorate(m));
    }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getOrder(
  vault: Vault,
  id: string,
): OrderRecord & { summary: OrderListItem } {
  const { decorate, standalone } = orderIndex(vault);
  const tx = vault.state.txs.get(id);
  const meta = tx && standalone(tx);
  const rec = vault.state.orders.get(id) ?? (meta ? { meta, body: "" } : null);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  return { ...rec, summary: decorate(rec.meta) };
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

/** Record the request before verification. Financial steps still require KYC. */
export async function createOrder(
  vault: Vault,
  raw: unknown,
): Promise<OrderRecord> {
  vault.assertWritable();
  const input = validate(orderCreateSchema, raw);
  const subject = vault.state.subjects.get(input.subjectId);
  if (!subject || subject.meta.deletedAt)
    throw new EngineError("NOT_FOUND", {
      field: "subjectId",
      detail: input.subjectId,
    });
  const now = vault.now();
  const quoteCcy = (input.quoteCcy ?? vault.state.pack.quoteCcy).toUpperCase();
  const multi = hasOrderRows(input) || input.side === "consultancy";
  const rows = multi
    ? storedRows(input.side, {
        gives: input.gives ?? [],
        receives: input.receives ?? [],
        services: input.services ?? [],
      })
    : {};
  const primary = multi
    ? orderPrimaryFields(input.side, quoteCcy, {
        gives: rows.gives ?? [],
        receives: rows.receives ?? [],
      })
    : {
        asset: input.asset!.toUpperCase(),
        network: input.network?.toLowerCase() ?? null,
        qty: input.qty!,
        quotedRate: input.quotedRate,
      };
  const asset = primary.asset;
  const rate = isStablecoin(vault, asset)
    ? lookupRate(vault, now.slice(0, 10), asset).entry
    : null;
  const meta: OrderMeta = {
    id: newId("order"),
    schemaVersion: SCHEMA_VERSION,
    localNo: await vault.nextLocalNo("order"),
    subjectId: input.subjectId,
    side: input.side,
    ...primary,
    quoteCcy,
    ...rows,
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
      ...(multi
        ? {
            rows:
              (rows.gives?.length ?? 0) +
              (rows.receives?.length ?? 0) +
              (rows.services?.length ?? 0),
          }
        : {}),
    },
  );
}

/** Keep only the row lists the side carries. */
function storedRows(
  side: OrderSide,
  t: { gives: OrderRow[]; receives: OrderRow[]; services: OrderService[] },
): Pick<OrderMeta, "gives" | "receives" | "services"> {
  return Object.fromEntries(ORDER_SIDE_ROWS[side].map((k) => [k, t[k]]));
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
  if (rec.meta.customerTxId && Object.keys(stripUndefined(fields)).length)
    throw new EngineError("ORDER_TRANSITION_INVALID", { field: "status" });
  const { gives, receives, services, ...scalars } = fields;
  const m = rec.meta;
  let next: OrderMeta = { ...m, ...stripUndefined(scalars) };
  const current = orderTerms(m);
  if (hasOrderRows(stripUndefined({ gives, receives, services }))) {
    const t = {
      gives: gives ?? current.gives,
      receives: receives ?? current.receives,
      services: services ?? current.services,
    };
    const issue = orderRowsIssue(m.side, t);
    if (issue) throw new EngineError("VALIDATION", issue);
    const { gives: _g, receives: _r, services: _s, ...rest } = next;
    const rows = storedRows(m.side, t);
    next = {
      ...rest,
      ...rows,
      ...orderPrimaryFields(m.side, m.quoteCcy, {
        gives: rows.gives ?? [],
        receives: rows.receives ?? [],
      }),
    };
  } else if (current.explicit && Object.keys(stripUndefined(scalars)).length) {
    // Edits of the single-asset fields apply to the primary row.
    const t = {
      gives: current.gives.map((r) => ({ ...r })),
      receives: current.receives.map((r) => ({ ...r })),
    };
    const side =
      m.side === "buy" || m.side === "transfer_out" ? t.receives : t.gives;
    const p = side[0];
    if (p) {
      if (scalars.network !== undefined)
        p.network = scalars.network?.toLowerCase() ?? null;
      if (scalars.qty !== undefined) p.qty = scalars.qty;
      if (scalars.quotedRate !== undefined) p.quotedRate = scalars.quotedRate;
      next = {
        ...next,
        ...storedRows(m.side, { ...t, services: current.services }),
        ...orderPrimaryFields(m.side, m.quoteCcy, t),
      };
    }
  }
  const meta: OrderMeta = {
    ...next,
    updatedAt: vault.now(),
    updatedBy: vault.actor,
    rev: m.rev + 1,
  };
  return persist(vault, meta, body ?? rec.body, "order.updated", {});
}

const assignmentSchema = z.object({
  id: z.string().min(1),
  operatorId: z.string().min(1).max(256).nullable(),
});

export async function assignOrder(
  vault: Vault,
  raw: unknown,
): Promise<OrderRecord> {
  vault.assertWritable();
  const { id, operatorId } = validate(assignmentSchema, raw);
  const { meta: m, body, summary } = getOrder(vault, id);
  if (!isOpenOrder(m.status) || m.seed || (summary.standalone && !operatorId))
    throw new EngineError("ORDER_TRANSITION_INVALID", { field: "operatorId" });
  const now = vault.now();
  const meta: OrderMeta = {
    ...m,
    ...(summary.standalone
      ? { id: newId("order"), localNo: await vault.nextLocalNo("order") }
      : {}),
    operatorId: operatorId ?? undefined,
    updatedAt: now,
    updatedBy: vault.actor,
    rev: m.rev + 1,
    events: [
      ...m.events,
      {
        at: now,
        by: vault.actor,
        status: m.status,
        note: "",
        txId: null,
        assignment: operatorId,
      },
    ],
  };
  if (!operatorId) delete meta.operatorId;
  return persist(vault, meta, body, "order.assigned", {
    from: m.operatorId ?? null,
    to: operatorId,
    txId: m.customerTxId ?? null,
  });
}

function assertCanProcess(vault: Vault, m: OrderMeta) {
  assertKycApproved(vault, m.subjectId);
  const summary = orderIndex(vault).decorate(m);
  if (summary.stage === "blocked" || summary.cases.length)
    throw new EngineError("ORDER_TRANSITION_INVALID", { field: "status" });
  return summary;
}

/** Validate the order before the immutable ledger append, including resumed drafts. */
export function validateOrderLeg(
  vault: Vault,
  tx: Omit<Transaction, "seed" | "prevHash" | "hash">,
) {
  if (!tx.orderId && !tx.orderRole) return;
  if (!tx.orderId || !tx.orderRole)
    throw new EngineError("REQUIRED", { field: "orderId" });
  const { meta: m } = requireOpen(vault, tx.orderId);
  const summary = assertCanProcess(vault, m);
  if (
    m.customerTxId ||
    (tx.orderRole === "sourcing"
      ? tx.kind !== "internal" ||
        !summary.sourcing.some((l) => l.asset === tx.asset) ||
        tx.primarySubjectId !== null
      : !matchesOrder(m, tx) ||
        summary.stage !== "processing" ||
        tx.railStatus === "settled")
  )
    throw new EngineError("ORDER_TRANSITION_INVALID", { field: "orderId" });
}

export async function recordOrderLeg(vault: Vault, tx: Transaction) {
  if (!tx.orderId) return;
  if (tx.orderRole === "sourcing") {
    await linkSourcingTx(vault, { id: tx.orderId, txId: tx.id });
    return;
  }
  const { meta: m, body } = requireOpen(vault, tx.orderId);
  const now = vault.now();
  await persist(
    vault,
    {
      ...m,
      customerTxId: tx.id,
      updatedAt: now,
      updatedBy: vault.actor,
      rev: m.rev + 1,
      events: [
        ...m.events,
        { at: now, status: m.status, by: vault.actor, txId: tx.id, note: "" },
      ],
    },
    body,
    "order.transaction_linked",
    { txId: tx.id },
  );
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
  if (input.status !== "cancelled") assertCanProcess(vault, m);
  const paymentAfterSourcing =
    input.status === "funded" &&
    m.status === "sourcing" &&
    !m.events.some((e) => e.status === "funded");
  if (
    (!paymentAfterSourcing && !canTransition(m.status, input.status)) ||
    (input.status === "cancelled" &&
      m.customerTxId &&
      orderIndex(vault).decorate(m).settlement !== "failed")
  )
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
    const index = orderIndex(vault);
    const check = index.decorate({ ...m, customerTxId: tx.id });
    if (
      !matchesOrder(m, tx) ||
      (m.customerTxId
        ? index.decorate(m).txId !== tx.id
        : !index.standalone(tx))
    )
      throw new EngineError("VALIDATION", { field: "fulfilmentTxId" });
    // A deal completes only when every movement has settled.
    if (check.txId === tx.id && check.openMovements > 0) {
      const p = check.settlementProgress!;
      throw new EngineError("ORDER_TRANSITION_INVALID", {
        field: "settlement",
        detail: `${p.settled} of ${p.total} movements settled${p.failed ? `, ${p.failed} failed` : ""}; settle every movement before completing the order`,
      });
    }
    if (check.stage !== "ready" || check.txId !== tx.id)
      throw new EngineError("ORDER_TRANSITION_INVALID", {
        field: "fulfilmentTxId",
      });
    fulfilmentTxId = tx.id;
  }
  const now = vault.now();
  const meta: OrderMeta = {
    ...m,
    status: paymentAfterSourcing ? m.status : input.status,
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
  const summary = assertCanProcess(vault, m);
  const tx = vault.state.txs.get(q.txId);
  if (!tx || tx.status === "void")
    throw new EngineError("NOT_FOUND", { field: "txId", detail: q.txId });
  if (m.sourcingTxIds.includes(tx.id)) return rec;
  if (
    tx.kind !== "internal" ||
    !summary.sourcing.some((l) => l.asset === tx.asset) ||
    m.customerTxId ||
    (tx.orderId && tx.orderId !== m.id) ||
    [...vault.state.orders.values()].some((o) =>
      o.meta.sourcingTxIds.includes(tx.id),
    )
  )
    throw new EngineError("VALIDATION", { field: "txId" });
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
