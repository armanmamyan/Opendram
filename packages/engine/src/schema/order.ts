import { z } from "zod";
import {
  ORDER_SIDES,
  ORDER_STATUSES,
  SCHEMA_VERSION,
  type OrderSide,
} from "./enums.ts";
import {
  decimalString,
  idSchema,
  isoDate,
  isoDateTime,
  revision,
} from "./primitives.ts";

/** One step on the order's timeline, kept in the frontmatter for reading. */
export const orderEventSchema = z.object({
  at: isoDateTime,
  status: z.enum(ORDER_STATUSES),
  by: z.string(),
  note: z.string(),
  txId: idSchema("tx").nullable(),
  assignment: z.string().nullable().optional(),
});
export type OrderEvent = z.infer<typeof orderEventSchema>;

/**
 * One crypto row the customer agreed to (multi-row orders). Same asset on
 * two networks = two rows. Quantities and rates are decimal strings; the rate
 * is in the order's quote (valuation) currency per unit.
 */
export const orderRowSchema = z.object({
  asset: z.string().min(1),
  /** null: any network matches. */
  network: z.string().nullable(),
  qty: decimalString,
  quotedRate: decimalString.nullable(),
});
export type OrderRow = z.infer<typeof orderRowSchema>;

/** One named service of a consultancy order. Price in the quote currency (major units). */
export const orderServiceSchema = z.object({
  name: z.string().min(1),
  price: decimalString.nullable(),
});
export type OrderService = z.infer<typeof orderServiceSchema>;

/** A customer request can precede verification, sourcing and settlement. */
export const orderSchema = z.object({
  id: idSchema("order"),
  schemaVersion: z.literal(SCHEMA_VERSION),
  localNo: z.number().int().min(1),
  subjectId: idSchema("subject"),
  side: z.enum(ORDER_SIDES),
  asset: z.string().min(1),
  network: z.string().nullable(),
  qty: decimalString,
  quoteCcy: z.string().length(3),
  /** Rate agreed with the client (quote currency per unit). */
  quotedRate: decimalString.nullable(),
  /**
   * Agreed rows (multi-row orders). Absent on single-asset orders written
   * before multi-row support: read those through orderTerms(), which treats
   * the top-level asset/network/qty/quotedRate as one row. When present, the
   * top-level fields mirror the primary row (buy: receives[0]; sell and
   * exchange: gives[0]; consultancy: asset = quoteCcy, qty "0").
   */
  gives: z.array(orderRowSchema).max(100).optional(),
  receives: z.array(orderRowSchema).max(100).optional(),
  services: z.array(orderServiceSchema).max(100).optional(),
  /** CBA calculation rate on the day the order was taken, for reference. */
  calcRateNum: decimalString.nullable(),
  calcRateDate: isoDate.nullable(),
  status: z.enum(ORDER_STATUSES),
  operatorId: z.string().min(1).optional(),
  /** The posted customer leg, awaiting explicit settlement confirmation. */
  customerTxId: idSchema("tx").optional(),
  sourcingTxIds: z.array(idSchema("tx")),
  fulfilmentTxId: idSchema("tx").nullable(),
  dueAt: isoDate.nullable(),
  events: z.array(orderEventSchema),
  seed: z.boolean(),
  openedAt: isoDateTime,
  closedAt: isoDateTime.nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  updatedBy: z.string(),
  rev: revision,
});
export type OrderMeta = z.infer<typeof orderSchema>;

export interface OrderRecord {
  meta: OrderMeta;
  body: string;
}

const positiveQty = decimalString.refine((v) => Number(v) > 0, {
  message: "quantity must be greater than 0",
});
const positiveRate = decimalString.refine((v) => Number(v) > 0);

export const orderRowInputSchema = z.object({
  asset: z
    .string()
    .trim()
    .min(1)
    .transform((v) => v.toUpperCase()),
  network: z
    .string()
    .trim()
    .min(1)
    .transform((v) => v.toLowerCase())
    .nullable()
    .default(null),
  qty: positiveQty,
  quotedRate: positiveRate.nullable().default(null),
});
export type OrderRowInput = z.input<typeof orderRowInputSchema>;

export const orderServiceInputSchema = z.object({
  name: z.string().trim().min(1),
  price: positiveRate.nullable().default(null),
});
export type OrderServiceInput = z.input<typeof orderServiceInputSchema>;

const rowsShape = {
  gives: z.array(orderRowInputSchema).max(100).optional(),
  receives: z.array(orderRowInputSchema).max(100).optional(),
  services: z.array(orderServiceInputSchema).max(100).optional(),
};

/** Which row lists each side carries. Transfers stay single-asset. */
export const ORDER_SIDE_ROWS: Record<
  OrderSide,
  readonly ("gives" | "receives" | "services")[]
> = {
  buy: ["receives"],
  sell: ["gives"],
  exchange: ["gives", "receives"],
  consultancy: ["services"],
  transfer_in: [],
  transfer_out: [],
};

/** Row lists that do not fit the side, or a required list that is empty. */
export function orderRowsIssue(
  side: OrderSide,
  rows: { gives?: unknown[]; receives?: unknown[]; services?: unknown[] },
): { field: string; detail: string } | null {
  const allowed = ORDER_SIDE_ROWS[side];
  for (const key of ["gives", "receives", "services"] as const) {
    const list = rows[key];
    if (allowed.includes(key)) {
      if (!list?.length)
        return { field: key, detail: `a ${side} order needs at least one row` };
    } else if (list?.length)
      return { field: key, detail: `a ${side} order has no ${key} rows` };
  }
  return null;
}

/** True when the input carries row lists (multi-row order). */
export function hasOrderRows(v: {
  gives?: unknown;
  receives?: unknown;
  services?: unknown;
}): boolean {
  return (
    v.gives !== undefined ||
    v.receives !== undefined ||
    v.services !== undefined
  );
}

/**
 * Either the row lists for the side (multi-row) or the single-asset
 * fields asset + qty (+ network, quotedRate). Consultancy always needs services.
 */
export const orderCreateSchema = z
  .object({
    subjectId: idSchema("subject"),
    side: z.enum(ORDER_SIDES),
    asset: z.string().trim().min(1).optional(),
    network: z.string().trim().min(1).nullable().default(null),
    qty: positiveQty.optional(),
    /**
     * The valuation currency for multi-row orders (matches the deal's).
     * Omitted: the active pack's quote currency.
     */
    quoteCcy: z.string().length(3).optional(),
    quotedRate: positiveRate.nullable().default(null),
    ...rowsShape,
    dueAt: isoDate.nullable().default(null),
    note: z.string().default(""),
    actorRole: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (hasOrderRows(v) || v.side === "consultancy") {
      const issue = orderRowsIssue(v.side, v);
      if (issue)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [issue.field],
          message: issue.detail,
        });
      return;
    }
    for (const key of ["asset", "qty"] as const)
      if (v[key] === undefined)
        ctx.addIssue({
          code: z.ZodIssueCode.invalid_type,
          expected: "string",
          received: "undefined",
          path: [key],
        });
  });
export type OrderCreateInput = z.input<typeof orderCreateSchema>;

export const orderUpdateSchema = z.object({
  id: idSchema("order"),
  network: z.string().trim().min(1).nullable().optional(),
  qty: positiveQty.optional(),
  quotedRate: positiveRate.nullable().optional(),
  /** Replace the agreed rows (all lists the side carries). */
  ...rowsShape,
  dueAt: isoDate.nullable().optional(),
  body: z.string().optional(),
});
export type OrderUpdateInput = z.input<typeof orderUpdateSchema>;

/** The agreed rows of any order; a single-asset order is one row. */
export interface OrderTerms {
  /** false: a single-asset order read from its top-level fields. */
  explicit: boolean;
  gives: OrderRow[];
  receives: OrderRow[];
  services: OrderService[];
}

type TermsSource = Pick<
  OrderMeta,
  "side" | "asset" | "network" | "qty" | "quotedRate"
> &
  Partial<Pick<OrderMeta, "gives" | "receives" | "services">>;

export function orderTerms(m: TermsSource): OrderTerms {
  if (hasOrderRows(m))
    return {
      explicit: true,
      gives: m.gives ?? [],
      receives: m.receives ?? [],
      services: m.services ?? [],
    };
  const row: OrderRow = {
    asset: m.asset,
    network: m.network,
    qty: m.qty,
    quotedRate: m.quotedRate,
  };
  // A consultancy order without rows has nothing to read.
  if (m.side === "consultancy")
    return { explicit: false, gives: [], receives: [], services: [] };
  const receives = m.side === "buy" || m.side === "transfer_out";
  return {
    explicit: false,
    gives: receives ? [] : [row],
    receives: receives ? [row] : [],
    services: [],
  };
}

/** The row the top-level asset/network/qty/quotedRate stand for. */
export function primaryOrderRow(
  side: OrderSide,
  terms: Pick<OrderTerms, "gives" | "receives">,
): OrderRow | null {
  if (side === "consultancy") return null;
  if (side === "buy" || side === "transfer_out")
    return terms.receives[0] ?? null;
  return terms.gives[0] ?? null;
}

/** Top-level fields mirrored from the primary row so single-asset readers keep working. */
export function orderPrimaryFields(
  side: OrderSide,
  quoteCcy: string,
  terms: Pick<OrderTerms, "gives" | "receives">,
): Pick<OrderMeta, "asset" | "network" | "qty" | "quotedRate"> {
  const p = primaryOrderRow(side, terms);
  return p
    ? {
        asset: p.asset,
        network: p.network,
        qty: p.qty,
        quotedRate: p.quotedRate,
      }
    : { asset: quoteCcy, network: null, qty: "0", quotedRate: null };
}
