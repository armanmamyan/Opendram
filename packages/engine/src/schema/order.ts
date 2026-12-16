import { z } from "zod";
import { ORDER_SIDES, ORDER_STATUSES, SCHEMA_VERSION } from "./enums.ts";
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
});
export type OrderEvent = z.infer<typeof orderEventSchema>;

/**
 * Frontmatter of orders/ORD-….md. A client pre-order records demand the desk
 * accepted before it had the liquidity: "client wants 10,000 USDT". The CASP's
 * own purchase on the market is a normal internal transaction linked here as
 * a sourcing tx; the delivery to the client is the fulfilment tx.
 */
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
  /** CBA calculation rate on the day the order was taken, for reference. */
  calcRateNum: decimalString.nullable(),
  calcRateDate: isoDate.nullable(),
  status: z.enum(ORDER_STATUSES),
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

export const orderCreateSchema = z.object({
  subjectId: idSchema("subject"),
  side: z.enum(ORDER_SIDES),
  asset: z.string().trim().min(1),
  network: z.string().trim().min(1).nullable().default(null),
  qty: decimalString.refine((v) => Number(v) > 0, {
    message: "quantity must be greater than 0",
  }),
  quoteCcy: z.string().length(3).default("AMD"),
  quotedRate: decimalString.nullable().default(null),
  dueAt: isoDate.nullable().default(null),
  note: z.string().default(""),
  actorRole: z.string().optional(),
});
export type OrderCreateInput = z.input<typeof orderCreateSchema>;

export const orderUpdateSchema = z.object({
  id: idSchema("order"),
  network: z.string().trim().min(1).nullable().optional(),
  qty: decimalString.optional(),
  quotedRate: decimalString.nullable().optional(),
  dueAt: isoDate.nullable().optional(),
  body: z.string().optional(),
});
