import { z } from "zod";
import { RATE_SOURCES } from "./enums.ts";
import { decimalString, idSchema, isoDate, isoDateTime } from "./primitives.ts";

/**
 * One line in rates/rates.jsonl: the pack's daily reference rate for one
 * stablecoin on one day, entered by hand. Append-only; the newest line for a
 * (date, asset, quote) key wins and `removed: true` is a tombstone. Quote currency
 * and source come from the active pack (`rules.referenceRate`); existing
 * AMD / cba_manual rows stay readable.
 */
export const rateEntrySchema = z.object({
  id: idSchema("rate"),
  date: isoDate,
  asset: z.string().min(1),
  quote: z.string().length(3),
  rate: decimalString,
  source: z.enum(RATE_SOURCES),
  note: z.string().default(""),
  removed: z.boolean().default(false),
  enteredBy: z.string(),
  at: isoDateTime,
});
export type RateEntry = z.infer<typeof rateEntrySchema>;

export const rateInputSchema = z.object({
  date: isoDate,
  asset: z.string().min(1),
  rate: decimalString.refine((v) => Number(v) > 0, {
    message: "rate must be greater than 0",
  }),
  note: z.string().optional(),
});
export type RateInput = z.infer<typeof rateInputSchema>;
