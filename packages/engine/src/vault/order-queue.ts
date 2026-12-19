import {
  ORDER_SIDES,
  SCHEMA_VERSION,
  orderTerms,
  type Deal,
  type DealMovement,
  type KycLevel,
  type KycStatus,
  type KytEntry,
  type MovementSettlementStatus,
  type OrderMeta,
  type OrderRow,
  type OrderService,
  type OrderTerms,
  type RiskLevel,
  type Transaction,
} from "../schema/index.ts";
import { minorToMajor } from "../deal/calc.ts";
import { activeRows, maxSeverity } from "./kyt.ts";
import { add, compare, isDecimal, mul } from "./money.ts";
import { txOperationalState } from "./tx-events.ts";
import type { Vault } from "./vault.ts";

/** Settlement of one deal movement, as the order queue shows it. */
export interface OrderMovementState {
  movementId: string;
  side: "gives" | "receives";
  asset: string;
  network: string;
  qty: string | null;
  status: MovementSettlementStatus;
  transferRef: string;
  note: string;
  at: string | null;
  by: string | null;
  /** Index of the agreed order row this movement matched on its side; null = not agreed. */
  orderRow: number | null;
}

/** One agreed crypto row with the movement it matched on the customer transaction. */
export interface OrderRowState extends OrderRow {
  side: "gives" | "receives";
  index: number;
  /** Deal movement id; null when nothing matched (or a plain transaction). */
  movementId: string | null;
  /** Settlement of the matched movement; null without one. */
  status: MovementSettlementStatus | null;
  transferRef: string | null;
}

export interface OrderServiceState extends OrderService {
  index: number;
  /** Deal service id that matched; null when nothing matched. */
  serviceId: string | null;
}

/** Liquidity bought per asset the customer receives. */
export interface OrderSourcingLine {
  asset: string;
  required: string;
  sourced: string;
  covered: boolean;
}

export interface OrderListItem extends OrderMeta {
  subjectName: string | null;
  /** Sourced quantity of the primary asset (single-row meaning). */
  sourcedQty: string;
  /** Per asset the customer receives; liquidity clears when every line is covered. */
  sourcing: OrderSourcingLine[];
  /** Agreed rows (a single-asset order is one row) with their matched movements. */
  terms: {
    explicit: boolean;
    gives: OrderRowState[];
    receives: OrderRowState[];
    services: OrderServiceState[];
  };
  /** Number of agreed crypto rows plus services. */
  rowCount: number;
  /** Every movement of the linked deal transaction; empty for plain rows. */
  movements: OrderMovementState[];
  /** Deal transactions only: settled vs all movements. */
  settlementProgress: { settled: number; failed: number; total: number } | null;
  /** Movements still pending or failed; completion is refused while > 0. */
  openMovements: number;
  /** false for a deal without crypto movements (consultancy): no KYT wait. */
  kytApplies: boolean;
  /** KYC as recorded on the posted deal (snapshot); null for plain rows. */
  kycAtPosting: {
    status: KycStatus;
    level: KycLevel;
    overridden: boolean;
    verifiedAt: string | null;
    postedAt: string;
  } | null;
  quoteTotal: string | null;
  kyc: KycStatus;
  kycInfo: { source: string; at: string; reason: string | null } | null;
  risk: RiskLevel | null;
  kyt: "allow" | "hold" | "block" | "not_started" | "review" | null;
  kytInfo: {
    source: string;
    at: string;
    reason: string;
    severity: string;
  } | null;
  cases: { id: string; localNo: number; title: string }[];
  payment: boolean;
  settlement: "settled" | "partial" | "pending" | "failed" | null;
  txId: string | null;
  walletId: string | null;
  draftId: string | null;
  stage:
    | "new"
    | "kyc"
    | "payment"
    | "processing"
    | "liquidity"
    | "review"
    | "ready"
    | "completed"
    | "blocked"
    | "cancelled"
    | "posted";
  attention: boolean;
  overdue: boolean;
  standalone: boolean;
}

function group<T>(rows: Iterable<T>, key: (row: T) => string | null) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    if (!id) continue;
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(row);
  }
  return map;
}

function screening(entries: KytEntry[], tx?: Transaction, applies = true) {
  const rows = activeRows(entries);
  if (tx && !applies && rows.length === 0)
    return { kyt: null as OrderListItem["kyt"], kytInfo: null };
  const block = rows.find(
    (r) => r.decision === "block" || r.severity === "severe",
  );
  const hold = rows.find((r) => r.decision === "hold");
  const allow = rows.find((r) => r.decision === "allow");
  const signal = block ?? hold ?? allow ?? rows.at(-1);
  const kyt: OrderListItem["kyt"] = !tx
    ? null
    : block
      ? "block"
      : hold
        ? "hold"
        : allow
          ? "allow"
          : signal
            ? "review"
            : "not_started";
  return {
    kyt,
    kytInfo: signal
      ? {
          source: signal.source,
          at: signal.at,
          reason: signal.factor,
          severity: maxSeverity(rows)!,
        }
      : null,
  };
}

/** Index once per queue read. Follow corrections without carrying over a prior KYT decision. */
export function orderIndex(vault: Vault) {
  const s = vault.state;
  const replacements = new Map<string, Transaction>();
  for (const tx of s.txs.values())
    if (tx.replacesId) replacements.set(tx.replacesId, tx);
  const current = (id?: string | null) => {
    if (!id) return;
    let tx = s.txs.get(id);
    // Ignore invalid cyclic replacement chains in imported data.
    let depth = 0;
    while (tx && replacements.has(tx.id)) {
      if (++depth > replacements.size) return;
      tx = replacements.get(tx.id);
    }
    return tx?.status === "void" ? undefined : tx;
  };
  const factors = group(s.kyt, (e) => e.txId);
  const drafts = group(s.drafts.values(), (d) => d.orderId ?? null);
  const today = vault.now().slice(0, 10);
  const unresolved = [...s.cases.values()]
    .map((c) => c.meta)
    .filter((c) => c.status === "open" || c.status === "in_review");
  const cases = group(unresolved, (c) =>
    c.txId ? (current(c.txId)?.id ?? c.txId) : c.subjectId,
  );
  const linked = new Set<string>();
  for (const { meta } of s.orders.values()) {
    for (const id of [
      ...meta.sourcingTxIds,
      meta.customerTxId,
      meta.fulfilmentTxId,
    ]) {
      const tx = current(id);
      if (tx) linked.add(tx.id);
    }
  }

  // Existing customer trades have no order file. Only create one if the desk
  // explicitly takes ownership. Neither reading the queue nor opening it writes.
  function standalone(tx: Transaction): OrderMeta | undefined {
    const side = ORDER_SIDES.find((side) => side === tx.direction);
    if (
      !side ||
      tx.kind === "internal" ||
      !tx.primarySubjectId ||
      tx.status === "void" ||
      replacements.has(tx.id) ||
      linked.has(tx.id)
    )
      return;
    // A deal settles per movement; a plain row by its rail status.
    const moves = tx.deal
      ? txOperationalState(vault, tx).settlement.movements
      : [];
    const settledAt = moves.length
      ? moves.every((mv) => mv.status === "settled")
        ? moves
            .map((mv) => mv.at ?? "")
            .sort()
            .at(-1) || tx.updatedAt
        : null
      : tx.railStatus === "settled"
        ? (tx.endedAt ?? tx.updatedAt)
        : null;
    return {
      id: tx.id,
      localNo: tx.localNo,
      schemaVersion: SCHEMA_VERSION,
      side,
      asset: tx.asset,
      subjectId: tx.primarySubjectId,
      network: tx.network ?? null,
      qty: tx.qty,
      quoteCcy: tx.quoteCcy,
      quotedRate: tx.txRateNum ?? tx.price,
      ...(tx.deal ? dealRows(tx.deal) : {}),
      calcRateNum: tx.calcRateNum ?? null,
      calcRateDate: tx.calcRateDate ?? null,
      status: settledAt ? "fulfilled" : "requested",
      customerTxId: tx.id,
      fulfilmentTxId: settledAt ? tx.id : null,
      sourcingTxIds: [],
      dueAt: null,
      closedAt: settledAt,
      openedAt: tx.startedAt ?? tx.bookedAt,
      events: [],
      seed: tx.seed,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt,
      updatedBy: tx.updatedBy,
      rev: 1,
    };
  }

  function decorate(m: OrderMeta): OrderListItem {
    const subject = s.subjects.get(m.subjectId)?.meta;
    const app = subject?.currentApplicantId
      ? s.applicants.get(subject.currentApplicantId)
      : null;
    const kyc = subject?.kycStatus ?? "not_started";
    const risk = subject?.risk ?? null;
    const source = m.customerTxId ?? m.fulfilmentTxId;
    const tx = current(source);
    const terms = orderTerms(m);
    const deal = tx?.deal ?? null;
    const match = tx ? matchOrderRows(m, tx, terms) : null;
    const mismatch = source && (!tx || !match!.ok);
    const direct = m.id === source;
    const kytApplies = deal
      ? deal.gives.length + deal.receives.length > 0
      : true;
    const { kyt, kytInfo } = screening(
      tx ? (factors.get(tx.id) ?? []) : [],
      tx,
      kytApplies,
    );
    const related = [
      ...(cases.get(m.subjectId) ?? []),
      ...(tx ? (cases.get(tx.id) ?? []) : []),
      ...(source && !tx ? (cases.get(source) ?? []) : []),
    ];
    const openCases = related.map(({ id, localNo, title }) => ({
      id,
      localNo,
      title,
    }));

    // Per-movement settlement of a deal (adjustments inherit earlier events).
    const opMoves =
      tx && deal ? txOperationalState(vault, tx).settlement.movements : [];
    const rowOf = new Map<string, number>();
    for (const side of ["gives", "receives"] as const)
      match?.[side].forEach((id, i) => id && rowOf.set(id, i));
    const movements: OrderMovementState[] = opMoves.map((mv) => ({
      movementId: mv.movementId,
      side: mv.side,
      asset: mv.asset,
      network: mv.network,
      qty: deal![mv.side].find((d) => d.id === mv.movementId)?.qty ?? null,
      status: mv.status,
      transferRef: mv.transferRef,
      note: mv.note,
      at: mv.at,
      by: mv.by,
      orderRow: rowOf.get(mv.movementId) ?? null,
    }));
    const settledCount = movements.filter(
      (mv) => mv.status === "settled",
    ).length;
    const failedCount = movements.filter((mv) => mv.status === "failed").length;
    const settlementProgress = movements.length
      ? { settled: settledCount, failed: failedCount, total: movements.length }
      : null;
    const openMovements = movements.length - settledCount;
    const rowState = (side: "gives" | "receives") =>
      terms[side].map((row, index): OrderRowState => {
        const movementId = match?.[side][index] ?? null;
        const mv = movementId
          ? movements.find((x) => x.movementId === movementId)
          : undefined;
        return {
          ...row,
          side,
          index,
          movementId,
          status: mv?.status ?? null,
          transferRef: mv?.transferRef ?? null,
        };
      });

    // Liquidity: per asset the customer receives (single-asset: the order's asset).
    const need = terms.explicit
      ? terms.receives
      : [{ asset: m.asset, qty: m.qty }];
    const sourcedBy = new Map<string, string>();
    for (const id of m.sourcingTxIds) {
      const purchase = current(id);
      if (purchase)
        sourcedBy.set(
          purchase.asset,
          add(sourcedBy.get(purchase.asset) ?? "0", purchase.qty),
        );
    }
    const required = new Map<string, string>();
    for (const row of need)
      required.set(row.asset, add(required.get(row.asset) ?? "0", row.qty));
    const sourcing: OrderSourcingLine[] = [...required].map(([asset, qty]) => {
      const sourced = sourcedBy.get(asset) ?? "0";
      return {
        asset,
        required: qty,
        sourced,
        covered: compare(sourced, qty) >= 0,
      };
    });
    const sourcedQty = sourcedBy.get(m.asset) ?? "0";

    const payment =
      m.status === "funded" ||
      m.events.some((e) => e.status === "funded" && e.assignment === undefined);
    const blocked =
      !!mismatch ||
      !subject ||
      !!subject.deletedAt ||
      ["frozen", "closed", "rejected"].includes(subject.status) ||
      risk === "prohibited" ||
      kyc === "rejected" ||
      kyt === "block" ||
      tx?.railStatus === "failed" ||
      failedCount > 0;
    const settlement: OrderListItem["settlement"] = mismatch
      ? "failed"
      : m.status === "fulfilled"
        ? "settled"
        : movements.length
          ? failedCount
            ? "failed"
            : openMovements === 0
              ? "settled"
              : settledCount
                ? "partial"
                : "pending"
          : (tx?.railStatus ?? (tx && !direct ? "pending" : null));
    const review = openCases.length > 0 || kyt === "hold" || kyt === "review";
    let stage: OrderListItem["stage"];
    if (m.status === "cancelled") stage = "cancelled";
    else if (m.status === "fulfilled" && !mismatch) stage = "completed";
    else if (blocked) stage = "blocked";
    else if (review) stage = "review";
    else if (direct && !tx?.railStatus) stage = "posted";
    else if (kyc !== "approved") stage = "kyc";
    else if (!payment)
      stage =
        m.status === "requested" && !tx && !m.quotedRate && !hasRates(terms)
          ? "new"
          : "payment";
    else if (m.status === "sourcing" && !sourcing.every((l) => l.covered))
      stage = "liquidity";
    else if (!tx) stage = "processing";
    else if (kytApplies && kyt !== "allow") stage = "review";
    else stage = "ready";
    const overdue = !!m.dueAt && !m.closedAt && m.dueAt < today;
    const attention =
      stage !== "cancelled" &&
      (stage === "blocked" ||
        stage === "review" ||
        kyt === "block" ||
        review ||
        (stage === "kyc" && ["expired", "need_docs"].includes(kyc)) ||
        overdue);
    const walletId = tx
      ? ["sell", "transfer_in"].includes(m.side)
        ? tx.fromWalletId
        : tx.toWalletId
      : null;
    const posted = deal?.snapshot;
    return {
      ...m,
      subjectName: subject?.displayName ?? null,
      sourcedQty,
      sourcing,
      terms: {
        explicit: terms.explicit,
        gives: rowState("gives"),
        receives: rowState("receives"),
        services: terms.services.map((svc, index) => ({
          ...svc,
          index,
          serviceId: match?.services[index] ?? null,
        })),
      },
      rowCount:
        terms.gives.length + terms.receives.length + terms.services.length,
      movements,
      settlementProgress,
      openMovements,
      kytApplies,
      kycAtPosting: posted?.customer
        ? {
            status: posted.customer.kycStatus,
            level: posted.customer.kycLevel,
            overridden: posted.customer.kycOverridden,
            verifiedAt: posted.customer.kycVerifiedAt,
            postedAt: posted.postedAt,
          }
        : null,
      network:
        tx?.network ??
        m.network ??
        (walletId ? s.wallets.get(walletId)?.meta.chain : null) ??
        null,
      quoteTotal:
        deal?.totals && deal.valuationCcy === m.quoteCcy
          ? minorToMajor(deal.totals.grossMinor)
          : tx?.quoteCcy === m.quoteCcy && tx.notionalQuote
            ? tx.notionalQuote
            : agreedTotal(m.side, terms),
      kyc,
      kycInfo: app
        ? {
            source: app.overridden ? "manual" : app.provider,
            at: app.updatedAt,
            reason: app.overrideReason ?? app.reviewComment,
          }
        : null,
      risk,
      kyt,
      kytInfo,
      cases: openCases,
      payment,
      settlement,
      txId: tx?.id ?? source,
      walletId,
      draftId:
        drafts.get(m.id)?.find((d) => d.orderRole === "fulfil")?.id ??
        drafts.get(m.id)?.at(-1)?.id ??
        null,
      stage,
      attention,
      overdue,
      standalone: direct,
    };
  }
  return { standalone, decorate };
}

/** A deal's rows as order rows (for entries synthesised from posted deals). */
function dealRows(
  deal: Deal,
): Pick<OrderMeta, "gives" | "receives" | "services"> {
  const row = (mv: DealMovement): OrderRow => ({
    asset: mv.asset.trim().toUpperCase() || "?",
    network: mv.network.trim().toLowerCase() || null,
    qty: isDecimal(mv.qty) ? mv.qty : "0",
    quotedRate: isDecimal(mv.rate) ? mv.rate : null,
  });
  return deal.type === "consultancy"
    ? {
        services: deal.services.map((svc) => ({
          name: svc.name.trim() || "?",
          price: svc.priceMinor == null ? null : minorToMajor(svc.priceMinor),
        })),
      }
    : { gives: deal.gives.map(row), receives: deal.receives.map(row) };
}

function hasRates(terms: OrderTerms) {
  return (
    [...terms.gives, ...terms.receives].some((r) => r.quotedRate) ||
    terms.services.some((svc) => svc.price)
  );
}

/** Agreed value in the quote currency: the primary side's rows, or the services. */
function agreedTotal(
  side: OrderMeta["side"],
  terms: OrderTerms,
): string | null {
  if (side === "consultancy") {
    if (!terms.services.length || terms.services.some((svc) => !svc.price))
      return null;
    return terms.services.reduce((sum, svc) => add(sum, svc.price!), "0");
  }
  const rows =
    side === "buy" || side === "transfer_out" ? terms.receives : terms.gives;
  if (!rows.length || rows.some((r) => !r.quotedRate)) return null;
  return rows.reduce((sum, r) => add(sum, mul(r.qty, r.quotedRate!)), "0");
}

const upper = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();
const lower = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

function rowAccepts(row: OrderRow, mv: DealMovement) {
  return (
    upper(mv.asset) === upper(row.asset) &&
    isDecimal(mv.qty) &&
    compare(mv.qty, row.qty) === 0 &&
    (!row.network || lower(row.network) === lower(mv.network))
  );
}

/**
 * Pair every agreed row with a distinct movement. Rows that name a network
 * go first: they only accept one class of movement, so the greedy pass never
 * takes a movement a later row needed. Returns the movement id per row.
 */
export function pairOrderRows(
  rows: readonly OrderRow[],
  moves: readonly DealMovement[],
): { pairs: (string | null)[]; extra: string[] } {
  const used = new Set<number>();
  const pairs: (string | null)[] = rows.map(() => null);
  const order = rows
    .map((_, i) => i)
    .sort((a, b) => Number(!rows[a]!.network) - Number(!rows[b]!.network));
  for (const i of order) {
    const row = rows[i]!;
    const same = moves[i];
    const j =
      same && !used.has(i) && rowAccepts(row, same)
        ? i
        : moves.findIndex((mv, k) => !used.has(k) && rowAccepts(row, mv));
    if (j < 0) continue;
    used.add(j);
    pairs[i] = moves[j]!.id;
  }
  return {
    pairs,
    extra: moves.filter((_, k) => !used.has(k)).map((mv) => mv.id),
  };
}

function pairServices(
  services: readonly OrderService[],
  deal: Deal,
): { pairs: (string | null)[]; extra: string[] } {
  const used = new Set<number>();
  const pairs = services.map((svc) => {
    const j = deal.services.findIndex(
      (d, k) =>
        !used.has(k) &&
        lower(d.name) === lower(svc.name) &&
        (!svc.price ||
          (d.priceMinor != null &&
            compare(mul(svc.price, "100"), String(d.priceMinor)) === 0)),
    );
    if (j < 0) return null;
    used.add(j);
    return deal.services[j]!.id;
  });
  return {
    pairs,
    extra: deal.services.filter((_, k) => !used.has(k)).map((d) => d.id),
  };
}

type MatchTx = Omit<Transaction, "seed" | "prevHash" | "hash">;

/**
 * Row-level match of a customer transaction against the order. A deal is
 * matched on its rows: same type and valuation currency, and every agreed
 * row on each side pairs with exactly one movement (asset, quantity, and the
 * network when the row names one) with nothing missing or extra. A single-asset
 * row keeps the single-asset rule and can only match a one-row order.
 */
export function matchOrderRows(
  m: OrderMeta,
  tx: MatchTx,
  terms: OrderTerms = orderTerms(m),
): {
  ok: boolean;
  gives: (string | null)[];
  receives: (string | null)[];
  services: (string | null)[];
} {
  const none = {
    gives: terms.gives.map(() => null),
    receives: terms.receives.map(() => null),
    services: terms.services.map(() => null),
  };
  if (tx.primarySubjectId !== m.subjectId || tx.kind === "internal")
    return { ok: false, ...none };
  const deal = tx.deal;
  if (!deal) {
    const single =
      !terms.explicit ||
      (terms.gives.length + terms.receives.length === 1 &&
        terms.services.length === 0);
    const ok =
      single &&
      tx.asset === m.asset &&
      tx.direction === m.side &&
      tx.quoteCcy === m.quoteCcy &&
      compare(tx.qty, m.qty) === 0 &&
      (!m.network || m.network === tx.network);
    return { ok, ...none };
  }
  const gives = pairOrderRows(terms.gives, deal.gives);
  // A single-asset exchange order only names what the customer gives.
  const receives =
    !terms.explicit && m.side === "exchange"
      ? { pairs: [], extra: [] }
      : pairOrderRows(terms.receives, deal.receives);
  // A single-asset order names no services: any services match.
  const services =
    terms.explicit || terms.services.length
      ? pairServices(terms.services, deal)
      : { pairs: [], extra: [] };
  const ok =
    deal.type === m.side &&
    upper(deal.valuationCcy) === upper(m.quoteCcy) &&
    [gives, receives, services].every(
      (r) => r.extra.length === 0 && r.pairs.every((p) => p !== null),
    );
  return {
    ok,
    gives: gives.pairs,
    receives: receives.pairs,
    services: services.pairs,
  };
}

export function matchesOrder(m: OrderMeta, tx: MatchTx) {
  return matchOrderRows(m, tx).ok;
}
