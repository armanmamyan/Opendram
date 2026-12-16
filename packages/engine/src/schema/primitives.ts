import { z } from "zod";
import { ID_PREFIXES, type IdEntity } from "./enums.ts";

/** Crockford base32 ULID body (26 chars). */
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export function idSchema(entity: IdEntity) {
  const prefix = ID_PREFIXES[entity];
  return z
    .string()
    .refine(
      (v) =>
        v.startsWith(`${prefix}-`) && ULID_RE.test(v.slice(prefix.length + 1)),
      {
        message: `expected ${prefix}-<ulid>`,
      },
    );
}

/** Money and quantities are decimal strings, never JS numbers. */
export const decimalString = z.string().regex(/^-?\d+(\.\d+)?$/, {
  message: "expected a decimal string like 12.50",
});

export const nullableDecimalString = decimalString.nullable();

/** ISO-8601 with an explicit offset, e.g. 2026-09-02T13:50:00+04:00 */
export const isoDateTime = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/,
    {
      message: "expected ISO-8601 datetime with offset",
    },
  );

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "expected YYYY-MM-DD" });

export const countryCode = z.string().regex(/^([A-Z]{2}|unknown)$/, {
  message: "expected ISO 3166-1 alpha-2 or unknown",
});

export const sha256Ref = z.string().regex(/^sha256:[0-9a-f]{64}$/);

export const revision = z.number().int().min(1);
